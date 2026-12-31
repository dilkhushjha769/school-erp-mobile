//! A teacher's class lists and report card photos.
//! Report cards belong to the class in-charge (and admin); a student sees their own.
use axum::{extract::{Multipart, Path, Query, State}, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, files::read_form, push::Message, App};

const STAFF: [&str; 2] = ["teacher", "admin"];

#[derive(Deserialize)]
pub struct ForClass { cls: String }

async fn check(app: &App, user: &User, cls: &str, subject_teacher_too: bool) -> Result<()> {
    user.allow(&STAFF)?;
    if user.role == "admin" { return Ok(()); }
    let ok: bool = sqlx::query_scalar("select exists(select 1 from class_incharge where teacher_id = $1 and cls = $2)
            or ($3 and exists(select 1 from class_teaching where teacher_id = $1 and cls = $2))")
        .bind(user.id).bind(cls).bind(subject_teacher_too).fetch_one(&app.db).await?;
    if ok { Ok(()) } else { Err(ApiError(StatusCode::FORBIDDEN, "This is not your class")) }
}

async fn class_of(app: &App, student: Uuid) -> Result<String> {
    sqlx::query_scalar("select cls from profiles where id = $1 and role = 'student'")
        .bind(student).fetch_optional(&app.db).await?.ok_or(ApiError::missing())
}

/// Names and roll numbers of a class, with report cards for those who may see them.
pub async fn class_list(State(app): State<App>, user: User, Query(q): Query<ForClass>) -> Result<Json<Value>> {
    check(&app, &user, &q.cls, true).await?;
    let own = check(&app, &user, &q.cls, false).await.is_ok();
    let sql = r#"select coalesce(json_agg(s order by length(s.roll), s.roll, s.name), '[]') from (
        select p.id, p.name, p.roll, coalesce((select json_agg(json_build_object('id', r.id, 'term', r.term) order by r.created_at desc)
            from report_cards r where r.student_id = p.id and $2), '[]') as cards
        from profiles p where p.role = 'student' and p.cls = $1) s"#;
    Ok(Json(sqlx::query_scalar(sql).bind(q.cls).bind(own).fetch_one(&app.db).await?))
}

pub async fn upload(State(app): State<App>, user: User, Path(student): Path<Uuid>, form: Multipart) -> Result<StatusCode> {
    check(&app, &user, &class_of(&app, student).await?, false).await?;
    let mut form = read_form(form).await?;
    let term = form.text("term").to_owned();
    if term.is_empty() || term.chars().count() > 40 { return Err(ApiError::bad("Choose the exam")); }
    if !form.is_photo() { return Err(ApiError::bad("Choose a photo of the report card")); }
    let file = app.put(user.id, "reports", &mut form).await?.ok_or(ApiError::bad("Choose a photo of the report card"))?;
    let old: Option<String> = sqlx::query_scalar("select path from report_cards where student_id = $1 and term = $2")
        .bind(student).bind(&term).fetch_optional(&app.db).await?;
    let id: Uuid = sqlx::query_scalar("insert into report_cards (student_id, term, path, name, uploaded_by) values ($1, $2, $3, $4, $5)
            on conflict (student_id, term) do update set path = excluded.path, name = excluded.name, uploaded_by = excluded.uploaded_by, created_at = now()
            returning id")
        .bind(student).bind(&term).bind(&file.path).bind(&file.name).bind(user.id).fetch_one(&app.db).await?;
    app.remove(old).await;
    let (title, href) = (format!("{term} report card is ready"), format!("/marks?card={id}"));
    sqlx::query("insert into notices (student_id, type, title, href) values ($1, 'doc', $2, $3)")
        .bind(student).bind(&title).bind(&href).execute(&app.db).await?;
    app.push(vec![Message { student, title, href }]);
    Ok(StatusCode::CREATED)
}

pub async fn remove(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    let student: Uuid = sqlx::query_scalar("select student_id from report_cards where id = $1")
        .bind(id).fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    check(&app, &user, &class_of(&app, student).await?, false).await?;
    let path: Option<String> = sqlx::query_scalar("delete from report_cards where id = $1 returning path")
        .bind(id).fetch_optional(&app.db).await?;
    app.remove(path).await;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn link(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<Json<Value>> {
    let (student, path): (Uuid, String) = sqlx::query_as("select student_id, path from report_cards where id = $1")
        .bind(id).fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    if student != user.id { check(&app, &user, &class_of(&app, student).await?, false).await?; }
    Ok(Json(json!({ "url": app.link(&path, 300).await? })))
}

/// The signed-in student's own report cards.
pub async fn mine(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.student()?;
    let sql = "select coalesce(json_agg(r), '[]') from (select id, term from report_cards where student_id = $1 order by created_at desc) r";
    Ok(Json(sqlx::query_scalar(sql).bind(user.id).fetch_one(&app.db).await?))
}
