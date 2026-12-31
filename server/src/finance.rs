//! School money. Admin and finance logins only. Every rupee in or out is one row in `payments`.
use axum::{extract::{Path, Query, State}, http::StatusCode, Json};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, push::Message, App};

const METHODS: [&str; 4] = ["Cash", "UPI", "Bank", "Cheque"];
const MAX: i32 = 100_000_000;

fn admin(user: &User) -> Result<()> { user.allow(&["admin", "finance"]) }

fn money(n: i32) -> Result<i32> {
    if (1..=MAX).contains(&n) { Ok(n) } else { Err(ApiError::bad("Enter a valid amount")) }
}

fn text(s: &str, max: usize, msg: &'static str) -> Result<String> {
    let s = s.trim();
    if s.is_empty() || s.chars().count() > max { Err(ApiError::bad(msg)) } else { Ok(s.to_owned()) }
}

fn first_day(month: &str) -> Result<NaiveDate> {
    NaiveDate::parse_from_str(&format!("{month}-01"), "%Y-%m-%d").map_err(|_| ApiError::bad("Unknown month"))
}

pub fn valid_upi(v: &str) -> bool {
    v.is_empty() || (v.len() <= 80 && v.matches('@').count() == 1 && !v.starts_with('@') && !v.ends_with('@')
        && v.chars().all(|c| c.is_ascii_alphanumeric() || "@.-_".contains(c)))
}

#[derive(Deserialize)]
pub struct Month { month: String }

/// Everything the finance screen shows, for one month.
pub async fn overview(State(app): State<App>, user: User, Query(q): Query<Month>) -> Result<Json<Value>> {
    admin(&user)?;
    let month = first_day(&q.month)?;
    let sql = r#"with m as (select $1::date as a, ($1::date + interval '1 month')::date as b),
    live as (select * from payments where voided_at is null),
    now_rows as (select l.* from live l, m where l.paid_on >= m.a and l.paid_on < m.b),
    staff as (select p.id, p.name, coalesce(sp.salary, 0) as salary, coalesce(sp.upi_id, '') as upi_id,
        case when s.teacher_id is null then coalesce(sp.salary, 0) else
          (coalesce((select sum((e->>1)::numeric) from jsonb_array_elements(s.earnings) e), 0)
           - coalesce((select sum((d->>1)::numeric) from jsonb_array_elements(s.deductions) d), 0))::int end as net,
        s.paid_on, x.id as payment_id
      from profiles p cross join m
      left join staff_pay sp on sp.teacher_id = p.id
      left join salary_slips s on s.teacher_id = p.id and s.month = m.a
      left join live x on x.teacher_id = p.id and x.month = m.a
      where p.role = 'teacher')
    select json_build_object(
      'income', (select coalesce(sum(amount), 0) from now_rows where kind = 'fee'),
      'salaries', (select coalesce(sum(amount), 0) from now_rows where kind = 'salary'),
      'expenses', (select coalesce(sum(amount), 0) from now_rows where kind = 'expense'),
      'trend', (select json_agg(t order by t.month) from (
          select to_char(g, 'YYYY-MM') as month,
            coalesce(sum(l.amount) filter (where l.kind = 'fee'), 0) as "in",
            coalesce(sum(l.amount) filter (where l.kind <> 'fee'), 0) as "out"
          from m cross join lateral generate_series(m.a - interval '5 months', m.a, interval '1 month') g
          left join live l on l.paid_on >= g::date and l.paid_on < (g + interval '1 month')::date
          group by g) t),
      'dues', coalesce((select json_agg(d order by d.due_on, d.student) from (
          select f.id, p.name as student, p.cls, f.title, f.amount, f.due_on, f.status
          from fees f join profiles p on p.id = f.student_id where f.status <> 'Paid') d), '[]'),
      'staff', coalesce((select json_agg(staff order by staff.name) from staff), '[]'),
      'categories', coalesce((select json_agg(c order by c.spent desc, c.name) from (
          select c.id, c.name, c.icon, c.color, coalesce((select sum(amount) from now_rows n where n.category_id = c.id), 0) as spent
          from expense_categories c where not c.archived
            or exists(select 1 from now_rows n where n.category_id = c.id)) c), '[]'),
      'recent', coalesce((select json_agg(r) from (
          select l.id, l.kind, l.amount, l.party, l.title, l.method, l.reference, l.paid_on, c.name as category, c.icon, c.color
          from now_rows l left join expense_categories c on c.id = l.category_id
          order by l.paid_on desc, l.created_at desc limit 100) r), '[]'),
      'classes', coalesce((select json_agg(x.cls order by x.cls) from (select distinct cls from profiles where role = 'student' and cls <> '') x), '[]'),
      'students', coalesce((select json_agg(s order by s.cls, s.name) from (select id, name, cls from profiles where role = 'student') s), '[]'),
      'school', (select json_build_object('name', name, 'upi_id', upi_id) from school_settings)
    )"#;
    Ok(Json(sqlx::query_scalar(sql).bind(month).fetch_one(&app.db).await?))
}

