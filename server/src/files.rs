//! Private files in Supabase Storage.
use std::collections::HashMap;

use axum::extract::Multipart;
use uuid::Uuid;

use crate::{error::{ApiError, Result}, App};

const BUCKET: &str = "school-files";
pub const MAX_BYTES: usize = 10 * 1024 * 1024;

pub struct Upload { bytes: Vec<u8>, mime: &'static str, ext: &'static str }
pub struct Stored { pub path: String, pub name: String }
pub struct Form { pub fields: HashMap<String, String>, pub file: Option<(Upload, String)> }

/// Trust the file's first bytes, not the name or type the client sent.
fn sniff(b: &[u8]) -> Option<(&'static str, &'static str)> {
    if b.starts_with(b"%PDF-") { Some(("application/pdf", "pdf")) }
    else if b.starts_with(&[0xFF, 0xD8, 0xFF]) { Some(("image/jpeg", "jpg")) }
    else if b.starts_with(b"\x89PNG\r\n\x1a\n") { Some(("image/png", "png")) }
    else if b.len() > 12 && &b[4..8] == b"ftyp" && matches!(&b[8..12], b"heic" | b"heix" | b"mif1") { Some(("image/heic", "heic")) }
    else { None }
}

pub async fn read_form(mut multipart: Multipart) -> Result<Form> {
    let bad = |_| ApiError::bad("Upload failed. Files must be under 10 MB.");
    let mut form = Form { fields: HashMap::new(), file: None };
    while let Some(field) = multipart.next_field().await.map_err(bad)? {
        let Some(key) = field.name().map(str::to_owned) else { continue };
        if key == "file" {
            let filename = field.file_name().unwrap_or("file").to_owned();
            let bytes = field.bytes().await.map_err(bad)?.to_vec();
            if bytes.len() > MAX_BYTES { return Err(ApiError::bad("Choose a file under 10 MB")); }
            let (mime, ext) = sniff(&bytes).ok_or(ApiError::bad("Only PDF or photo files"))?;
            form.file = Some((Upload { bytes, mime, ext }, filename));
        } else {
            form.fields.insert(key, field.text().await.map_err(bad)?);
        }
    }
    Ok(form)
}

impl Form {
    pub fn is_photo(&self) -> bool { self.file.as_ref().is_some_and(|(u, _)| u.mime.starts_with("image/")) }

    pub fn photo(&self) -> Option<(&'static str, &[u8])> {
        self.file.as_ref().map(|(u, _)| (u.mime, u.bytes.as_slice()))
    }

    pub fn text(&self, key: &str) -> &str { self.fields.get(key).map_or("", |s| s.trim()) }
}

impl App {
    fn storage(&self, method: reqwest::Method, tail: &str) -> reqwest::RequestBuilder {
        let request = self.http.request(method, format!("{}/storage/v1/object/{tail}", self.supabase_url))
            .header("apikey", &self.secret_key);
        // New `sb_secret_` keys are not JWTs and go in `apikey` only; legacy service_role keys also need Authorization.
        if self.secret_key.starts_with("sb_") { request } else { request.bearer_auth(&self.secret_key) }
    }

    pub async fn put(&self, student: Uuid, folder: &str, form: &mut Form) -> Result<Option<Stored>> {
        let Some((up, filename)) = form.file.take() else { return Ok(None) };
        // The storage path is built by the server, so a file name cannot escape the folder.
        let path = format!("{student}/{folder}/{}.{}", Uuid::new_v4(), up.ext);
        let sent = self.storage(reqwest::Method::POST, &format!("{BUCKET}/{path}"))
            .header("content-type", up.mime).body(up.bytes)
            .send().await?;
        if !sent.status().is_success() {
            // Log Supabase's reason; the student gets a short message.
            tracing::error!("storage upload failed: {} {}", sent.status(), sent.text().await.unwrap_or_default());
            return Err(ApiError(axum::http::StatusCode::BAD_GATEWAY, "File storage failed. Tell the school office."));
        }
        let name = form.fields.get("name").cloned().unwrap_or(filename).chars().take(120).collect();
        Ok(Some(Stored { path, name }))
    }

    pub async fn download(&self, path: &str) -> Result<Vec<u8>> {
        let got = self.storage(reqwest::Method::GET, &format!("{BUCKET}/{path}")).send().await?.error_for_status()?;
        Ok(got.bytes().await?.to_vec())
    }

    /// Best effort: a leftover file is harmless, a failed request for the student is not.
    pub async fn remove(&self, path: Option<String>) {
        if let Some(path) = path {
            let sent = self.storage(reqwest::Method::DELETE, &format!("{BUCKET}/{path}")).send().await;
            if let Err(e) = sent.and_then(|r| r.error_for_status()) { tracing::warn!("could not delete {path}: {e}"); }
        }
    }

    pub async fn link(&self, path: &str, seconds: u32) -> Result<String> {
        #[derive(serde::Deserialize)]
        struct Signed { #[serde(rename = "signedURL")] url: String }
        let signed: Signed = self.storage(reqwest::Method::POST, &format!("sign/{BUCKET}/{path}"))
            .json(&serde_json::json!({ "expiresIn": seconds }))
            .send().await?.error_for_status()?.json().await?;
        Ok(format!("{}/storage/v1{}", self.supabase_url, signed.url))
    }
}
