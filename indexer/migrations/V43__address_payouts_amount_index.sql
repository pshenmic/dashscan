-- Proposal payouts are looked up by address and exact amount. The existing
-- address_payouts_address_height_idx has to scan every payout of the address
-- to apply the amount filter; with amount as the second key the lookup reads
-- only the matching proposal cycles.
--
-- NOTE: plain CREATE INDEX takes a write lock while building. On a live node
-- build it with CREATE INDEX CONCURRENTLY (outside a transaction) instead.
CREATE INDEX address_payouts_address_amount_height_idx
    ON address_payouts (address_id, amount, block_height)
    INCLUDE (tx_id);
