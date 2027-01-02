//! Teacher and admin endpoints. A teacher sees students only of the classes they are in charge of.
//! Homework, quizzes and scores are also open for a subject they teach (class_teaching).
use axum::{extract::{Multipart, Path, Query, State}, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, files::{read_form, Form}, push::Message, App};

const STAFF: [&str; 2] = ["teacher", "admin"];

pub async fn inbox(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    let sql = r#"with s as (select id, name, roll, cls from profiles p where role = 'student'
        and ($1 or exists(select 1 from class_incharge i where i.teacher_id = $2 and i.cls = p.cls)))
    select json_build_object(
      'documents', coalesce((select json_agg(x) from (select s.id as student_id, s.name as student, s.cls, d.kind, d.name, d.created_at
          from documents d join s on s.id = d.student_id order by d.created_at desc limit 200) x), '[]'),
      'submissions', coalesce((select json_agg(x) from (select s.id as student_id, s.name as student, s.cls, w.assignment_key, coalesce(h.title, w.assignment_key) as title, w.name, w.grade, w.created_at
          from submissions w join s on s.id = w.student_id left join homework h on h.id = w.assignment_key
          order by (w.grade is null) desc, w.created_at desc limit 200) x), '[]'),
      'leaves', coalesce((select json_agg(x) from (select l.id, s.id as student_id, s.name as student, s.cls, l.reason, l.from_date, l.to_date, l.status, l.file_name
          from leaves l join s on s.id = l.student_id order by (l.status = 'Waiting') desc, l.created_at desc limit 200) x), '[]'),
      'tickets', coalesce((select json_agg(x) from (select t.id, s.name as student, s.cls, t.kind, t.topic, t.mood, t.body as text, t.status, t.file_name
          from tickets t join s on s.id = t.student_id order by (t.status = 'Sent') desc, t.created_at desc limit 200) x), '[]'),
      'receipts', coalesce((select json_agg(x) from (select f.id, s.name as student, f.title, f.amount, f.receipt_name
          from fees f join s on s.id = f.student_id where $1 and f.status = 'Checking' order by f.due_on limit 200) x), '[]')
    )"#;
    let body: Value = sqlx::query_scalar(sql).bind(user.role == "admin").bind(user.id).fetch_one(&app.db).await?;
    Ok(Json(body))
}

/// Short-lived download link. `kind` is leave, ticket, receipt, document or work.
pub async fn file_link(State(app): State<App>, user: User, Path((kind, id, key)): Path<(String, Uuid, String)>) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    // For document and work, `id` is the student and `key` picks the file; otherwise `id` is the record.
    let sql = match kind.as_str() {
        "document" => "select f.path from documents f join profiles p on p.id = f.student_id where f.student_id = $1 and f.kind = $2 and ($3 or exists(select 1 from class_incharge i where i.teacher_id = $4 and i.cls = p.cls))",
        "work" => "select f.path from submissions f join profiles p on p.id = f.student_id where f.student_id = $1 and f.assignment_key = $2 and ($3 or exists(select 1 from class_incharge i where i.teacher_id = $4 and i.cls = p.cls))",
        "leave" => "select f.file_path from leaves f join profiles p on p.id = f.student_id where f.id = $1 and $2 <> '' and ($3 or exists(select 1 from class_incharge i where i.teacher_id = $4 and i.cls = p.cls))",
        "ticket" => "select f.file_path from tickets f join profiles p on p.id = f.student_id where f.id = $1 and $2 <> '' and ($3 or exists(select 1 from class_incharge i where i.teacher_id = $4 and i.cls = p.cls))",
        "receipt" if user.role == "admin" => "select f.receipt_path from fees f join profiles p on p.id = f.student_id where f.id = $1 and $2 <> '' and ($3 or exists(select 1 from class_incharge i where i.teacher_id = $4 and i.cls = p.cls))",
        _ => return Err(ApiError::missing()),
    };
    let path: Option<String> = sqlx::query_scalar(sql)
        .bind(id).bind(key).bind(user.role == "admin").bind(user.id)
        .fetch_optional(&app.db).await?.flatten();
    Ok(Json(json!({ "url": app.link(&path.ok_or(ApiError::missing())?, 300).await? })))
}

