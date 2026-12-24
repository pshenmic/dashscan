-- Keep outpoints in transaction order within each address for locality
-- when joining transactions and tx_outputs. Including amount preserves
-- V35's coverage of wallet balance sums. The API sorts by amount separately.
--
-- For a live indexer, build this index with CREATE INDEX CONCURRENTLY
-- outside Refinery's transaction. Verify it is valid before dropping
-- utxo_address_id_idx with DROP INDEX CONCURRENTLY, then run migrate.
CREATE INDEX IF NOT EXISTS utxo_address_outpoint_idx
    ON utxo (address_id, tx_id, vout_index)
    INCLUDE (amount)
    WHERE address_id IS NOT NULL;

-- A failed concurrent build can leave an invalid index with the same name.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM pg_index
        WHERE indexrelid = 'utxo_address_outpoint_idx'::regclass
          AND indrelid = 'utxo'::regclass AND indisvalid
    ) THEN
        RAISE EXCEPTION 'utxo_address_outpoint_idx is invalid. Rebuild it before migrating';
    END IF;
END $$;

DROP INDEX IF EXISTS utxo_address_id_idx;
