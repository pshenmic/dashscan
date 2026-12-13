use deadpool_redis::Pool;
use deadpool_redis::redis::AsyncCommands;

use crate::errors::redis_error::RedisError;

const INSTANT_LOCK_CHANNEL: &str = "instant-lock";

/// Publishes live events for API consumers.
pub struct EventPublisher {
    pool: Pool,
}

impl EventPublisher {
    pub fn new(pool: Pool) -> Self {
        Self { pool }
    }

    pub async fn publish_instant_lock(&self, txid: &str, lock_hex: &str) -> Result<(), RedisError> {
        let mut conn = self.pool.get().await?;
        let payload = serde_json::json!({
            "txid": txid,
            "instantLock": lock_hex,
        })
        .to_string();

        let _: () = conn.publish(INSTANT_LOCK_CHANNEL, payload).await?;
        Ok(())
    }
}
