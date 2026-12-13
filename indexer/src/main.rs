mod config;
mod crawler;
mod dao;
mod db;
mod errors;
mod events;
mod p2p;
mod p2p_converter;
mod peers;
mod processor;
mod rpc;
mod zmq;
mod miner_pool;
mod utils;

use crawler::{CrawlConfig, PeerCrawler};
use dao::DaoStore;
use events::EventPublisher;
use peers::PeerStore;
use db::Database;
use processor::BlockProcessor;
use rpc::DashRpcClient;
use std::ops::DerefMut;
use std::{env, process};
use zmq::{zmq_listener, zmq_rawtx_listener, zmq_rawchainlock_listener};

use crate::config::Config;
use dotenv::dotenv;
use std::sync::Arc;
use tokio::sync::mpsc;
use tracing::{error, info, warn};
use crate::miner_pool::init_miners_pools;

#[tokio::main]
async fn main() {
    // Load .env file
    dotenv().ok();

    let args: Vec<String> = env::args().collect();

    if args.len() > 1 {
        let arg = args.get(1).unwrap();

        match arg.as_str() {
            "drop_db" => {
                let config = Config::from_env();
                let pg_config = config.pg_config();
                let pool = pg_config
                    .create_pool(
                        Some(deadpool_postgres::Runtime::Tokio1),
                        tokio_postgres::NoTls,
                    )
                    .expect("Failed to create database pool");

                let mut conn = pool.get().await.unwrap();
                let client = conn.deref_mut().deref_mut();

                client
                    .batch_execute(
                        "BEGIN; \
                         DROP MATERIALIZED VIEW IF EXISTS address_balances; \
                         DROP TABLE IF EXISTS address_activity; \
                         DROP TABLE IF EXISTS address_activity_weekly; \
                         DROP TABLE IF EXISTS address_payouts; \
                         DROP TABLE IF EXISTS address_transactions; \
                         DROP TABLE IF EXISTS address_balance_deltas; \
                         DROP TABLE IF EXISTS chain_stats_hourly; \
                         DROP TABLE IF EXISTS transaction_type_counts; \
                         DROP TABLE IF EXISTS proposals; \
                         DROP TABLE IF EXISTS masternode_shares; \
                         DROP TABLE IF EXISTS masternodes; \
                         DROP TABLE IF EXISTS utxo; \
                         DROP TABLE IF EXISTS special_transactions; \
                         DROP TABLE IF EXISTS tx_inputs; \
                         DROP TABLE IF EXISTS tx_outputs; \
                         DROP TABLE IF EXISTS addresses; \
                         DROP TABLE IF EXISTS transactions; \
                         DROP TABLE IF EXISTS blocks; \
                         DROP TABLE IF EXISTS miner_pools; \
                         DROP TABLE IF EXISTS miner_names; \
                         DROP TABLE IF EXISTS network_snapshots; \
                         DROP TABLE IF EXISTS refinery_schema_history; \
                         COMMIT;",
                    )
                    .await
                    .expect("Failed to drop tables");

                println!("All tables dropped successfully");

                process::exit(0);
            }
            "migrate" => {
                let config = Config::from_env();
                let pg_config = config.pg_config();
                let pool = pg_config
                    .create_pool(
                        Some(deadpool_postgres::Runtime::Tokio1),
                        tokio_postgres::NoTls,
                    )
                    .expect("Failed to create database pool");

                let migrations = refinery::load_sql_migrations("./migrations")
                    .expect("Failed to load migrations");

                let mut conn = pool.get().await.unwrap();
                let client = conn.deref_mut().deref_mut();
                let runner = refinery::Runner::new(&migrations);

                let report = runner.run_async(client).await.expect("Migration failed");

                println!("{:?}", report);

                process::exit(0);
            }
            _ => panic!("Invalid argument"),
        }
    }

    // Initialize logging
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    info!("Dash Blockchain Indexer starting...");

    // Load config
    let config = Config::from_env();

    // Connect to PostgreSQL
    let pg_config = config.pg_config();
    let pool = pg_config
        .create_pool(
            Some(deadpool_postgres::Runtime::Tokio1),
            tokio_postgres::NoTls,
        )
        .expect("Failed to create database pool");

    let db = Database::new(pool);

    // Connect to Redis (caches and live event publishing)
    let redis_pool = deadpool_redis::Config::from_url(config.redis_url.clone())
        .create_pool(Some(deadpool_redis::Runtime::Tokio1))
        .expect("Failed to create Redis pool");
    let dao = DaoStore::new(redis_pool.clone());
    let event_publisher = EventPublisher::new(redis_pool.clone());
    let peer_store = PeerStore::new(redis_pool);
    let snapshot_peers = peer_store.clone();

    // Connect to Dash Core RPC
    let rpc = DashRpcClient::new(
        &config.rpc_host,
        &config.rpc_port,
        &config.rpc_user,
        &config.rpc_password,
    );

    // Test RPC connectivity
    if let Err(e) = rpc.ping().await {
        error!("Failed to connect to Dash Core: {e}");
        error!("Make sure Dash Core is running and RPC credentials are correct");
        std::process::exit(1);
    }

    loop {
        match rpc.get_mnsync_status().await {
            Ok(status) if status.is_synced => {
                info!(asset = status.asset_name, "Dash Core is synced");
                break;
            }
            Ok(status) => info!(
                asset = status.asset_name,
                blockchain_synced = status.is_blockchain_synced,
                "Waiting for Dash Core to sync, retrying in 5s"
            ),
            Err(e) => warn!("Failed to get Dash Core mnsync status: {e}"),
        }

        tokio::time::sleep(std::time::Duration::from_secs(30)).await;
    }

    // Sync miner pools from embedded pools.json
    let (miner_pools, miner_pool_ids) = match init_miners_pools() {
        Ok(pools) => {
            match db.ensure_miner_pools(&pools).await {
                Ok(ids) => (pools, ids),
                Err(e) => {
                    error!("Failed to sync miner pools: {e}");
                    (pools, std::collections::HashMap::new())
                }
            }
        }
        Err(e) => {
            error!("Failed to load miner pools: {e:?}");
            (vec![], std::collections::HashMap::new())
        }
    };

    // Build the P2P peer crawler — fully independent of block indexing, and
    // triggered from the live-sync flow rather than on a timer.
    let peer_crawler = match format!("{}:{}", config.p2p_host, config.p2p_port)
        .parse::<std::net::SocketAddr>()
    {
        Ok(seed) => {
            let crawl_cfg = CrawlConfig {
                every_blocks: config.peer_crawl_every_blocks,
                max_peers: config.peer_crawl_max_peers,
                concurrency: config.peer_crawl_concurrency,
                deadline: std::time::Duration::from_secs(config.peer_crawl_deadline_secs),
                connect_timeout: std::time::Duration::from_secs(config.peer_crawl_connect_timeout_secs),
            };
            info!(%seed, every_blocks = config.peer_crawl_every_blocks, "Peer crawler enabled");
            Some(Arc::new(PeerCrawler::new(seed, config.network, peer_store, crawl_cfg)))
        }
        Err(e) => {
            warn!("Peer crawler disabled — invalid P2P seed address: {e}");
            None
        }
    };

    // Cloned before the pool is moved into the processor so the background
    // ANALYZE task keeps its own handle.
    let analyze_db = db.clone();

    // Create block processor
    let processor = Arc::new(BlockProcessor::new(
        rpc,
        db,
        dao,
        event_publisher,
        config.network,
        miner_pools,
        miner_pool_ids,
        peer_crawler,
    ));

    // Catch up with the blockchain
    let last_height = match processor.catch_up(&config).await {
        Ok(h) => h,
        Err(e) => {
            error!("Catch-up failed: {e}");
            std::process::exit(1);
        }
    };

    // Bootstrap the address_balances matview now that we're at the tip.
    // First call after V21 migration is non-CONCURRENT (matview is empty).
    if let Err(e) = processor.db.refresh_address_balances().await {
        error!("Failed to bootstrap address_balances matview: {e:?}");
    } else {
        info!("Bootstrapped address_balances matview");
    }

    if let Err(e) = processor.sync_governance(last_height as i32).await {
        error!("Failed to bootstrap governance: {e}");
    }

    // Fill the peer set as live sync starts.
    processor.bootstrap_peer_crawl();

    info!(last_height, "Starting continuous indexing...");

    // Channel for ZMQ block notifications
    let (zmq_tx, zmq_rx) = mpsc::channel::<String>(32);

    // Channel for ZMQ rawtx notifications
    let (rawtx_tx, rawtx_rx) = mpsc::channel::<Vec<u8>>(256);

    // Channel for ZMQ rawtxlock notifications: (txid_hex, islock_hex)
    let (rawtxlock_tx, rawtxlock_rx) = mpsc::channel::<(String, String)>(256);

    // Channel for ZMQ rawchainlock notifications: locked block height
    let (rawchainlock_tx, rawchainlock_rx) = mpsc::channel::<i32>(32);

    // Spawn ZMQ listeners
    let zmq_url = config.zmq_url.clone();
    tokio::spawn(async move {
        zmq_listener(zmq_url, zmq_tx).await;
    });

    let zmq_rawtx_url = config.zmq_url.clone();
    tokio::spawn(async move {
            zmq_rawtx_listener(zmq_rawtx_url, rawtx_tx, rawtxlock_tx).await;
    });

    let zmq_rawchainlock_url = config.zmq_url.clone();
    tokio::spawn(async move {
        zmq_rawchainlock_listener(zmq_rawchainlock_url, rawchainlock_tx).await;
    });

    let snapshot_processor = Arc::clone(&processor);
    tokio::spawn(async move {
        snapshot_processor.snapshot_loop(snapshot_peers).await;
    });

    let analyze_interval_secs = config.analyze_interval_secs;
    tokio::spawn(async move {
        analyze_loop(analyze_db, analyze_interval_secs).await;
    });

    // Spawn polling fallback
    let poll_processor = Arc::clone(&processor);
    let poll_interval = config.poll_interval_secs;
    let (poll_tx, poll_rx) = mpsc::channel::<()>(1);

    tokio::spawn(async move {
        polling_loop(poll_processor, poll_interval, poll_tx).await;
    });

    // Main loop: process ZMQ and poll events
    continuous_indexing(processor, zmq_rx, rawtx_rx, rawtxlock_rx, rawchainlock_rx, poll_rx, config).await;
}

