mod address_activity;
mod address_payouts;
mod address_stats;
mod address_transactions;
mod addresses;
mod blocks;
mod chain_stats;
mod inputs;
mod masternodes;
mod network_snapshots;
mod outputs;
mod transactions;
mod utxo;

pub use chain_stats::ChainStatsHour;
pub use masternodes::MasternodeShare;
pub use network_snapshots::NetworkSnapshot;

use deadpool_postgres::{Client, Pool, PoolError};

/// Maximum rows per batched INSERT to stay under PostgreSQL's 32 767 parameter limit.
pub(crate) const BATCH_SIZE: usize = 1024;

/// Builds a placeholder string like `($1,$2,$3),($4,$5,$6)` for a batch INSERT.
pub(crate) fn build_placeholders(n_rows: usize, n_cols: usize) -> String {
    let mut s = String::with_capacity(n_rows * (n_cols * 4 + 3));

    for row in 0..n_rows {
        if row > 0 {
            s.push(',');
        }
        s.push('(');
        for col in 0..n_cols {
            if col > 0 {
                s.push(',');
            }
            s.push('$');
            s.push_str(&(row * n_cols + col + 1).to_string());
        }
        s.push(')');
    }
    s
}

#[derive(Clone)]
pub struct Database {
    pool: Pool,
}

impl Database {
    pub fn new(pool: Pool) -> Self {
        Self { pool }
    }

    /// Acquire a pool connection so the caller can open a transaction.
    pub async fn begin(&self) -> Result<Client, PoolError> {
        self.pool.get().await
    }

    pub async fn analyze(&self) -> Result<(), PoolError> {
        let client = self.pool.get().await?;
        client
            .batch_execute("ANALYZE blocks, transactions, addresses, address_balances")
            .await?;

        Ok(())
    }
}