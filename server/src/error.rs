use axum::{http::StatusCode, response::{IntoResponse, Response}, Json};

pub struct ApiError(pub StatusCode, pub &'static str);
pub type Result<T> = std::result::Result<T, ApiError>;

impl ApiError {
    pub fn bad(msg: &'static str) -> Self { Self(StatusCode::BAD_REQUEST, msg) }
    pub fn missing() -> Self { Self(StatusCode::NOT_FOUND, "Not found") }
    pub fn internal(e: impl std::fmt::Display) -> Self {
        tracing::error!("{e}");
        Self(StatusCode::INTERNAL_SERVER_ERROR, "Something went wrong. Please try again.")
    }
}
impl From<sqlx::Error> for ApiError { fn from(e: sqlx::Error) -> Self { Self::internal(e) } }
impl From<reqwest::Error> for ApiError { fn from(e: reqwest::Error) -> Self { Self::internal(e) } }
impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(serde_json::json!({ "error": self.1 }))).into_response()
    }
}
