//! The school office: people and their logins, classes and bus routes. Admin only.
//! A new account signs in with the admission number (students) or employee ID (teachers).
//! The first password is the date of birth as DDMMYYYY and must be changed at the first sign in.
use axum::{extract::{Path, Query, State}, http::StatusCode, Json};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, App};

/// Supabase signs in with an email, so a login ID becomes `id@LOGIN_DOMAIN`. No mail is sent there.
/// The app adds the same ending (see src/api.js).
const LOGIN_DOMAIN: &str = "login.school.invalid";
const MIN_PASSWORD: usize = 8;

fn login_email(id: &str) -> String { format!("{}@{LOGIN_DOMAIN}", id.to_lowercase()) }
fn first_password(dob: NaiveDate) -> String { dob.format("%d%m%Y").to_string() }

fn admin(user: &User) -> Result<()> { user.allow(&["admin"]) }

/// Role name in the database. Only students and teachers are managed here.
fn role_of(kind: &str) -> Result<&'static str> {
    match kind {
        "student" => Ok("student"),
        "teacher" => Ok("teacher"),
        _ => Err(ApiError::bad("Unknown kind")),
    }
}

// ---------- overview ----------

pub async fn overview(State(app): State<App>, user: User) -> Result<Json<Value>> {
    admin(&user)?;
    let sql = r#"with today as (select (now() at time zone $1)::date as d),
      names as (select name as cls from classes
        union select cls from profiles where role = 'student' and cls <> ''
        union select cls from class_incharge)
      select json_build_object(
        'students', (select count(*) from profiles where role = 'student'),
        'teachers', (select count(*) from profiles where role = 'teacher'),
        'present', (select count(*) from attendance a join profiles p on p.id = a.student_id and p.role = 'student', today where a.on_date = d and a.status <> 'A'),
        'marked', (select count(*) from attendance a join profiles p on p.id = a.student_id and p.role = 'student', today where a.on_date = d),
        'complaints', (select count(*) from tickets t join profiles p on p.id = t.student_id and p.role = 'student' where t.status = 'Sent'),
        'leaves', (select count(*) from leaves l join profiles p on p.id = l.student_id and p.role = 'student' where l.status = 'Waiting'),
        'cameras', (select count(*) from cameras),
        'routes', (select count(*) from bus_routes),
        'classes', coalesce((select json_agg(c order by length(c.cls), c.cls) from (
            select n.cls,
              (select count(*) from profiles p where p.role = 'student' and p.cls = n.cls) as students,
              (select p.id from class_incharge i join profiles p on p.id = i.teacher_id and p.role = 'teacher' where i.cls = n.cls order by p.name limit 1) as teacher_id,
              (select string_agg(p.name, ', ' order by p.name) from class_incharge i join profiles p on p.id = i.teacher_id and p.role = 'teacher' where i.cls = n.cls) as teacher
            from names n) c), '[]'))"#;
    Ok(Json(sqlx::query_scalar(sql).bind(&app.timezone).fetch_one(&app.db).await?))
}

#[derive(Deserialize)]
pub struct Kind { kind: String }

/// Students, teachers or (`kind=left`) removed people.
pub async fn people(State(app): State<App>, user: User, Query(q): Query<Kind>) -> Result<Json<Value>> {
    admin(&user)?;
    let role = if q.kind == "left" { "left" } else { role_of(&q.kind)? };
    let sql = r#"select coalesce(json_agg(x order by length(x.cls), x.cls, length(x.roll), x.roll, x.name), '[]') from (
        select p.id, p.name, p.cls, p.roll, p.adm, p.emp_id, p.parent, p.phone, p.email, p.blood, p.route, p.dob,
          p.must_change, p.login_sent_at, case when p.role = 'left' then p.left_role else p.role::text end as kind,
          (select coalesce(json_agg(i.cls order by i.cls), '[]') from class_incharge i where i.teacher_id = p.id) as incharge
        from profiles p where p.role::text = $1) x"#;
    Ok(Json(sqlx::query_scalar(sql).bind(role).fetch_one(&app.db).await?))
}

// ---------- accounts ----------

