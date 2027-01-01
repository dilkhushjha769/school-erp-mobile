//! Verifies Supabase access tokens locally with the project's public keys,
//! so a normal request needs no call to the auth server.
use std::time::{Duration, Instant};

use axum::{extract::FromRequestParts, http::{header, request::Parts, StatusCode}};
use jsonwebtoken::{decode, decode_header, jwk::JwkSet, Algorithm, DecodingKey, Validation};
use serde::Deserialize;
use uuid::Uuid;

use crate::{error::{ApiError, Result}, App};

#[derive(Default)]
pub struct Keys { set: Option<JwkSet>, fetched: Option<Instant> }

#[derive(Deserialize)]
struct Claims { sub: Uuid, #[serde(default)] email: String }

pub struct User { pub id: Uuid, pub role: String, pub cls: String, pub email: String }

fn denied() -> ApiError { ApiError(StatusCode::UNAUTHORIZED, "Please sign in again") }

async fn key(app: &App, kid: &str) -> Result<DecodingKey> {
    let find = |set: &Option<JwkSet>| set.as_ref().and_then(|s| s.find(kid)).and_then(|j| DecodingKey::from_jwk(j).ok());
    if let Some(k) = find(&app.keys.read().await.set) { return Ok(k); }

    let mut keys = app.keys.write().await;
    // Refetch for a new key id, at most once a minute.
    if keys.fetched.is_none_or(|t| t.elapsed() > Duration::from_secs(60)) {
        keys.fetched = Some(Instant::now());
        let url = format!("{}/auth/v1/.well-known/jwks.json", app.supabase_url);
        keys.set = Some(app.http.get(url).send().await?.error_for_status()?.json().await?);
    }
    find(&keys.set).ok_or_else(denied)
}

impl FromRequestParts<App> for User {
    type Rejection = ApiError;

    async fn from_request_parts(parts: &mut Parts, app: &App) -> Result<Self> {
        let token = parts.headers.get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .ok_or_else(denied)?;
        let head = decode_header(token).map_err(|_| denied())?;
        // Asymmetric keys only; never trust the algorithm for anything else.
        if !matches!(head.alg, Algorithm::ES256 | Algorithm::RS256) { return Err(denied()); }
        let key = key(app, head.kid.as_deref().ok_or_else(denied)?).await?;

        let mut rules = Validation::new(head.alg);
        rules.set_audience(&["authenticated"]);
        rules.set_issuer(&[format!("{}/auth/v1", app.supabase_url)]);
        rules.set_required_spec_claims(&["exp", "sub", "aud", "iss"]);
        let Claims { sub: id, email } = decode::<Claims>(token, &key, &rules).map_err(|_| denied())?.claims;

        // Role comes from our table, never from anything the user can edit.
        // Read through jsonb, so this works before migration 0017 adds the column.
        let (role, cls, must_change): (String, String, bool) = sqlx::query_as(
            "select role::text, cls, coalesce((to_jsonb(p)->>'must_change')::boolean, false) from profiles p where id = $1")
            .bind(id).fetch_optional(&app.db).await?
            .ok_or(ApiError(StatusCode::FORBIDDEN, "Your school profile is not set up yet"))?;
        if role == "left" { return Err(ApiError(StatusCode::FORBIDDEN, "This account is closed")); }
        // On the first password (the date of birth) nothing opens until a new one is chosen.
        if must_change && !matches!(parts.uri.path(), "/me" | "/me/password") {
            return Err(ApiError(StatusCode::FORBIDDEN, "Choose a new password first"));
        }
        Ok(User { id, role, cls, email })
    }
}

impl User {
    pub fn student(&self) -> Result<()> { self.allow(&["student"]) }
    pub fn allow(&self, roles: &[&str]) -> Result<()> {
        if roles.contains(&self.role.as_str()) { Ok(()) } else { Err(ApiError(StatusCode::FORBIDDEN, "Not allowed")) }
    }
}
