-- Precomputed coinbase payouts for GET /addresses/payouts. One row per
-- coinbase output that has an address: miner, masternode payee or treasury.
-- The output is identified by its natural key (tx_id, vout_index), the same
-- key tx_outputs and utxo use — no need to duplicate the 64-byte tx hash.
--
-- The endpoint returns only the latest N payouts per address plus a summary
-- (count, total amount, last payout). amount is kept here so the summary is a
-- single index-only aggregate over the address's history; txid and timestamp
-- are joined only for the N returned rows.
--
-- address_payouts_address_height_idx serves both reads:
--   * ORDER BY block_height DESC LIMIT N per address (latest payouts);
--   * COUNT(*) / SUM(amount) for the requested addresses (summary).
--
-- No backfill: databases are rebuilt from scratch on schema upgrades, and the
-- indexer (block_writer phase 7c) fills this table while indexing.
--
-- NOTE: plain CREATE INDEX takes a write lock while building. On a live node
-- build the indexes with CREATE INDEX CONCURRENTLY (outside a transaction)
-- instead.
CREATE TABLE address_payouts
(
    address_id   INTEGER NOT NULL,
    block_height INTEGER NOT NULL,
    tx_id        INTEGER NOT NULL,
    vout_index   INTEGER NOT NULL,
    amount       BIGINT  NOT NULL
);

-- Idempotency for replays / reorg reprocessing.
CREATE UNIQUE INDEX address_payouts_address_tx_vout_idx
    ON address_payouts (address_id, tx_id, vout_index);

-- Read index: latest N per address and the per-address summary aggregate.
-- vout_index is part of the key so ORDER BY block_height DESC, vout_index DESC
-- is satisfied by the index and LIMIT stops the scan early.
CREATE INDEX address_payouts_address_height_idx
    ON address_payouts (address_id, block_height DESC, vout_index DESC)
    INCLUDE (tx_id, amount);

-- Reorg cleanup: DELETE FROM address_payouts WHERE block_height = $1.
CREATE INDEX address_payouts_block_height_idx
    ON address_payouts (block_height);

-- Append-only except rare reorg deletes, so pages can be packed. A low vacuum
-- threshold keeps the visibility map current: both read queries are index-only
-- scans, and stale visibility turns them into heap fetches.
ALTER TABLE address_payouts SET (
    fillfactor = 100,
    autovacuum_vacuum_scale_factor = 0.02
);
