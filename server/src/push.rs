//! Push notifications through Expo's push service.
use serde_json::{json, Value};
use uuid::Uuid;

use crate::App;

pub struct Message { pub student: Uuid, pub title: String, pub href: String }

impl App {
    /// Runs in the background: a failed push never fails the request, the notice is already saved.
    pub fn push(&self, messages: Vec<Message>) {
        let app = self.clone();
        tokio::spawn(async move {
            if let Err(e) = app.deliver(messages).await { tracing::warn!("push not sent: {e}"); }
        });
    }

    async fn deliver(&self, messages: Vec<Message>) -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
        let mut batch = Vec::new();
        for m in messages {
            let tokens: Vec<String> = sqlx::query_scalar("select token from push_tokens where user_id = $1")
                .bind(m.student).fetch_all(&self.db).await?;
            batch.extend(tokens.into_iter().map(|to| json!({
                "to": to, "title": m.title, "sound": "default", "channelId": "school", "data": { "href": m.href }
            })));
        }
        // Expo accepts at most 100 messages per request.
        for chunk in batch.chunks(100) {
            let reply: Value = self.http.post(&self.push_url).json(chunk).send().await?.error_for_status()?.json().await?;
            for (message, ticket) in chunk.iter().zip(reply["data"].as_array().into_iter().flatten()) {
                if ticket["details"]["error"] == "DeviceNotRegistered" {
                    sqlx::query("delete from push_tokens where token = $1").bind(message["to"].as_str()).execute(&self.db).await?;
                } else if ticket["status"] == "error" {
                    tracing::warn!("push rejected: {}", ticket["message"]);
                }
            }
        }
        Ok(())
    }
}