#[derive(Deserialize)]
pub struct Person {
    name: String,
    dob: NaiveDate,
    #[serde(default)] adm: String,
    #[serde(default)] emp_id: String,
    #[serde(default)] cls: String,
    #[serde(default)] roll: String,
    #[serde(default)] parent: String,
    #[serde(default)] phone: String,
    #[serde(default)] email: String,
    #[serde(default)] blood: String,
    #[serde(default)] route: String,
}

fn valid_email(e: &str) -> bool {
    let Some((name, host)) = e.split_once('@') else { return false };
    !name.is_empty() && host.contains('.') && !host.starts_with('.') && !host.ends_with('.')
        && e.len() <= 120 && !host.contains('@') && !e.chars().any(|c| c.is_whitespace() || "<>,;\"".contains(c))
}

fn valid_id(id: &str) -> bool {
    (1..=30).contains(&id.len()) && id.chars().all(|c| c.is_ascii_alphanumeric() || "-_.".contains(c))
        && !id.starts_with('.') && !id.ends_with('.') && !id.contains("..")
}

impl Person {
    fn check(&mut self) -> Result<()> {
        for field in [&mut self.name, &mut self.adm, &mut self.emp_id, &mut self.cls, &mut self.roll,
            &mut self.parent, &mut self.phone, &mut self.email, &mut self.blood, &mut self.route] {
            *field = field.trim().to_owned();
            if field.chars().count() > 120 { return Err(ApiError::bad("That text is too long")); }
        }
        if self.name.is_empty() { return Err(ApiError::bad("Write the name")); }
        if self.cls.chars().count() > 30 { return Err(ApiError::bad("The class name is too long")); }
        let year = chrono::Datelike::year(&self.dob);
        if year < 1930 || self.dob > chrono::Utc::now().date_naive() { return Err(ApiError::bad("Check the date of birth")); }
        if !self.email.is_empty() && !valid_email(&self.email) { return Err(ApiError::bad("Check the email address")); }
        if !self.phone.is_empty() && !crate::student::valid_phone(&self.phone) { return Err(ApiError::bad("Enter a valid phone number")); }
        Ok(())
    }
}

/// The next free number, after the highest one in use.
async fn next_id(app: &App, role: &str) -> Result<String> {
    let (column, prefix, first) = if role == "student" { ("adm", "ADM", 1001) } else { ("emp_id", "TCH", 101) };
    let last: Option<i64> = sqlx::query_scalar(&format!(
        "select max(substring({column} from '[0-9]{{1,12}}$')::bigint) from profiles where role::text = $1 or left_role = $1"))
        .bind(role).fetch_one(&app.db).await?;
    Ok(format!("{prefix}-{}", last.map_or(first, |n| n + 1)))
}

impl App {
    fn accounts(&self, method: reqwest::Method, tail: &str) -> reqwest::RequestBuilder {
        let request = self.http.request(method, format!("{}/auth/v1/admin/users{tail}", self.supabase_url))
            .header("apikey", &self.secret_key);
        if self.secret_key.starts_with("sb_") { request } else { request.bearer_auth(&self.secret_key) }
    }

    async fn create_account(&self, email: &str, password: &str) -> Result<Uuid> {
        #[derive(Deserialize)]
        struct Made { id: Uuid }
        let sent = self.accounts(reqwest::Method::POST, "")
            .json(&json!({ "email": email, "password": password, "email_confirm": true })).send().await?;
        let status = sent.status();
        if status == reqwest::StatusCode::UNPROCESSABLE_ENTITY || status == reqwest::StatusCode::CONFLICT {
            let why = sent.text().await.unwrap_or_default();
            tracing::warn!("account not created: {why}");
            return Err(if why.contains("already") || why.contains("email_exists") {
                ApiError(StatusCode::CONFLICT, "This login ID is already used")
            } else {
                ApiError::bad("The login service refused this account. See the server log.")
            });
        }
        Ok(sent.error_for_status()?.json::<Made>().await?.id)
    }

    pub async fn change_account(&self, id: Uuid, change: Value) -> Result<()> {
        self.accounts(reqwest::Method::PUT, &format!("/{id}")).json(&change).send().await?.error_for_status()?;
        Ok(())
    }