async fn analyze_loop(db: Database, interval_secs: u64) {
    let mut interval = tokio::time::interval(std::time::Duration::from_secs(interval_secs));
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);

    loop {
        interval.tick().await;
        if let Err(e) = db.analyze().await {
            warn!("Periodic ANALYZE failed: {e}");
        }
    }
}

async fn polling_loop(processor: Arc<BlockProcessor>, interval_secs: u64, tx: mpsc::Sender<()>) {
    let mut interval = tokio::time::interval(std::time::Duration::from_secs(interval_secs));

    loop {
        interval.tick().await;

        match processor.rpc.get_block_count().await {
            Ok(chain_height) => {
                let db_height: i64 = processor
                    .db
                    .get_max_block_height()
                    .await
                    .expect("Failed to get max block height from database");

                if chain_height > db_height {
                    info!(chain_height, db_height, "Polling: new blocks detected");
                    let _ = tx.send(()).await;
                }
            }
            Err(e) => {
                warn!("Polling: RPC error: {e}");
            }
        }
    }
}

async fn continuous_indexing(
    processor: Arc<BlockProcessor>,
    mut zmq_rx: mpsc::Receiver<String>,
    mut rawtx_rx: mpsc::Receiver<Vec<u8>>,
    mut rawtxlock_rx: mpsc::Receiver<(String, String)>,
    mut rawchainlock_rx: mpsc::Receiver<i32>,
    mut poll_rx: mpsc::Receiver<()>,
    config: Config,
) {
    let mut mempool_sync = tokio::time::interval(std::time::Duration::from_secs(config.mempool_sync_interval_secs));
    mempool_sync.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);

    loop {
        tokio::select! {
            Some(hash) = zmq_rx.recv() => {
                // ZMQ notified us of a new block — use the hash directly, no extra RPC call
                info!("ZMQ: new block detected: {}", hash);
                match processor.index_block_by_hash(&hash).await {
                    Ok(None) => info!("Block {} already indexed, skipping", hash),
                    Ok(Some(_)) => {
                        if let Err(e) = processor.sync_masternodes().await {
                            error!("Failed to sync masternode list: {}", e);
                        }
                        let tip = processor.db.get_max_block_height().await.unwrap_or(0) as i32;
                        if let Err(e) = processor.sync_governance(tip).await {
                            error!("Failed to sync governance: {}", e);
                        }
                        processor
                            .tick_address_balances_refresh(config.address_balances_refresh_blocks)
                            .await;
                        processor.tick_peer_crawl();
                    },
                    Err(e) => error!("Failed to index block {}: {}", hash, e),
                }

                backoff_sleep(1).await;
            }
            Some(raw_bytes) = rawtx_rx.recv() => {
                match processor.index_pending_transaction(raw_bytes, &config).await {
                    Ok(true)  => info!("Indexed pending transaction"),
                    Ok(false) => info!("Pending transaction already exists, skipping"),
                    Err(e)    => error!("Failed to index pending transaction: {e}"),
                }
            }
            Some((txid, lock_hex)) = rawtxlock_rx.recv() => {
                if let Err(e) = processor.apply_instant_lock(txid, lock_hex).await {
                    error!("Failed to apply instant lock: {e}");
                }
            }
            Some(height) = rawchainlock_rx.recv() => {
                if let Err(e) = processor.apply_chain_lock(height).await {
                    error!("Failed to apply chain lock: {e}");
                }
            }
            _ = mempool_sync.tick() => {
                if let Err(e) = processor.sync_mempool(&config).await {
                    error!("Mempool sync failed: {e}");
                }
            }
            Some(()) = poll_rx.recv() => {
                // Polling detected new blocks
                info!("Polling: new blocks detected");
                index_new_blocks(&processor, &config).await;
                backoff_sleep(1).await;
            }
        }
    }
}

