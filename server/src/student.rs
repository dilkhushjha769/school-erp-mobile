use axum::{extract::{Multipart, Path, State}, http::StatusCode, Json};
use chrono::NaiveDate;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, files::read_form, App};

const KINDS: [&str; 5] = ["id", "birth", "photo", "medical", "address"];

/// Everything the app needs, in one round trip.
pub async fn state(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.student()?;
    // Each query builds its own JSON, so the database does the shaping.
    let sql = r#"select json_build_object(
      'profile', (select row_to_json(p) from (select name, cls, roll, adm, parent, phone, blood, route from profiles where id = $1) p),
      'fees', coalesce((select json_agg(f order by f.due_on) from (
          select id, title, amount, due_on, status,
            case status when 'Paid' then 'Paid' else 'Due ' || to_char(due_on, 'FMDD Mon') end as date,
            case when receipt_name is null then null else json_build_object('name', receipt_name) end as receipt
          from fees where student_id = $1) f), '[]'),
      'docs', coalesce((select json_object_agg(kind, json_build_object('name', name)) from documents where student_id = $1), '{}'),
      'leaves', coalesce((select json_agg(l) from (
          select id, reason, from_date, to_date, status from leaves where student_id = $1 order by created_at desc limit 50) l), '[]'),
      'tickets', coalesce((select json_agg(t) from (
          select id, kind, topic, mood, body as text, status from tickets where student_id = $1 order by created_at desc limit 50) t), '[]'),
      'submissions', coalesce((select json_object_agg(assignment_key, json_build_object('name', name, 'grade', grade)) from submissions where student_id = $1), '{}'),
      'notices', coalesce((select json_agg(n) from (
          select id, type, title, href, action, read, created_at from notices where student_id = $1 order by created_at desc limit 50) n), '[]')
    )"#;
    // The three lookups run side by side, so the app waits for the slowest one, not all of them.
    let (body, photo, class, attendance) = tokio::join!(
        sqlx::query_scalar::<_, Value>(sql).bind(user.id).fetch_one(&app.db),
        photo(&app, user.id),
        class_data(&app, user.id, &user.cls),
        sqlx::query_scalar::<_, Value>("select coalesce(json_object_agg(on_date, status), '{}') from attendance
            where student_id = $1 and on_date > current_date - 400").bind(user.id).fetch_one(&app.db),
    );
    let mut body = body?;
    // Separate, so the rest still loads before migration 0020.
    match crate::office::student_week(&app, &user.cls).await {
        Ok(week) => body["timetable"] = week,
        Err(e) => tracing::warn!("timetable unavailable (run 0020_academics.sql?): {e}"),
    }
    if let Some((path, url)) = photo? {
        body["profile"]["photo"] = json!(url);
        body["profile"]["photo_key"] = json!(path);
    }
    // Kept separate so the rest of the app still loads if migration 0003 has not been run.
    match class {
        Ok(data) => {
            for (key, value) in data.as_object().into_iter().flatten() { body[key] = value.clone(); }
        }
        Err(e) => tracing::warn!("class data unavailable (run 0003_classes.sql?): {e}"),
    }
    match attendance {
        Ok(days) => body["attendance"] = days,
        Err(e) => tracing::warn!("attendance unavailable (run 0004_attendance.sql?): {e}"),
    }
    Ok(Json(body))
}

pub async fn photo(app: &App, student: Uuid) -> sqlx::Result<Option<(String, String)>> {
    let path: Option<String> = sqlx::query_scalar("select photo_path from profiles where id = $1")
        .bind(student).fetch_one(&app.db).await?;
    let Some(path) = path else { return Ok(None) };
    // A storage hiccup should hide the photo, not the whole app.
    Ok(app.link(&path, 86_400).await.ok().map(|url| (path, url)))
}

async fn class_data(app: &App, student: Uuid, cls: &str) -> sqlx::Result<Value> {
    // Classmates get name and roll only, never contact details.
    let sql = r#"select json_build_object(
      'classes', coalesce((select json_agg(c) from (
          select subject as id, teacher, room, topic, done, total from class_subjects where cls = $2 order by subject) c), '[]'),
      'homework', coalesce((select json_agg(h) from (
          select id, subject, title, due_on, file_name from homework where cls = $2 order by due_on) h), '[]'),
      'quizzes', coalesce((select json_agg(q) from (
          select z.id, z.subject, z.title, z.held_on, z.max_score as max, s.score
          from quizzes z left join quiz_scores s on s.quiz_id = z.id and s.student_id = $1
          where z.cls = $2 order by z.held_on desc) q), '[]'),
      'classmates', coalesce((select json_agg(m) from (
          select name, roll, id = $1 as me from profiles where role = 'student' and cls = $2 and cls <> ''
          order by length(roll), roll, name) m), '[]')
    )"#;
    sqlx::query_scalar(sql).bind(student).bind(cls).fetch_one(&app.db).await
}