#[derive(Deserialize)]
pub struct Decision { status: String }

/// Changes a status and notifies the student in the same statement.
async fn decide(app: &App, sql: &'static str, id: Uuid, user: &User, status: &str) -> Result<StatusCode> {
    let sql = format!("{sql} returning student_id, title, href");
    let sent: Vec<(Uuid, String, String)> = sqlx::query_as(&sql).bind(id).bind(status).bind(user.role == "admin").bind(user.id)
        .fetch_all(&app.db).await?;
    if sent.is_empty() { return Err(ApiError::missing()); }
    app.push(sent.into_iter().map(|(student, title, href)| Message { student, title, href }).collect());
    Ok(StatusCode::NO_CONTENT)
}

pub async fn decide_leave(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(d): Json<Decision>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    if !["Approved", "Rejected"].contains(&d.status.as_str()) { return Err(ApiError::bad("Unknown status")); }
    decide(&app, "with u as (update leaves l set status = $2 from profiles p where l.id = $1 and l.status = 'Waiting' and p.id = l.student_id and ($3 or exists(select 1 from class_incharge i where i.teacher_id = $4 and i.cls = p.cls)) returning l.id, l.student_id)
        insert into notices (student_id, type, title, href) select student_id, 'leave', 'Leave ' || lower($2), '/leave?focus=' || id from u", id, &user, &d.status).await
}

pub async fn solve_ticket(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    decide(&app, "with u as (update tickets t set status = $2 from profiles p where t.id = $1 and t.status = 'Sent' and p.id = t.student_id and ($3 or exists(select 1 from class_incharge i where i.teacher_id = $4 and i.cls = p.cls)) returning t.id, t.student_id, t.kind)
        insert into notices (student_id, type, title, href) select student_id, 'help', kind || ' solved', '/help?focus=' || id from u", id, &user, "Solved").await
}

pub async fn verify_fee(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(d): Json<Decision>) -> Result<StatusCode> {
    user.allow(&["admin"])?;
    if !["Paid", "Due"].contains(&d.status.as_str()) { return Err(ApiError::bad("Unknown status")); }
    decide(&app, "with u as (update fees f set status = $2 from profiles p where f.id = $1 and p.id = f.student_id and ($3 or exists(select 1 from class_incharge i where i.teacher_id = $4 and i.cls = p.cls)) returning f.id, f.student_id, f.title)
        insert into notices (student_id, type, title, href) select student_id, 'fee', title || case $2 when 'Paid' then ' fee received' else ' receipt not accepted' end, '/fees?focus=' || id from u", id, &user, &d.status).await
}

#[derive(Deserialize)]
pub struct Announcement { title: String, cls: Option<String> }

/// Classes this teacher is in charge of.
async fn own_classes(app: &App, user: &User) -> Result<Vec<String>> {
    Ok(sqlx::query_scalar("select cls from class_incharge where teacher_id = $1 order by cls")
        .bind(user.id).fetch_all(&app.db).await?)
}

/// Notifies a class. A teacher sends to a class they are in charge of; an admin may choose one, or all.
pub async fn announce(State(app): State<App>, user: User, Json(a): Json<Announcement>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    let title = a.title.trim();
    if title.is_empty() || title.chars().count() > 120 { return Err(ApiError::bad("Write a short title")); }
    let cls = if user.role == "admin" {
        a.cls
    } else {
        let mine = own_classes(&app, &user).await?;
        let cls = a.cls.or_else(|| (mine.len() == 1).then(|| mine[0].clone())).ok_or(ApiError::bad("Choose a class"))?;
        if !mine.contains(&cls) { return Err(ApiError(StatusCode::FORBIDDEN, "You are not in charge of this class")); }
        Some(cls)
    };
    let sent: Vec<Uuid> = sqlx::query_scalar("insert into notices (student_id, type, title, href)
            select id, 'event', $1, '/notifications' from profiles where role = 'student' and ($2::text is null or cls = $2)
            returning student_id")
        .bind(title).bind(cls).fetch_all(&app.db).await?;
    app.push(sent.into_iter().map(|student| Message { student, title: title.to_owned(), href: "/notifications".into() }).collect());
    Ok(StatusCode::CREATED)
}

/// Announcements recently sent to my classes. One announcement is stored once per student.
pub async fn announcements(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    let sql = r#"select coalesce(json_agg(a), '[]') from (
        select n.title, p.cls, n.created_at, count(*) as students, count(*) filter (where n.read) as seen
        from notices n join profiles p on p.id = n.student_id
        where n.type = 'event' and n.href = '/notifications'
          and ($1 or exists(select 1 from class_incharge i where i.teacher_id = $2 and i.cls = p.cls))
        group by n.title, p.cls, n.created_at order by n.created_at desc limit 20) a"#;
    let body: Value = sqlx::query_scalar(sql).bind(user.role == "admin").bind(user.id).fetch_one(&app.db).await?;
    Ok(Json(body))
}

use crate::office::SUBJECTS;

/// The class a request is about. A teacher with one class may leave it out.
async fn target_class(app: &App, user: &User, cls: Option<String>) -> Result<String> {
    if let Some(cls) = cls.filter(|c| !c.is_empty()) { return Ok(cls); }
    if user.role != "admin" {
        let mine = own_classes(app, user).await?;
        if mine.len() == 1 { return Ok(mine[0].clone()); }
    }
    Err(ApiError::bad("Choose a class"))
}

/// Admin, class in-charge, or teacher of this subject in this class.
async fn may_teach(app: &App, user: &User, cls: &str, subject: &str) -> Result<()> {
    if user.role == "admin" { return Ok(()); }
    let ok: bool = sqlx::query_scalar("select exists(select 1 from class_incharge where teacher_id = $1 and cls = $2)
            or exists(select 1 from class_teaching where teacher_id = $1 and cls = $2 and subject = $3)")
        .bind(user.id).bind(cls).bind(subject).fetch_one(&app.db).await?;
    if ok { Ok(()) } else { Err(ApiError(StatusCode::FORBIDDEN, "You do not teach this subject in this class")) }
}

fn check_work(subject: &str, title: &str) -> Result<()> {
    if !SUBJECTS.contains(&subject) || title.trim().is_empty() || title.chars().count() > 100 {
        return Err(ApiError::bad("Check the subject and title"));
    }
    Ok(())
}

async fn tell_class(app: &App, cls: &str, kind: &str, title: String, href: String) -> Result<()> {
    let sent: Vec<Uuid> = sqlx::query_scalar("insert into notices (student_id, type, title, href)
            select id, $1, $2, $3 from profiles where role = 'student' and cls = $4 returning student_id")
        .bind(kind).bind(&title).bind(&href).bind(cls).fetch_all(&app.db).await?;
    app.push(sent.into_iter().map(|student| Message { student, title: title.clone(), href: href.clone() }).collect());
    Ok(())
}

fn day(form: &Form, key: &str) -> Result<chrono::NaiveDate> {
    form.text(key).parse().map_err(|_| ApiError::bad("Check the date"))
}

/// A multipart form, so the teacher can attach a file.
pub async fn add_homework(State(app): State<App>, user: User, form: Multipart) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    let mut form = read_form(form).await?;
    let (subject, title, due_on) = (form.text("subject").to_owned(), form.text("title").to_owned(), day(&form, "due_on")?);
    check_work(&subject, &title)?;
    let cls = target_class(&app, &user, Some(form.text("cls").to_owned())).await?;
    may_teach(&app, &user, &cls, &subject).await?;
    let file = app.put(user.id, "homework", &mut form).await?;
    let id: String = sqlx::query_scalar("insert into homework (cls, subject, title, due_on, file_path, file_name) values ($1, $2, $3, $4, $5, $6) returning id")
        .bind(&cls).bind(&subject).bind(&title).bind(due_on)
        .bind(file.as_ref().map(|f| &f.path)).bind(file.as_ref().map(|f| &f.name))
        .fetch_one(&app.db).await?;
    tell_class(&app, &cls, "work", format!("New homework: {title}"), format!("/assignments?focus={id}")).await?;
    Ok(StatusCode::CREATED)
}

/// Short-lived link to the file of one homework, for its class and for the staff who teach it.
pub async fn homework_file(State(app): State<App>, user: User, Path(id): Path<String>) -> Result<Json<Value>> {
    let (cls, subject, path): (String, String, Option<String>) = sqlx::query_as("select cls, subject, file_path from homework where id = $1")
        .bind(id).fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    if STAFF.contains(&user.role.as_str()) {
        may_teach(&app, &user, &cls, &subject).await?;
    } else if user.cls != cls {
        return Err(ApiError::missing());
    }
    Ok(Json(json!({ "url": app.link(&path.ok_or(ApiError::missing())?, 300).await? })))
}

/// Homework that the server posts by itself, once or every week. A multipart form, like add_homework.
pub async fn add_rule(State(app): State<App>, user: User, form: Multipart) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    let mut form = read_form(form).await?;
    let (subject, title, post_on) = (form.text("subject").to_owned(), form.text("title").to_owned(), day(&form, "post_on")?);
    check_work(&subject, &title)?;
    let at = chrono::NaiveTime::parse_from_str(form.text("at"), "%H:%M").map_err(|_| ApiError::bad("Check the time"))?;
    let due_days: i16 = form.text("due_days").parse().ok().filter(|d| (0..=60).contains(d)).ok_or(ApiError::bad("Check the due date"))?;
    let weekly = form.text("weekly") == "true";
    let today: chrono::NaiveDate = sqlx::query_scalar("select (now() at time zone $1)::date").bind(&app.timezone).fetch_one(&app.db).await?;
    if post_on < today { return Err(ApiError::bad("Choose today or a later day")); }
    let cls = target_class(&app, &user, Some(form.text("cls").to_owned())).await?;
    may_teach(&app, &user, &cls, &subject).await?;
    let file = app.put(user.id, "homework", &mut form).await?;
    sqlx::query("insert into homework_rules (teacher_id, cls, subject, title, weekly, next_on, at_time, due_days, file_path, file_name)
            values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)")
        .bind(user.id).bind(&cls).bind(&subject).bind(&title).bind(weekly).bind(post_on).bind(at).bind(due_days)
        .bind(file.as_ref().map(|f| &f.path)).bind(file.as_ref().map(|f| &f.name))
        .execute(&app.db).await?;
    Ok(StatusCode::CREATED)
}

pub async fn delete_rule(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    let (cls, subject): (String, String) = sqlx::query_as("select cls, subject from homework_rules where id = $1")
        .bind(id).fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    may_teach(&app, &user, &cls, &subject).await?;
    let path: Option<String> = sqlx::query_scalar("delete from homework_rules where id = $1 returning file_path")
        .bind(id).fetch_optional(&app.db).await?.flatten();
    // Homework already posted by this rule shares the file, so it stays then.
    let used: bool = sqlx::query_scalar("select exists(select 1 from homework where file_path = $1)").bind(&path).fetch_one(&app.db).await?;
    if !used { app.remove(path).await; }
    Ok(StatusCode::NO_CONTENT)
}

/// Posts the homework whose time has come and tells the class. It is one statement, so nothing is posted twice.
/// A weekly rule missed while the server was off is posted once, then waits for its next day.
/// Rules of a teacher who no longer teaches the class stay unposted.
async fn post_due(app: &App) -> std::result::Result<(), sqlx::Error> {
    let sql = r#"with due as (
          select r.*, (now() at time zone $1)::date as today from homework_rules r join profiles t on t.id = r.teacher_id
          where r.next_on + r.at_time <= now() at time zone $1
            and (t.role = 'admin'
              or exists(select 1 from class_incharge i where i.teacher_id = r.teacher_id and i.cls = r.cls)
              or exists(select 1 from class_teaching c where c.teacher_id = r.teacher_id and c.cls = r.cls and c.subject = r.subject))
          for update of r skip locked),
        posted as (insert into homework (cls, subject, title, due_on, file_path, file_name)
          select cls, subject, title, today + due_days::int, file_path, file_name from due returning id, cls, title),
        moved as (update homework_rules r set next_on = r.next_on + 7 * ((d.today - r.next_on) / 7 + 1)
          from due d where r.id = d.id and d.weekly),
        done as (delete from homework_rules r using due d where r.id = d.id and not d.weekly)
        insert into notices (student_id, type, title, href)
        select p.id, 'work', 'New homework: ' || h.title, '/assignments?focus=' || h.id
        from posted h join profiles p on p.cls = h.cls and p.role = 'student'
        returning student_id, title, href"#;
    let sent: Vec<(Uuid, String, String)> = sqlx::query_as(sql).bind(&app.timezone).fetch_all(&app.db).await?;
    app.push(sent.into_iter().map(|(student, title, href)| Message { student, title, href }).collect());
    Ok(())
}

/// Looks for due homework once a minute.
pub async fn run_rules(app: App) {
    let mut every = tokio::time::interval(std::time::Duration::from_secs(60));
    loop {
        every.tick().await;
        if let Err(e) = post_due(&app).await { tracing::error!("automatic homework: {e}"); }
    }
}

#[derive(Deserialize)]
pub struct NewQuiz { subject: String, title: String, held_on: chrono::NaiveDate, max: i32, cls: Option<String> }

pub async fn add_quiz(State(app): State<App>, user: User, Json(q): Json<NewQuiz>) -> Result<(StatusCode, Json<Value>)> {
    user.allow(&STAFF)?;
    check_work(&q.subject, &q.title)?;
    if !(1..=1000).contains(&q.max) { return Err(ApiError::bad("Check the maximum score")); }
    let cls = target_class(&app, &user, q.cls).await?;
    may_teach(&app, &user, &cls, &q.subject).await?;
    let id: Uuid = sqlx::query_scalar("insert into quizzes (cls, subject, title, held_on, max_score) values ($1, $2, $3, $4, $5) returning id")
        .bind(&cls).bind(&q.subject).bind(q.title.trim()).bind(q.held_on).bind(q.max).fetch_one(&app.db).await?;
    tell_class(&app, &cls, "event", format!("New quiz: {}", q.title.trim()), format!("/class?id={}&tab=Quizzes", q.subject)).await?;
    Ok((StatusCode::CREATED, Json(json!({ "id": id }))))
}

#[derive(Deserialize)]
pub struct Score { roll: String, score: i32 }

/// The class of a quiz, if this person may see and write its scores.
async fn quiz_class(app: &App, user: &User, id: Uuid) -> Result<String> {
    let (cls, subject): (String, String) = sqlx::query_as("select cls, subject from quizzes where id = $1")
        .bind(id).fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    may_teach(app, user, &cls, &subject).await?;
    Ok(cls)
}

/// Scores by roll number for one quiz.
pub async fn set_score(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(s): Json<Score>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    quiz_class(&app, &user, id).await?;
    let done = sqlx::query("insert into quiz_scores (quiz_id, student_id, score)
            select z.id, p.id, $3 from quizzes z join profiles p on p.cls = z.cls and p.role = 'student' and p.roll = $2
            where z.id = $1 and $3 between 0 and z.max_score
            on conflict (quiz_id, student_id) do update set score = excluded.score")
        .bind(id).bind(&s.roll).bind(s.score).execute(&app.db).await?;
    if done.rows_affected() == 0 { return Err(ApiError::bad("Check the roll number and score")); }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct ForClass { cls: Option<String> }

/// Homework and quizzes of one class. A subject teacher sees only their subjects.
pub async fn work(State(app): State<App>, user: User, Query(q): Query<ForClass>) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    let cls = target_class(&app, &user, q.cls).await?;
    let all: bool = user.role == "admin" || own_classes(&app, &user).await?.contains(&cls);
    let subjects: Vec<String> = sqlx::query_scalar("select subject from class_teaching where teacher_id = $1 and cls = $2")
        .bind(user.id).bind(&cls).fetch_all(&app.db).await?;
    if !all && subjects.is_empty() { return Err(ApiError(StatusCode::FORBIDDEN, "You do not teach this class")); }
    let sql = r#"select json_build_object(
      'homework', coalesce((select json_agg(h) from (
          select id, subject, title, due_on, file_name from homework where cls = $1 and ($2 or subject = any($3))
          order by due_on desc limit 50) h), '[]'),
      'rules', coalesce((select json_agg(r) from (
          select id, subject, title, weekly, next_on, to_char(at_time, 'HH24:MI') as at, due_days, file_name
          from homework_rules where cls = $1 and ($2 or subject = any($3)) order by next_on, at_time) r), '[]'),
      'quizzes', coalesce((select json_agg(q) from (
          select id, subject, title, held_on, max_score as max,
            (select count(*) from quiz_scores s where s.quiz_id = z.id) as scored
          from quizzes z where cls = $1 and ($2 or subject = any($3)) order by held_on desc limit 50) q), '[]'))"#;
    let body: Value = sqlx::query_scalar(sql).bind(cls).bind(all).bind(subjects).fetch_one(&app.db).await?;
    Ok(Json(body))
}

/// Every student of the quiz's class, with the score if one is entered.
pub async fn scores(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    quiz_class(&app, &user, id).await?;
    let sql = r#"select coalesce(json_agg(s order by length(s.roll), s.roll, s.name), '[]') from (
        select p.name, p.roll, q.score from quizzes z
        join profiles p on p.cls = z.cls and p.role = 'student'
        left join quiz_scores q on q.quiz_id = z.id and q.student_id = p.id
        where z.id = $1) s"#;
    let body: Value = sqlx::query_scalar(sql).bind(id).fetch_one(&app.db).await?;
    Ok(Json(body))
}

#[derive(Deserialize)]
pub struct Grade { grade: String }

pub async fn grade_work(State(app): State<App>, user: User, Path((student, key)): Path<(Uuid, String)>, Json(g): Json<Grade>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    if !["A+", "A", "B", "C", "D"].contains(&g.grade.as_str()) { return Err(ApiError::bad("Unknown grade")); }
    let sql = "with u as (update submissions w set grade = $3 from profiles p
          where w.student_id = $1 and w.assignment_key = $2 and p.id = w.student_id and ($4 or exists(select 1 from class_incharge i where i.teacher_id = $5 and i.cls = p.cls))
          returning w.student_id, w.assignment_key)
        insert into notices (student_id, type, title, href)
        select student_id, 'work', 'Work graded: ' || $3, '/assignments?focus=' || assignment_key from u
        returning student_id, title, href";
    let sent: Vec<(Uuid, String, String)> = sqlx::query_as(sql)
        .bind(student).bind(key).bind(g.grade).bind(user.role == "admin").bind(user.id)
        .fetch_all(&app.db).await?;
    if sent.is_empty() { return Err(ApiError::missing()); }
    app.push(sent.into_iter().map(|(student, title, href)| Message { student, title, href }).collect());
    Ok(StatusCode::NO_CONTENT)
}