#[derive(Deserialize)]
pub struct NewFee { title: String, amount: i32, due_on: NaiveDate, cls: Option<String>, student_id: Option<Uuid> }

/// Raises a fee for one student or a whole class, and tells them.
pub async fn add_fee(State(app): State<App>, user: User, Json(f): Json<NewFee>) -> Result<StatusCode> {
    admin(&user)?;
    let title = text(&f.title, 60, "Write a short title")?;
    let amount = money(f.amount)?;
    if f.cls.is_some() == f.student_id.is_some() { return Err(ApiError::bad("Choose a class or a student")); }
    // The same fee is not raised twice for a student, so a repeated tap is harmless.
    let sent: Vec<(Uuid, Uuid)> = sqlx::query_as("with new as (
            insert into fees (student_id, title, amount, due_on)
            select p.id, $1, $2, $3 from profiles p where p.role = 'student' and (p.cls = $4 or p.id = $5)
              and not exists(select 1 from fees x where x.student_id = p.id and x.title = $1 and x.due_on = $3)
            returning id, student_id)
        insert into notices (student_id, type, title, href)
        select student_id, 'fee', $1 || ' fee added', '/fees?focus=' || id from new
        returning student_id, id")
        .bind(&title).bind(amount).bind(f.due_on).bind(f.cls).bind(f.student_id).fetch_all(&app.db).await?;
    if sent.is_empty() { return Err(ApiError::bad("This fee is already added")); }
    app.push(sent.into_iter().map(|(student, _)| Message { student, title: format!("{title} fee added"), href: "/fees".into() }).collect());
    Ok(StatusCode::CREATED)
}