async fn index_new_blocks(processor: &BlockProcessor, config: &Config) {
    let chain_height: i64 = processor.rpc.get_block_count().await
        .expect("Could not get block count from RPC");

    let db_height: i64 = processor.db.get_max_block_height().await
        .expect("Could not read max block height from database");

    for height in (db_height + 1)..=chain_height {
        match processor.index_block_by_height(height).await {
            Ok(None) => info!("Block {} already indexed, skipping", height),
            Ok(Some(hash)) => {
                info!("Indexed live block {} ({})", height, hash);
                processor
                    .tick_address_balances_refresh(config.address_balances_refresh_blocks)
                    .await;
                processor.tick_peer_crawl();
            }
            Err(e) => error!("Failed to index block with height {}: {}", height, e),
        }
    }

    if let Err(e) = processor.sync_masternodes().await {
        error!("Failed to sync masternode list: {}", e);
    }

    let tip = processor.db.get_max_block_height().await.unwrap_or(0) as i32;
    if let Err(e) = processor.sync_governance(tip).await {
        error!("Failed to sync governance: {}", e);
    }
}

async fn backoff_sleep(seconds: u64) {
    warn!(seconds, "Backing off before retry");
    tokio::time::sleep(std::time::Duration::from_secs(seconds)).await;
}