/// One student of my batch: contact details, this year's attendance and recent leaves.
pub async fn student(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    let sql = r#"select json_build_object(
        'name', p.name, 'roll', p.roll, 'cls', p.cls, 'adm', p.adm, 'parent', p.parent, 'phone', p.phone, 'blood', p.blood,
        'days', (select count(*) from attendance a where a.student_id = p.id and a.on_date > current_date - 365),
        'present', (select count(*) from attendance a where a.student_id = p.id and a.on_date > current_date - 365 and a.status <> 'A'),
        'leaves', coalesce((select json_agg(l) from (
            select id, reason, from_date, to_date, status from leaves where student_id = p.id order by created_at desc limit 5) l), '[]'))
        from profiles p where p.id = $1 and p.role = 'student'
          and ($2 or exists(select 1 from class_incharge i where i.teacher_id = $3 and i.cls = p.cls))"#;
    let body: Option<Value> = sqlx::query_scalar(sql).bind(id).bind(user.role == "admin").bind(user.id).fetch_optional(&app.db).await?;
    Ok(Json(body.ok_or(ApiError::missing())?))
}

/// My weekly timetable.
pub async fn timetable(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    let sql = r#"select coalesce(json_agg(t), '[]') from (
        select day, to_char(starts, 'HH24:MI') as start, to_char(ends, 'HH24:MI') as "end", subject, cls, room
        from (select day, starts, ends, subject, cls, room from class_timetable where teacher_id = $1
          -- Periods entered by hand before class timetables, and breaks, where nothing newer covers that time.
          union all select o.day, o.starts, o.ends, o.subject, o.cls, o.room from teacher_timetable o where o.teacher_id = $1
            and not exists(select 1 from class_timetable n where n.teacher_id = $1 and n.day = o.day and n.starts < o.ends and o.starts < n.ends)) w
        order by day, starts) t"#;
    let body: Value = sqlx::query_scalar(sql).bind(user.id).fetch_one(&app.db).await?;
    Ok(Json(body))
}