#[derive(Deserialize)]
pub struct Pay { method: String, #[serde(default)] reference: String, month: Option<String> }

impl Pay {
    fn check(&self) -> Result<String> {
        if !METHODS.contains(&self.method.as_str()) { return Err(ApiError::bad("Choose how it was paid")); }
        let r = self.reference.trim();
        if r.chars().count() > 60 { return Err(ApiError::bad("Reference is too long")); }
        Ok(r.to_owned())
    }
}

const PAID: ApiError = ApiError(StatusCode::CONFLICT, "Already paid");

pub async fn collect_fee(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(p): Json<Pay>) -> Result<StatusCode> {
    admin(&user)?;
    let reference = p.check()?;
    let mut tx = app.db.begin().await?;
    let fee: Option<(Uuid, String, i32, String, String)> = sqlx::query_as(
        "select f.student_id, f.title, f.amount, f.status, s.name from fees f join profiles s on s.id = f.student_id where f.id = $1 for update of f")
        .bind(id).fetch_optional(&mut *tx).await?;
    let (student, title, amount, status, name) = fee.ok_or(ApiError::missing())?;
    if status == "Paid" { return Err(PAID); }
    sqlx::query("insert into payments (kind, amount, party, title, method, reference, fee_id, created_by, paid_on)
            values ('fee', $1, $2, $3, $4, $5, $6, $7, (now() at time zone $8)::date)")
        .bind(amount).bind(name).bind(&title).bind(&p.method).bind(reference).bind(id).bind(user.id).bind(&app.timezone)
        .execute(&mut *tx).await?;
    sqlx::query("update fees set status = 'Paid' where id = $1").bind(id).execute(&mut *tx).await?;
    sqlx::query("insert into notices (student_id, type, title, href) values ($1, 'fee', $2, $3)")
        .bind(student).bind(format!("{title} fee received")).bind(format!("/fees?focus={id}")).execute(&mut *tx).await?;
    tx.commit().await?;
    app.push(vec![Message { student, title: format!("{title} fee received"), href: format!("/fees?focus={id}") }]);
    Ok(StatusCode::CREATED)
}

pub async fn remind(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let sent: Option<(Uuid, String)> = sqlx::query_as("insert into notices (student_id, type, title, href)
            select student_id, 'fee', title || ' fee is due', '/fees?focus=' || id from fees f where id = $1 and status = 'Due'
              and not exists(select 1 from notices n where n.student_id = f.student_id and n.title = f.title || ' fee is due' and n.created_at > now() - interval '12 hours')
            returning student_id, title")
        .bind(id).fetch_optional(&app.db).await?;
    let (student, title) = sent.ok_or(ApiError(StatusCode::CONFLICT, "Already reminded today"))?;
    app.push(vec![Message { student, title, href: format!("/fees?focus={id}") }]);
    Ok(StatusCode::NO_CONTENT)
}

/// Short-lived link to the receipt a student attached.
pub async fn receipt(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<Json<Value>> {
    admin(&user)?;
    let path: Option<String> = sqlx::query_scalar("select receipt_path from fees where id = $1")
        .bind(id).fetch_optional(&app.db).await?.flatten();
    Ok(Json(json!({ "url": app.link(&path.ok_or(ApiError::missing())?, 300).await? })))
}

/// The receipt is not accepted: the fee is due again and the student is told.
pub async fn reject_receipt(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let sent: Option<(Uuid, String)> = sqlx::query_as("with u as (update fees set status = 'Due' where id = $1 and status = 'Checking' returning id, student_id, title)
            insert into notices (student_id, type, title, href) select student_id, 'fee', title || ' receipt not accepted', '/fees?focus=' || id from u
            returning student_id, title")
        .bind(id).fetch_optional(&app.db).await?;
    let (student, title) = sent.ok_or(ApiError::missing())?;
    app.push(vec![Message { student, title, href: format!("/fees?focus={id}") }]);
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct StaffPay { salary: i32, #[serde(default)] upi_id: String }

pub async fn set_staff(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(s): Json<StaffPay>) -> Result<StatusCode> {
    admin(&user)?;
    let salary = money(s.salary)?;
    let upi = s.upi_id.trim();
    if !valid_upi(upi) { return Err(ApiError::bad("Check the UPI ID")); }
    let done = sqlx::query("insert into staff_pay (teacher_id, salary, upi_id) select id, $2, $3 from profiles where id = $1 and role = 'teacher'
            on conflict (teacher_id) do update set salary = excluded.salary, upi_id = excluded.upi_id")
        .bind(id).bind(salary).bind(upi).execute(&app.db).await?;
    if done.rows_affected() == 0 { return Err(ApiError::missing()); }
    Ok(StatusCode::NO_CONTENT)
}

pub async fn pay_staff(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(p): Json<Pay>) -> Result<StatusCode> {
    admin(&user)?;
    let reference = p.check()?;
    let month = first_day(p.month.as_deref().unwrap_or_default())?;
    let mut tx = app.db.begin().await?;
    // Locking the person makes two taps wait for each other.
    let name: Option<String> = sqlx::query_scalar("select name from profiles where id = $1 and role = 'teacher' for update")
        .bind(id).fetch_optional(&mut *tx).await?;
    let name = name.ok_or(ApiError::missing())?;
    // A month without a slip gets one from the monthly salary.
    sqlx::query("insert into salary_slips (teacher_id, month, earnings)
            select teacher_id, $2, jsonb_build_array(jsonb_build_array('Salary', salary)) from staff_pay where teacher_id = $1 and salary > 0
            on conflict do nothing")
        .bind(id).bind(month).execute(&mut *tx).await?;
    let slip: Option<(i32, bool)> = sqlx::query_as("select
            (coalesce((select sum((e->>1)::numeric) from jsonb_array_elements(earnings) e), 0)
             - coalesce((select sum((d->>1)::numeric) from jsonb_array_elements(deductions) d), 0))::int,
            paid_on is not null from salary_slips where teacher_id = $1 and month = $2")
        .bind(id).bind(month).fetch_optional(&mut *tx).await?;
    let (net, paid) = slip.ok_or(ApiError::bad("Set the monthly salary first"))?;
    if paid { return Err(PAID); }
    let net = money(net)?;
    sqlx::query("insert into payments (kind, amount, party, title, method, reference, teacher_id, month, created_by, paid_on)
            values ('salary', $1, $2, 'Salary', $3, $4, $5, $6, $7, (now() at time zone $8)::date)")
        .bind(net).bind(name).bind(&p.method).bind(reference).bind(id).bind(month).bind(user.id).bind(&app.timezone)
        .execute(&mut *tx).await?;
    sqlx::query("update salary_slips set paid_on = (now() at time zone $3)::date where teacher_id = $1 and month = $2")
        .bind(id).bind(month).bind(&app.timezone).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(StatusCode::CREATED)
}

#[derive(Deserialize)]
pub struct Category { name: String, icon: String, color: String }

pub async fn add_category(State(app): State<App>, user: User, Json(c): Json<Category>) -> Result<StatusCode> {
    admin(&user)?;
    let name = text(&c.name, 30, "Write a short name")?;
    let color_ok = c.color.len() == 7 && c.color.starts_with('#') && c.color[1..].chars().all(|x| x.is_ascii_hexdigit());
    let icon_ok = !c.icon.is_empty() && c.icon.len() <= 30 && c.icon.chars().all(|x| x.is_ascii_lowercase() || x == '-');
    if !color_ok || !icon_ok { return Err(ApiError::bad("Choose an icon and a colour")); }
    let done = sqlx::query("insert into expense_categories (name, icon, color) values ($1, $2, $3) on conflict do nothing")
        .bind(name).bind(c.icon).bind(c.color).execute(&app.db).await?;
    if done.rows_affected() == 0 { return Err(ApiError(StatusCode::CONFLICT, "This category exists")); }
    Ok(StatusCode::CREATED)
}

/// Hidden, not deleted: old expenses keep their category.
pub async fn remove_category(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    sqlx::query("update expense_categories set archived = true where id = $1").bind(id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Expense { category_id: Uuid, amount: i32, method: String, #[serde(default)] note: String, request_id: Uuid }

pub async fn add_expense(State(app): State<App>, user: User, Json(e): Json<Expense>) -> Result<StatusCode> {
    admin(&user)?;
    let amount = money(e.amount)?;
    if !METHODS.contains(&e.method.as_str()) { return Err(ApiError::bad("Choose how it was paid")); }
    let note = e.note.trim();
    if note.chars().count() > 80 { return Err(ApiError::bad("Note is too long")); }
    let known: bool = sqlx::query_scalar("select exists(select 1 from expense_categories where id = $1 and not archived)")
        .bind(e.category_id).fetch_one(&app.db).await?;
    if !known { return Err(ApiError::bad("Choose a category")); }
    sqlx::query("insert into payments (kind, amount, title, method, category_id, request_id, created_by, paid_on)
            values ('expense', $1, $2, $3, $4, $5, $6, (now() at time zone $7)::date) on conflict (request_id) do nothing")
        .bind(amount).bind(note).bind(e.method).bind(e.category_id).bind(e.request_id).bind(user.id).bind(&app.timezone)
        .execute(&app.db).await?;
    Ok(StatusCode::CREATED)
}

/// Takes back a wrong entry. The fee or salary becomes due again.
pub async fn undo(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let mut tx = app.db.begin().await?;
    let row: Option<(Option<Uuid>, Option<Uuid>, Option<NaiveDate>)> = sqlx::query_as(
        "update payments set voided_at = now() where id = $1 and voided_at is null returning fee_id, teacher_id, month")
        .bind(id).fetch_optional(&mut *tx).await?;
    let (fee, teacher, month) = row.ok_or(ApiError::missing())?;
    sqlx::query("update fees set status = 'Due' where id = $1").bind(fee).execute(&mut *tx).await?;
    sqlx::query("update salary_slips set paid_on = null where teacher_id = $1 and month = $2").bind(teacher).bind(month).execute(&mut *tx).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct School { name: String, #[serde(default)] upi_id: String }

pub async fn set_school(State(app): State<App>, user: User, Json(s): Json<School>) -> Result<Json<Value>> {
    admin(&user)?;
    let name = text(&s.name, 60, "Write the school name")?;
    let upi = s.upi_id.trim();
    if !valid_upi(upi) { return Err(ApiError::bad("Check the UPI ID")); }
    sqlx::query("update school_settings set name = $1, upi_id = $2").bind(name).bind(upi).execute(&app.db).await?;
    Ok(Json(json!({})))
}
