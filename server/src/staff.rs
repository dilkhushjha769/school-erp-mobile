//! Teacher and admin endpoints. A teacher only sees their own class.
use axum::{extract::{Path, State}, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, push::Message, App};

const STAFF: [&str; 2] = ["teacher", "admin"];

pub async fn inbox(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    let sql = r#"with s as (select id, name, roll, cls from profiles where role = 'student' and ($1 or cls = $2))
    select json_build_object(
      'documents', coalesce((select json_agg(x) from (select s.id as student_id, s.name as student, d.kind, d.name, d.created_at
          from documents d join s on s.id = d.student_id order by d.created_at desc limit 200) x), '[]'),
      'submissions', coalesce((select json_agg(x) from (select s.id as student_id, s.name as student, w.assignment_key, w.name, w.grade, w.created_at
          from submissions w join s on s.id = w.student_id order by w.created_at desc limit 200) x), '[]'),
      'leaves', coalesce((select json_agg(x) from (select l.id, s.name as student, l.reason, l.from_date, l.to_date, l.status, l.file_name
          from leaves l join s on s.id = l.student_id order by l.created_at desc limit 200) x), '[]'),
      'tickets', coalesce((select json_agg(x) from (select t.id, s.name as student, t.kind, t.topic, t.mood, t.body as text, t.status, t.file_name
          from tickets t join s on s.id = t.student_id order by t.created_at desc limit 200) x), '[]')
    )"#;
    let body: Value = sqlx::query_scalar(sql).bind(user.role == "admin").bind(&user.cls).fetch_one(&app.db).await?;
    Ok(Json(body))
}

/// Short-lived download link. `kind` is leave, ticket, receipt, document or work.
pub async fn file_link(State(app): State<App>, user: User, Path((kind, id, key)): Path<(String, Uuid, String)>) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    // For document and work, `id` is the student and `key` picks the file; otherwise `id` is the record.
    let sql = match kind.as_str() {
        "document" => "select f.path from documents f join profiles p on p.id = f.student_id where f.student_id = $1 and f.kind = $2 and ($3 or p.cls = $4)",
        "work" => "select f.path from submissions f join profiles p on p.id = f.student_id where f.student_id = $1 and f.assignment_key = $2 and ($3 or p.cls = $4)",
        "leave" => "select f.file_path from leaves f join profiles p on p.id = f.student_id where f.id = $1 and $2 <> '' and ($3 or p.cls = $4)",
        "ticket" => "select f.file_path from tickets f join profiles p on p.id = f.student_id where f.id = $1 and $2 <> '' and ($3 or p.cls = $4)",
        "receipt" if user.role == "admin" => "select f.receipt_path from fees f join profiles p on p.id = f.student_id where f.id = $1 and $2 <> '' and ($3 or p.cls = $4)",
        _ => return Err(ApiError::missing()),
    };
    let path: Option<String> = sqlx::query_scalar(sql)
        .bind(id).bind(key).bind(user.role == "admin").bind(&user.cls)
        .fetch_optional(&app.db).await?.flatten();
    Ok(Json(json!({ "url": app.link(&path.ok_or(ApiError::missing())?, 300).await? })))
}

#[derive(Deserialize)]
pub struct Decision { status: String }

/// Changes a status and notifies the student in the same statement.
async fn decide(app: &App, sql: &'static str, id: Uuid, user: &User, status: &str) -> Result<StatusCode> {
    let sql = format!("{sql} returning student_id, title, href");
    let sent: Vec<(Uuid, String, String)> = sqlx::query_as(&sql).bind(id).bind(status).bind(user.role == "admin").bind(&user.cls)
        .fetch_all(&app.db).await?;
    if sent.is_empty() { return Err(ApiError::missing()); }
    app.push(sent.into_iter().map(|(student, title, href)| Message { student, title, href }).collect());
    Ok(StatusCode::NO_CONTENT)
}

pub async fn decide_leave(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(d): Json<Decision>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    if !["Approved", "Rejected"].contains(&d.status.as_str()) { return Err(ApiError::bad("Unknown status")); }
    decide(&app, "with u as (update leaves l set status = $2 from profiles p where l.id = $1 and p.id = l.student_id and ($3 or p.cls = $4) returning l.id, l.student_id)
        insert into notices (student_id, type, title, href) select student_id, 'leave', 'Leave ' || lower($2), '/leave?focus=' || id from u", id, &user, &d.status).await
}

pub async fn solve_ticket(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    decide(&app, "with u as (update tickets t set status = $2 from profiles p where t.id = $1 and p.id = t.student_id and ($3 or p.cls = $4) returning t.id, t.student_id, t.kind)
        insert into notices (student_id, type, title, href) select student_id, 'help', kind || ' solved', '/help?focus=' || id from u", id, &user, "Solved").await
}

pub async fn verify_fee(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(d): Json<Decision>) -> Result<StatusCode> {
    user.allow(&["admin"])?;
    if !["Paid", "Due"].contains(&d.status.as_str()) { return Err(ApiError::bad("Unknown status")); }
    decide(&app, "with u as (update fees f set status = $2 from profiles p where f.id = $1 and p.id = f.student_id and ($3 or p.cls = $4) returning f.id, f.student_id, f.title)
        insert into notices (student_id, type, title, href) select student_id, 'fee', title || case $2 when 'Paid' then ' fee received' else ' receipt not accepted' end, '/fees?focus=' || id from u", id, &user, &d.status).await
}

#[derive(Deserialize)]
pub struct Announcement { title: String, cls: Option<String> }

/// Notifies a class. A teacher always sends to their own; an admin may choose one, or all.
pub async fn announce(State(app): State<App>, user: User, Json(a): Json<Announcement>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    let title = a.title.trim();
    if title.is_empty() || title.chars().count() > 120 { return Err(ApiError::bad("Write a short title")); }
    let cls = if user.role == "admin" { a.cls } else { Some(user.cls) };
    let sent: Vec<Uuid> = sqlx::query_scalar("insert into notices (student_id, type, title, href)
            select id, 'event', $1, '/notifications' from profiles where role = 'student' and ($2::text is null or cls = $2)
            returning student_id")
        .bind(title).bind(cls).fetch_all(&app.db).await?;
    app.push(sent.into_iter().map(|student| Message { student, title: title.to_owned(), href: "/notifications".into() }).collect());
    Ok(StatusCode::CREATED)
}