    /// Sends one mail through the mail service. The error is a sentence for the admin.
    async fn mail(&self, to: &str, subject: &str, html: &str) -> std::result::Result<(), &'static str> {
        let (Some(key), Some(from)) = (&self.mail_key, &self.mail_from) else { return Err("Email is not set up on the server") };
        let sent = self.http.post(&self.mail_url).bearer_auth(key)
            .json(&json!({ "from": from, "to": [to], "subject": subject, "html": html })).send().await;
        match sent {
            Ok(r) if r.status().is_success() => Ok(()),
            Ok(r) => {
                tracing::error!("mail refused: {} {}", r.status(), r.text().await.unwrap_or_default());
                Err("The mail service refused it")
            }
            Err(e) => { tracing::error!("mail failed: {e}"); Err("Could not reach the mail service") }
        }
    }
}

fn escape(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// Mails the login to the person, and for a student also to the class teacher.
async fn send_login(app: &App, id: Uuid, name: &str, login: &str, password: &str) -> Result<Value> {
    let own: String = sqlx::query_scalar("select email from profiles where id = $1").bind(id).fetch_one(&app.db).await?;
    // A teacher made before the admin panel has no contact email, but signs in with a real one.
    let teachers: Vec<String> = sqlx::query_scalar("select coalesce(nullif(t.email, ''), u.email, '') from profiles s
            join class_incharge i on i.cls = s.cls join profiles t on t.id = i.teacher_id and t.role = 'teacher'
            left join auth.users u on u.id = t.id where s.id = $1 and s.role = 'student'")
        .bind(id).fetch_all(&app.db).await?;
    let (name, login_html) = (escape(name), escape(login));
    let mut to: Vec<String> = std::iter::once(own).chain(teachers)
        .filter(|e| valid_email(e) && !e.ends_with(LOGIN_DOMAIN)).collect();
    to.sort();
    to.dedup();
    let body = format!("<p>School app login for <b>{name}</b></p><p>Login ID: <b>{login_html}</b><br>Password: <b>{password}</b> (date of birth, DDMMYYYY)</p><p>You will be asked to choose a new password the first time you sign in.</p>");
    let (mut sent, mut problem) = (Vec::new(), None);
    if to.is_empty() { problem = Some("No email address to send to"); }
    for address in to {
        match app.mail(&address, "Your school app login", &body).await {
            Ok(()) => sent.push(address),
            Err(e) => problem = Some(e),
        }
    }
    if !sent.is_empty() {
        sqlx::query("update profiles set login_sent_at = now() where id = $1").bind(id).execute(&app.db).await?;
    }
    Ok(json!({ "id": id, "login": login, "password": password, "sent": sent, "problem": problem }))
}

async fn add_class_name(app: &App, cls: &str) -> Result<()> {
    if !cls.is_empty() {
        sqlx::query("insert into classes (name) values ($1) on conflict do nothing").bind(cls).execute(&app.db).await?;
    }
    Ok(())
}

async fn add_person(app: &App, role: &'static str, mut p: Person) -> Result<(StatusCode, Json<Value>)> {
    p.check()?;
    if role == "student" && p.cls.is_empty() { return Err(ApiError::bad("Choose a class")); }
    let typed = if role == "student" { &p.adm } else { &p.emp_id }.clone();
    let login = if typed.is_empty() { next_id(app, role).await? } else { typed };
    if !valid_id(&login) { return Err(ApiError::bad("Use letters, numbers and - only in the ID")); }
    let used: bool = sqlx::query_scalar("select exists(select 1 from profiles where lower(adm) = lower($1) or lower(emp_id) = lower($1))")
        .bind(&login).fetch_one(&app.db).await?;
    if used { return Err(ApiError(StatusCode::CONFLICT, "This login ID is already used")); }

    let password = first_password(p.dob);
    let id = app.create_account(&login_email(&login), &password).await?;
    let (adm, emp) = if role == "student" { (login.as_str(), "") } else { ("", login.as_str()) };
    let cls = if role == "student" { p.cls.as_str() } else { "" };
    let saved = sqlx::query("insert into profiles (id, role, name, cls, roll, adm, emp_id, parent, phone, email, blood, route, dob, must_change, joined_on)
            values ($1, $2::user_role, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true, current_date)")
        .bind(id).bind(role).bind(&p.name).bind(cls).bind(&p.roll).bind(adm).bind(emp).bind(&p.parent)
        .bind(&p.phone).bind(&p.email).bind(&p.blood).bind(&p.route).bind(p.dob)
        .execute(&app.db).await;
    if let Err(e) = saved {
        // No half-made person: take the login back.
        let _ = app.accounts(reqwest::Method::DELETE, &format!("/{id}")).send().await;
        return Err(e.into());
    }
    add_class_name(app, &p.cls).await?;
    // A class chosen for a new teacher makes them its class teacher.
    if role == "teacher" && !p.cls.is_empty() {
        sqlx::query("insert into class_incharge (teacher_id, cls) values ($1, $2) on conflict do nothing")
            .bind(id).bind(&p.cls).execute(&app.db).await?;
    }
    Ok((StatusCode::CREATED, Json(send_login(app, id, &p.name, &login, &password).await?)))
}

pub async fn add_student(State(app): State<App>, user: User, Json(p): Json<Person>) -> Result<(StatusCode, Json<Value>)> {
    admin(&user)?;
    add_person(&app, "student", p).await
}

pub async fn add_teacher(State(app): State<App>, user: User, Json(p): Json<Person>) -> Result<(StatusCode, Json<Value>)> {
    admin(&user)?;
    add_person(&app, "teacher", p).await
}

/// Changes details. The login ID never changes, and the password only with `send_login`.
pub async fn update_person(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(mut p): Json<Person>) -> Result<StatusCode> {
    admin(&user)?;
    p.check()?;
    let done = sqlx::query("update profiles set name = $2, cls = case when role = 'student' and $3 <> '' then $3 else cls end,
            roll = $4, parent = $5, phone = $6, email = $7, blood = $8, route = $9, dob = $10
            where id = $1 and role in ('student', 'teacher')")
        .bind(id).bind(&p.name).bind(&p.cls).bind(&p.roll).bind(&p.parent).bind(&p.phone).bind(&p.email)
        .bind(&p.blood).bind(&p.route).bind(p.dob).execute(&app.db).await?;
    if done.rows_affected() == 0 { return Err(ApiError::missing()); }
    add_class_name(&app, &p.cls).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Puts the login back to ID and date of birth and mails it again.
pub async fn resend(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<Json<Value>> {
    admin(&user)?;
    let (role, name, adm, emp, dob): (String, String, String, String, Option<NaiveDate>) = sqlx::query_as(
        "select role::text, name, adm, emp_id, dob from profiles where id = $1 and role in ('student', 'teacher')")
        .bind(id).fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    let dob = dob.ok_or(ApiError::bad("Add the date of birth first"))?;
    let login = if role == "student" { adm } else { emp };
    let login = if login.is_empty() { next_id(&app, &role).await? } else { login };
    if !valid_id(&login) { return Err(ApiError::bad("This ID has spaces or signs, so it cannot be a login")); }
    let password = first_password(dob);
    app.change_account(id, json!({ "email": login_email(&login), "password": password, "email_confirm": true })).await?;
    let column = if role == "student" { "adm" } else { "emp_id" };
    sqlx::query(&format!("update profiles set must_change = true, {column} = $2 where id = $1"))
        .bind(id).bind(&login).execute(&app.db).await?;
    Ok(Json(send_login(&app, id, &name, &login, &password).await?))
}

/// Removes from the school: no sign in, no lists. Records are kept and it can be undone.
pub async fn remove(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let exists: bool = sqlx::query_scalar("select exists(select 1 from profiles where id = $1 and role in ('student', 'teacher'))")
        .bind(id).fetch_one(&app.db).await?;
    if !exists { return Err(ApiError::missing()); }
    app.change_account(id, json!({ "ban_duration": "876000h" })).await?;
    let mut tx = app.db.begin().await?;
    sqlx::query("update profiles set left_role = role::text, role = 'left' where id = $1").bind(id).execute(&mut *tx).await?;
    sqlx::query("delete from class_incharge where teacher_id = $1").bind(id).execute(&mut *tx).await?;
    sqlx::query("delete from class_teaching where teacher_id = $1").bind(id).execute(&mut *tx).await?;
    sqlx::query("update class_timetable set teacher_id = null where teacher_id = $1").bind(id).execute(&mut *tx).await?;
    sqlx::query("update class_subjects set teacher = '' where teacher = (select name from profiles where id = $1)
            and not exists(select 1 from class_teaching t where t.cls = class_subjects.cls and t.subject = class_subjects.subject)")
        .bind(id).execute(&mut *tx).await?;
    sqlx::query("delete from push_tokens where user_id = $1").bind(id).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn restore(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let exists: bool = sqlx::query_scalar("select exists(select 1 from profiles where id = $1 and role = 'left')")
        .bind(id).fetch_one(&app.db).await?;
    if !exists { return Err(ApiError::missing()); }
    app.change_account(id, json!({ "ban_duration": "none" })).await?;
    sqlx::query("update profiles set role = left_role::user_role, left_role = '' where id = $1").bind(id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Deletes a removed person and their records for good. Money already recorded stays in the accounts.
pub async fn erase(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let exists: bool = sqlx::query_scalar("select exists(select 1 from profiles where id = $1 and role = 'left')")
        .bind(id).fetch_one(&app.db).await?;
    if !exists { return Err(ApiError::bad("Remove this person first")); }
    // The profile and its records go with the account.
    app.accounts(reqwest::Method::DELETE, &format!("/{id}")).send().await?.error_for_status()?;
    sqlx::query("delete from profiles where id = $1").bind(id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct NewPassword { password: String }

/// Anyone still on their first password chooses their own.
pub async fn set_password(State(app): State<App>, user: User, Json(n): Json<NewPassword>) -> Result<StatusCode> {
    let len = n.password.chars().count();
    if !(MIN_PASSWORD..=72).contains(&len) { return Err(ApiError::bad("Use at least 8 characters")); }
    let dob: Option<NaiveDate> = sqlx::query_scalar("select dob from profiles where id = $1").bind(user.id).fetch_one(&app.db).await?;
    if dob.is_some_and(|d| first_password(d) == n.password) { return Err(ApiError::bad("Do not use your date of birth")); }
    app.change_account(user.id, json!({ "password": n.password })).await?;
    sqlx::query("update profiles set must_change = false where id = $1").bind(user.id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

// ---------- classes ----------

#[derive(Deserialize)]
pub struct ClassName { name: String }

pub async fn add_class(State(app): State<App>, user: User, Json(c): Json<ClassName>) -> Result<StatusCode> {
    admin(&user)?;
    let name = c.name.trim();
    if name.is_empty() || name.chars().count() > 30 { return Err(ApiError::bad("Write a short class name")); }
    add_class_name(&app, name).await?;
    Ok(StatusCode::CREATED)
}

/// Only an empty class can be removed.
pub async fn remove_class(State(app): State<App>, user: User, Query(c): Query<ClassName>) -> Result<StatusCode> {
    admin(&user)?;
    let used: bool = sqlx::query_scalar("select exists(select 1 from profiles where role = 'student' and cls = $1)")
        .bind(&c.name).fetch_one(&app.db).await?;
    if used { return Err(ApiError::bad("Move its students to another class first")); }
    for sql in ["delete from class_incharge where cls = $1", "delete from class_teaching where cls = $1",
        "delete from camera_schedule where cls = $1",
        "delete from class_timetable where cls = $1", "delete from class_subjects where cls = $1", "delete from classes where name = $1"] {
        sqlx::query(sql).bind(&c.name).execute(&app.db).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct InCharge { cls: String, teacher_id: Option<Uuid> }

pub async fn set_class_teacher(State(app): State<App>, user: User, Json(c): Json<InCharge>) -> Result<StatusCode> {
    admin(&user)?;
    if c.cls.is_empty() { return Err(ApiError::bad("Choose a class")); }
    let mut tx = app.db.begin().await?;
    sqlx::query("delete from class_incharge where cls = $1").bind(&c.cls).execute(&mut *tx).await?;
    if let Some(teacher) = c.teacher_id {
        let done = sqlx::query("insert into class_incharge (teacher_id, cls) select id, $2 from profiles where id = $1 and role = 'teacher'")
            .bind(teacher).bind(&c.cls).execute(&mut *tx).await?;
        if done.rows_affected() == 0 { return Err(ApiError::missing()); }
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

// ---------- bus ----------

pub async fn routes(State(app): State<App>, user: User) -> Result<Json<Value>> {
    admin(&user)?;
    let sql = r#"select coalesce(json_agg(r order by r.name), '[]') from (
        select b.*, (select count(*) from profiles p where p.role = 'student' and p.route = b.name) as riders,
          (select count(*) from bus_skips s join profiles p on p.id = s.student_id and p.role = 'student'
             where p.route = b.name and s.on_date = (now() at time zone $1)::date) as away
        from bus_routes b) r"#;
    Ok(Json(sqlx::query_scalar(sql).bind(&app.timezone).fetch_one(&app.db).await?))
}

#[derive(Deserialize)]
pub struct Route {
    id: Option<Uuid>,
    name: String,
    #[serde(default)] bus_no: String,
    #[serde(default)] driver: String,
    #[serde(default)] driver_phone: String,
    #[serde(default)] pickup: String,
    #[serde(default)] stops: String,
}

pub async fn save_route(State(app): State<App>, user: User, Json(r): Json<Route>) -> Result<StatusCode> {
    admin(&user)?;
    let name = r.name.trim();
    if name.is_empty() || name.chars().count() > 40 { return Err(ApiError::bad("Write a short route name")); }
    if [&r.bus_no, &r.driver, &r.driver_phone, &r.pickup].iter().any(|s| s.chars().count() > 60) || r.stops.chars().count() > 300 {
        return Err(ApiError::bad("That text is too long"));
    }
    let taken: bool = sqlx::query_scalar("select exists(select 1 from bus_routes where lower(name) = lower($1) and id is distinct from $2)")
        .bind(name).bind(r.id).fetch_one(&app.db).await?;
    if taken { return Err(ApiError(StatusCode::CONFLICT, "A route with this name exists")); }
    let mut tx = app.db.begin().await?;
    let old: Option<String> = sqlx::query_scalar("select name from bus_routes where id = $1").bind(r.id).fetch_optional(&mut *tx).await?;
    if r.id.is_some() && old.is_none() { return Err(ApiError::missing()); }
    sqlx::query("insert into bus_routes (id, name, bus_no, driver, driver_phone, pickup, stops)
            values (coalesce($1, gen_random_uuid()), $2, $3, $4, $5, $6, $7)
            on conflict (id) do update set name = excluded.name, bus_no = excluded.bus_no, driver = excluded.driver,
              driver_phone = excluded.driver_phone, pickup = excluded.pickup, stops = excluded.stops")
        .bind(r.id).bind(name).bind(r.bus_no.trim()).bind(r.driver.trim()).bind(r.driver_phone.trim())
        .bind(r.pickup.trim()).bind(r.stops.trim()).execute(&mut *tx).await?;
    // Riders follow a renamed route.
    if let Some(old) = old {
        sqlx::query("update profiles set route = $2 where route = $1").bind(old).bind(name).execute(&mut *tx).await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn remove_route(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let done = sqlx::query("with gone as (delete from bus_routes where id = $1 returning name),
            cleared as (update profiles set route = '' where route in (select name from gone))
            select 1 from gone").bind(id).fetch_optional(&app.db).await?;
    if done.is_none() { return Err(ApiError::missing()); }
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn logins() {
        assert_eq!(first_password(NaiveDate::from_ymd_opt(2012, 3, 5).unwrap()), "05032012");
        assert_eq!(login_email("ADM-1001"), "adm-1001@login.school.invalid");
        assert!(valid_id("ADM-1001") && !valid_id("ADM 1") && !valid_id("a/b") && !valid_id("a@b"));
        assert!(valid_email("a@b.co") && !valid_email("a@b") && !valid_email("a b@c.co") && !valid_email("a@b@c.co"));
    }
}
