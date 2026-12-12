use deadpool_postgres::PoolError;
use futures::pin_mut;
use tokio_postgres::Transaction;
use tokio_postgres::binary_copy::BinaryCopyInWriter;
use tokio_postgres::types::{ToSql, Type};

use super::Database;

impl Database {
    /// Bulk-insert coinbase payouts (V42). Rows are
    /// `(address_id, block_height, tx_id, vout_index, amount)`.
    /// ON CONFLICT DO NOTHING keeps replays and reorg reprocessing idempotent.
    pub async fn insert_address_payouts_batch(
        &self,
        client: &Transaction<'_>,
        rows: &[(i32, i32, i32, i32, i64)],
    ) -> Result<(), PoolError> {
        if rows.is_empty() {
            return Ok(());
        }

        client
            .batch_execute(
                "CREATE TEMP TABLE IF NOT EXISTS address_payouts_stage (\
                    address_id INT, \
                    block_height INT, \
                    tx_id INT, \
                    vout_index INT, \
                    amount BIGINT\
                 ); \
                 TRUNCATE address_payouts_stage",
            )
            .await?;

        let sink = client
            .copy_in(
                "COPY address_payouts_stage \
                 (address_id, block_height, tx_id, vout_index, amount) \
                 FROM STDIN BINARY",
            )
            .await?;
        let types = [Type::INT4, Type::INT4, Type::INT4, Type::INT4, Type::INT8];
        let writer = BinaryCopyInWriter::new(sink, &types);
        pin_mut!(writer);

        for (address_id, block_height, tx_id, vout_index, amount) in rows {
            let values: [&(dyn ToSql + Sync); 5] = [
                address_id,
                block_height,
                tx_id,
                vout_index,
                amount,
            ];
            writer.as_mut().write(&values).await?;
        }
        writer.finish().await?;

        client
            .execute(
                "INSERT INTO address_payouts \
                 (address_id, block_height, tx_id, vout_index, amount) \
                 SELECT address_id, block_height, tx_id, vout_index, amount \
                 FROM address_payouts_stage \
                 ON CONFLICT DO NOTHING",
                &[],
            )
            .await?;

        Ok(())
    }
}