/// My salary slips, newest first. Nobody else's are reachable.
pub async fn salary(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    let sql = r#"select coalesce(json_agg(s), '[]') from (
        select month, earnings, deductions, paid_on from salary_slips where teacher_id = $1 order by month desc limit 12) s"#;
    let body: Value = sqlx::query_scalar(sql).bind(user.id).fetch_one(&app.db).await?;
    Ok(Json(body))
}

#[derive(Deserialize)]
pub struct StaffContact { phone: String }

/// Where the school sends this teacher's salary.
pub async fn upi(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&["teacher"])?;
    let id: Option<String> = sqlx::query_scalar("select upi_id from staff_pay where teacher_id = $1")
        .bind(user.id).fetch_optional(&app.db).await?;
    Ok(Json(serde_json::json!({ "upi_id": id.unwrap_or_default() })))
}

#[derive(Deserialize)]
pub struct Upi { upi_id: String }

/// The teacher adds or changes their own UPI ID. The salary amount is left to the finance office.
pub async fn set_upi(State(app): State<App>, user: User, Json(u): Json<Upi>) -> Result<StatusCode> {
    user.allow(&["teacher"])?;
    let id = u.upi_id.trim();
    if !crate::finance::valid_upi(id) { return Err(ApiError::bad("Check the UPI ID")); }
    sqlx::query("insert into staff_pay (teacher_id, upi_id) values ($1, $2) on conflict (teacher_id) do update set upi_id = excluded.upi_id")
        .bind(user.id).bind(id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The other details staff change themselves. Name, employee ID and salary belong to the school.
pub async fn update_contact(State(app): State<App>, user: User, Json(c): Json<StaffContact>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    let phone = c.phone.trim();
    if !crate::student::valid_phone(phone) { return Err(ApiError::bad("Enter a valid phone number")); }
    sqlx::query("update profiles set phone = $2 where id = $1").bind(user.id).bind(phone).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}