pub async fn add_document(State(app): State<App>, user: User, Path(kind): Path<String>, form: Multipart) -> Result<StatusCode> {
    user.student()?;
    if !KINDS.contains(&kind.as_str()) { return Err(ApiError::missing()); }
    let mut form = read_form(form).await?;
    let file = app.put(user.id, "documents", &mut form).await?.ok_or(ApiError::bad("Choose a file"))?;
    let old: Option<String> = sqlx::query_scalar("select path from documents where student_id = $1 and kind = $2")
        .bind(user.id).bind(&kind).fetch_optional(&app.db).await?;
    sqlx::query("insert into documents (student_id, kind, path, name) values ($1, $2, $3, $4)
                 on conflict (student_id, kind) do update set path = excluded.path, name = excluded.name, created_at = now()")
        .bind(user.id).bind(&kind).bind(&file.path).bind(&file.name).execute(&app.db).await?;
    app.remove(old).await;
    Ok(StatusCode::CREATED)
}

pub async fn remove_document(State(app): State<App>, user: User, Path(kind): Path<String>) -> Result<StatusCode> {
    user.student()?;
    let path: Option<String> = sqlx::query_scalar("delete from documents where student_id = $1 and kind = $2 returning path")
        .bind(user.id).bind(&kind).fetch_optional(&app.db).await?;
    app.remove(path).await;
    Ok(StatusCode::NO_CONTENT)
}

/// Stops one account from filling the storage with uploads.
async fn daily_limit(app: &App, sql: &'static str, student: Uuid) -> Result<()> {
    let sent: i64 = sqlx::query_scalar(sql).bind(student).fetch_one(&app.db).await?;
    if sent >= 10 { return Err(ApiError(StatusCode::TOO_MANY_REQUESTS, "Too many today. Please try again tomorrow.")); }
    Ok(())
}

pub async fn add_leave(State(app): State<App>, user: User, form: Multipart) -> Result<(StatusCode, Json<Value>)> {
    user.student()?;
    let mut form = read_form(form).await?;
    let date = |k: &str| form.text(k).parse::<NaiveDate>().map_err(|_| ApiError::bad("Choose the dates"));
    let (from, to) = (date("from")?, date("to")?);
    let reason = form.text("reason").to_owned();
    if !["Sick", "Family", "Function", "Other"].contains(&reason.as_str()) || to < from || (to - from).num_days() > 60 {
        return Err(ApiError::bad("Check the reason and dates"));
    }
    daily_limit(&app, "select count(*) from leaves where student_id = $1 and created_at > now() - interval '1 day'", user.id).await?;
    let file = app.put(user.id, "leaves", &mut form).await?;
    let id: Uuid = sqlx::query_scalar("insert into leaves (student_id, reason, from_date, to_date, file_path, file_name)
                                       values ($1, $2, $3, $4, $5, $6) returning id")
        .bind(user.id).bind(reason).bind(from).bind(to)
        .bind(file.as_ref().map(|f| &f.path)).bind(file.as_ref().map(|f| &f.name))
        .fetch_one(&app.db).await?;
    Ok((StatusCode::CREATED, Json(json!({ "id": id }))))
}

pub async fn add_ticket(State(app): State<App>, user: User, form: Multipart) -> Result<(StatusCode, Json<Value>)> {
    user.student()?;
    let mut form = read_form(form).await?;
    let (kind, topic, body) = (form.text("kind").to_owned(), form.text("topic").to_owned(), form.text("text").to_owned());
    let mood = Some(form.text("mood").to_owned()).filter(|m| !m.is_empty());
    let ok = ["Class", "Bus", "Fees", "Other"].contains(&topic.as_str()) && body.chars().count() <= 300 && match kind.as_str() {
        "Complaint" => !body.is_empty() && mood.is_none(),
        "Feedback" => matches!(mood.as_deref(), Some("Sad" | "Okay" | "Happy")),
        _ => false,
    };
    if !ok { return Err(ApiError::bad("Please fill in the form")); }
    daily_limit(&app, "select count(*) from tickets where student_id = $1 and created_at > now() - interval '1 day'", user.id).await?;
    let file = app.put(user.id, "tickets", &mut form).await?;
    let id: Uuid = sqlx::query_scalar("insert into tickets (student_id, kind, topic, mood, body, file_path, file_name)
                                       values ($1, $2, $3, $4, $5, $6, $7) returning id")
        .bind(user.id).bind(kind).bind(topic).bind(mood).bind(body)
        .bind(file.as_ref().map(|f| &f.path)).bind(file.as_ref().map(|f| &f.name))
        .fetch_one(&app.db).await?;
    Ok((StatusCode::CREATED, Json(json!({ "id": id }))))
}

pub async fn submit_work(State(app): State<App>, user: User, Path(key): Path<String>, form: Multipart) -> Result<StatusCode> {
    user.student()?;
    if key.is_empty() || key.len() > 40 || !key.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return Err(ApiError::missing());
    }
    let mut form = read_form(form).await?;
    let file = app.put(user.id, "work", &mut form).await?.ok_or(ApiError::bad("Choose a file"))?;
    let old: Option<String> = sqlx::query_scalar("select path from submissions where student_id = $1 and assignment_key = $2")
        .bind(user.id).bind(&key).fetch_optional(&app.db).await?;
    // Graded work is locked.
    let saved = sqlx::query("insert into submissions (student_id, assignment_key, path, name) values ($1, $2, $3, $4)
                             on conflict (student_id, assignment_key) do update set path = excluded.path, name = excluded.name, created_at = now()
                             where submissions.grade is null")
        .bind(user.id).bind(&key).bind(&file.path).bind(&file.name).execute(&app.db).await?;
    if saved.rows_affected() == 0 {
        app.remove(Some(file.path)).await;
        return Err(ApiError::bad("This work is already graded"));
    }
    app.remove(old).await;
    Ok(StatusCode::CREATED)
}

pub async fn undo_work(State(app): State<App>, user: User, Path(key): Path<String>) -> Result<StatusCode> {
    user.student()?;
    let path: String = sqlx::query_scalar("delete from submissions where student_id = $1 and assignment_key = $2 and grade is null returning path")
        .bind(user.id).bind(&key).fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    app.remove(Some(path)).await;
    Ok(StatusCode::NO_CONTENT)
}

/// Students can attach proof; only an admin can mark a fee as paid.
pub async fn add_receipt(State(app): State<App>, user: User, Path(id): Path<Uuid>, form: Multipart) -> Result<StatusCode> {
    user.student()?;
    let mut form = read_form(form).await?;
    let file = app.put(user.id, "receipts", &mut form).await?.ok_or(ApiError::bad("Choose a file"))?;
    let done = sqlx::query("update fees set status = 'Checking', receipt_path = $3, receipt_name = $4
                            where id = $1 and student_id = $2 and status = 'Due'")
        .bind(id).bind(user.id).bind(&file.path).bind(&file.name).execute(&app.db).await?;
    if done.rows_affected() == 0 {
        app.remove(Some(file.path)).await;
        return Err(ApiError::missing());
    }
    Ok(StatusCode::CREATED)
}

pub async fn read_notice(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    sqlx::query("update notices set read = true where id = $1 and student_id = $2")
        .bind(id).bind(user.id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn read_all(State(app): State<App>, user: User) -> Result<StatusCode> {
    sqlx::query("update notices set read = true where student_id = $1 and not read")
        .bind(user.id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn set_photo(State(app): State<App>, user: User, form: Multipart) -> Result<StatusCode> {
    let mut form = read_form(form).await?;
    if !form.is_photo() { return Err(ApiError::bad("Choose a photo")); }
    let file = app.put(user.id, "avatar", &mut form).await?.ok_or(ApiError::bad("Choose a photo"))?;
    let old: Option<String> = sqlx::query_scalar("select photo_path from profiles where id = $1")
        .bind(user.id).fetch_one(&app.db).await?;
    sqlx::query("update profiles set photo_path = $2 where id = $1").bind(user.id).bind(&file.path).execute(&app.db).await?;
    app.remove(old).await;
    Ok(StatusCode::CREATED)
}

pub async fn remove_photo(State(app): State<App>, user: User) -> Result<StatusCode> {
    let old: Option<String> = sqlx::query_scalar("select photo_path from profiles where id = $1")
        .bind(user.id).fetch_one(&app.db).await?;
    sqlx::query("update profiles set photo_path = null where id = $1").bind(user.id).execute(&app.db).await?;
    app.remove(old).await;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(serde::Deserialize)]
pub struct PushToken { token: String }

pub async fn save_push_token(State(app): State<App>, user: User, Json(body): Json<PushToken>) -> Result<StatusCode> {
    if !body.token.starts_with("ExponentPushToken[") && !body.token.starts_with("ExpoPushToken[") || body.token.len() > 200 {
        return Err(ApiError::bad("Not a push token"));
    }
    // A shared phone moves to whoever signed in last.
    sqlx::query("insert into push_tokens (token, user_id) values ($1, $2)
                 on conflict (token) do update set user_id = excluded.user_id, updated_at = now()")
        .bind(body.token).bind(user.id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn remove_push_token(State(app): State<App>, user: User, Json(body): Json<PushToken>) -> Result<StatusCode> {
    sqlx::query("delete from push_tokens where token = $1 and user_id = $2")
        .bind(body.token).bind(user.id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(serde::Deserialize)]
pub struct Contact { phone: String, blood: String }

pub fn valid_phone(phone: &str) -> bool {
    let digits = phone.chars().filter(char::is_ascii_digit).count();
    (7..=15).contains(&digits) && phone.len() <= 20 && phone.chars().all(|c| c.is_ascii_digit() || " +-".contains(c))
}

/// The only details a student may change. Name, roll and admission number belong to the school.
pub async fn update_profile(State(app): State<App>, user: User, Json(c): Json<Contact>) -> Result<StatusCode> {
    user.student()?;
    let (phone, blood) = (c.phone.trim(), c.blood.trim());
    if !valid_phone(phone) {
        return Err(ApiError::bad("Enter a valid phone number"));
    }
    if !["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].contains(&blood) {
        return Err(ApiError::bad("Choose a blood group"));
    }
    sqlx::query("update profiles set phone = $2, blood = $3 where id = $1")
        .bind(user.id).bind(phone).bind(blood).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}
