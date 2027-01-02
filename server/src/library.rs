//! School library. The librarian (and an admin) controls everything; a student sees the catalogue and their own books.
//! Rules are enforced here, never only in the app. Changes that depend on a count lock the rows first,
//! always in the order member, then book, so two desks cannot lend the same copy or break a limit.
use axum::{extract::{Path, Query, State}, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::Value;
use sqlx::PgConnection;
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, push::Message, App};

const DESK: [&str; 2] = ["admin", "librarian"];
const PAGE: i64 = 30;

fn desk(user: &User) -> Result<()> { user.allow(&DESK) }

fn text(s: &str, max: usize, what: &'static str) -> Result<String> {
    let s = s.trim();
    if s.chars().count() > max { Err(ApiError::bad(what)) } else { Ok(s.to_owned()) }
}
fn required(s: &str, max: usize, what: &'static str) -> Result<String> {
    let s = text(s, max, what)?;
    if s.is_empty() { Err(ApiError::bad(what)) } else { Ok(s) }
}
fn range(n: i32, min: i32, max: i32) -> Result<i32> {
    if (min..=max).contains(&n) { Ok(n) } else { Err(ApiError::bad("That number is not allowed")) }
}
fn conflict(msg: &'static str) -> ApiError { ApiError(StatusCode::CONFLICT, msg) }

#[derive(sqlx::FromRow)]
struct Rules { loan_days: i32, max_student: i32, max_staff: i32, fine_per_day: i32, grace_days: i32, max_fine: i32, fine_limit: i32, max_renewals: i32, lost_extra: i32 }

async fn rules(db: &mut PgConnection) -> Result<Rules> {
    Ok(sqlx::query_as("select * from lib_settings").fetch_one(db).await?)
}

/// The fine for a book `days` past its due date. Inside the grace days it is free.
fn late_fine(days: i64, r: &Rules) -> i32 {
    if days <= r.grace_days as i64 { return 0; }
    days.saturating_mul(r.fine_per_day as i64).min(r.max_fine as i64) as i32
}

async fn log(db: &mut PgConnection, user: Uuid, what: String) -> Result<()> {
    sqlx::query("insert into lib_log (who, what) select name, $2 from profiles where id = $1").bind(user).bind(what).execute(db).await?;
    Ok(())
}

async fn notify(db: &mut PgConnection, member: Uuid, title: String) -> Result<Message> {
    sqlx::query("insert into notices (student_id, type, title, href) values ($1, 'library', $2, '/library')")
        .bind(member).bind(&title).execute(db).await?;
    Ok(Message { student: member, title, href: "/library".into() })
}

async fn lock_book(db: &mut PgConnection, book: Uuid) -> Result<String> {
    sqlx::query_scalar("select title from lib_books where id = $1 for update").bind(book).fetch_optional(db).await?.ok_or(ApiError::missing())
}

/// Gives free copies of a book to the people waiting longest. Call with the book locked.
async fn promote(db: &mut PgConnection, book: Uuid, tz: &str) -> Result<Vec<Message>> {
    // A copy that was lost or damaged can leave more ready reservations than books: the newest go back to waiting.
    sqlx::query("update lib_holds set status = 'waiting', ready_until = null where id in (
            select id from lib_holds where book_id = $1 and status = 'ready' order by created_at
            offset (select count(*) from lib_copies where book_id = $1 and status = 'available'))")
        .bind(book).execute(&mut *db).await?;
    let ready: Vec<(Uuid, String)> = sqlx::query_as(
        "with free as (select greatest(0,
             (select count(*) from lib_copies c join lib_books b on b.id = c.book_id where c.book_id = $1 and c.status = 'available' and not b.archived)
             - (select count(*) from lib_holds where book_id = $1 and status = 'ready')) as n),
         next as (select id from lib_holds where book_id = $1 and status = 'waiting' order by created_at limit (select n from free)),
         moved as (update lib_holds h set status = 'ready', ready_until = (now() at time zone $2)::date + s.hold_days
             from next, lib_settings s where h.id = next.id returning h.member_id, h.book_id)
         select m.member_id, b.title from moved m join lib_books b on b.id = m.book_id")
        .bind(book).bind(tz).fetch_all(&mut *db).await?;
    let mut out = Vec::new();
    for (member, title) in ready { out.push(notify(db, member, format!("Your reserved book is ready: {title}")).await?); }
    Ok(out)
}

// ---------- The librarian's desk ----------

const SETTINGS: &str = "(select row_to_json(s) from lib_settings s)";

/// The desk screen: numbers, what needs attention, and the lists that stay short.
pub async fn overview(State(app): State<App>, user: User) -> Result<Json<Value>> {
    desk(&user)?;
    let sql = format!(r#"with day as (select (now() at time zone $1)::date as today)
      select json_build_object(
        'today', (select today from day),
        'settings', {SETTINGS},
        'stats', json_build_object(
          'titles', (select count(*) from lib_books where not archived),
          'copies', (select count(*) from lib_copies c join lib_books b on b.id = c.book_id where not b.archived and c.status <> 'withdrawn'),
          'issued', (select count(*) from lib_loans where returned_on is null),
          'overdue', (select count(*) from lib_loans, day where returned_on is null and due_on < today),
          'fines', (select coalesce(sum(fine), 0) from lib_loans where fine_status = 'due'),
          'collected', (select coalesce(sum(fine), 0) from lib_loans, day where fine_status = 'paid' and returned_on >= date_trunc('month', today))),
        'popular', coalesce((select json_agg(p) from (select b.title, b.cover_url, count(*) as times from lib_loans l
            join lib_copies c on c.id = l.copy_id join lib_books b on b.id = c.book_id, day
            where l.issued_on > today - 90 group by b.id order by count(*) desc, b.title limit 5) p), '[]'),
        'categories', coalesce((select json_agg(x.category order by x.category) from (select distinct category from lib_books where not archived) x), '[]'),
        'classes', coalesce((select json_agg(x.cls order by x.cls) from (select distinct cls from profiles where role = 'student' and cls <> '') x), '[]'),
        'holds', coalesce((select json_agg(h) from (select h.id, h.book_id, h.member_id, h.status, h.ready_until, b.title, b.cover_url, p.name, p.cls
            from lib_holds h join lib_books b on b.id = h.book_id join profiles p on p.id = h.member_id
            where h.status in ('waiting', 'ready') order by h.status, h.created_at limit 200) h), '[]'),
        'suggestions', coalesce((select json_agg(s) from (select s.id, s.title, s.author, s.status, p.name, p.cls
            from lib_suggestions s join profiles p on p.id = s.member_id order by s.status <> 'new', s.created_at desc limit 100) s), '[]'),
        'resources', coalesce((select json_agg(r) from (select id, title, url, cls from lib_resources order by created_at desc limit 200) r), '[]'),
        'log', coalesce((select json_agg(l) from (select id, who, what, (created_at at time zone $1)::date as on_date
            from lib_log order by id desc limit 100) l), '[]'))"#);
    Ok(Json(sqlx::query_scalar(&sql).bind(&app.timezone).fetch_one(&app.db).await?))
}

#[derive(Deserialize)]
pub struct Search { #[serde(default)] q: String, #[serde(default)] category: String, #[serde(default)] page: i64, #[serde(default)] filter: String }

/// A page of the catalogue with live counts. `free` leaves out copies kept for ready reservations.
async fn catalogue(app: &App, s: &Search) -> Result<Value> {
    let sql = r#"with hit as (
          select *, (select count(*) from lib_loans l join lib_copies c on c.id = l.copy_id where c.book_id = lib_books.id) as times
          from lib_books where not archived and ($2 = '' or category = $2)
            and (not exists(select 1 from unnest(regexp_split_to_array(lower($1), '\s+')) word
                   where strpos(lower(title || ' ' || author || ' ' || isbn || ' ' || shelf), word) = 0)
                 or exists(select 1 from lib_copies c where c.book_id = lib_books.id and lower(c.code) = lower($1)))),
        page as (select * from hit order by times desc, lower(title), id limit $3 offset $4)
      select json_build_object('total', (select count(*) from hit), 'rows', coalesce((select json_agg(x order by x.times desc, lower(x.title), x.id) from (
          select b.id, b.title, b.author, b.isbn, b.category, b.publisher, b.shelf, b.price, b.cover_url, b.times,
            (select count(*) from lib_copies where book_id = b.id and status <> 'withdrawn') as copies,
            greatest(0, (select count(*) from lib_copies where book_id = b.id and status = 'available')
              - (select count(*) from lib_holds where book_id = b.id and status = 'ready')) as free
          from page b) x), '[]'))"#;
    Ok(sqlx::query_scalar(sql).bind(s.q.trim()).bind(&s.category).bind(PAGE).bind(s.page.clamp(0, 10_000) * PAGE).fetch_one(&app.db).await?)
}

pub async fn books(State(app): State<App>, user: User, Query(s): Query<Search>) -> Result<Json<Value>> {
    desk(&user)?;
    Ok(Json(catalogue(&app, &s).await?))
}

pub async fn book(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<Json<Value>> {
    desk(&user)?;
    let sql = r#"select json_build_object('copies', coalesce((select json_agg(x order by x.code) from (
        select c.id, c.code, c.status, p.name as holder, l.due_on from lib_copies c
        left join lib_loans l on l.copy_id = c.id and l.returned_on is null left join profiles p on p.id = l.member_id
        where c.book_id = b.id) x), '[]')) from lib_books b where b.id = $1 and not b.archived"#;
    let body: Option<Value> = sqlx::query_scalar(sql).bind(id).fetch_optional(&app.db).await?;
    Ok(Json(body.ok_or(ApiError::missing())?))
}

#[derive(Deserialize)]
pub struct Book {
    id: Option<Uuid>, title: String, #[serde(default)] author: String, #[serde(default)] isbn: String, #[serde(default)] category: String,
    #[serde(default)] publisher: String, #[serde(default)] shelf: String, #[serde(default)] price: i32, #[serde(default)] copies: i32,
    #[serde(default)] cover_url: String,
}

/// Pictures load on every reader's phone, so only links to the two book services are kept.
fn cover(url: &str) -> Result<String> {
    let url = text(url, 500, "The picture link is too long")?;
    const FROM: [&str; 2] = ["https://books.google.com/", "https://covers.openlibrary.org/"];
    if url.is_empty() || FROM.iter().any(|f| url.starts_with(f)) { Ok(url) } else { Err(ApiError::bad("That picture link is not allowed")) }
}

async fn write_book(db: &mut PgConnection, b: &Book) -> Result<(Uuid, String)> {
    let title = required(&b.title, 150, "Write the book title")?;
    let category = text(&b.category, 40, "Category is too long")?;
    let category = if category.is_empty() { "General".into() } else { category };
    let isbn: String = b.isbn.chars().filter(|c| !matches!(c, '-' | ' ')).collect();
    let sql = if b.id.is_some() {
        "update lib_books set title = $1, author = $2, isbn = $3, category = $4, publisher = $5, shelf = $6, price = $7, cover_url = $9 where id = $8 and not archived returning id"
    } else {
        "insert into lib_books (title, author, isbn, category, publisher, shelf, price, cover_url) select $1, $2, $3, $4, $5, $6, $7, $9 where $8::uuid is null returning id"
    };
    let id: Option<Uuid> = sqlx::query_scalar(sql).bind(&title).bind(text(&b.author, 100, "Author is too long")?)
        .bind(text(&isbn, 20, "ISBN is too long")?).bind(category).bind(text(&b.publisher, 100, "Publisher is too long")?)
        .bind(text(&b.shelf, 30, "Shelf is too long")?).bind(range(b.price, 0, 100_000)?).bind(b.id).bind(cover(&b.cover_url)?)
        .fetch_optional(db).await
        .map_err(|e| if e.as_database_error().is_some_and(|d| d.is_unique_violation()) { ApiError::bad("A book with this ISBN is already listed") } else { e.into() })?;
    Ok((id.ok_or(ApiError::missing())?, title))
}

async fn new_copies(db: &mut PgConnection, book: Uuid, count: i32) -> Result<()> {
    sqlx::query("insert into lib_copies (book_id) select $1 from generate_series(1, $2)").bind(book).bind(count).execute(db).await?;
    Ok(())
}

/// Adds a book with its copies, or changes the details of one when `id` is given.
pub async fn save_book(State(app): State<App>, user: User, Json(b): Json<Book>) -> Result<StatusCode> {
    desk(&user)?;
    let mut tx = app.db.begin().await?;
    let (id, title) = write_book(&mut tx, &b).await?;
    if b.id.is_none() { new_copies(&mut tx, id, range(b.copies, 1, 200)?).await?; }
    log(&mut tx, user.id, format!("Saved book: {title}")).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Import { books: Vec<Book> }

/// Many books at once. All are added or none, so a bad line can be fixed and sent again.
pub async fn import(State(app): State<App>, user: User, Json(i): Json<Import>) -> Result<StatusCode> {
    desk(&user)?;
    if i.books.is_empty() || i.books.len() > 300 { return Err(ApiError::bad("Add 1 to 300 books at a time")); }
    let mut tx = app.db.begin().await?;
    for mut b in i.books {
        b.id = None;
        let (id, _) = write_book(&mut tx, &b).await?;
        new_copies(&mut tx, id, range(b.copies.max(1), 1, 200)?).await?;
    }
    log(&mut tx, user.id, "Imported a list of books".into()).await?;
    tx.commit().await?;
    Ok(StatusCode::CREATED)
}

/// Takes a book out of the catalogue. Its history and unpaid fines stay.
pub async fn remove_book(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    desk(&user)?;
    let mut tx = app.db.begin().await?;
    let title = lock_book(&mut tx, id).await?;
    let out: bool = sqlx::query_scalar("select exists(select 1 from lib_copies where book_id = $1 and status = 'issued')")
        .bind(id).fetch_one(&mut *tx).await?;
    if out { return Err(conflict("Take back the issued copies first")); }
    sqlx::query("update lib_books set archived = true where id = $1").bind(id).execute(&mut *tx).await?;
    sqlx::query("update lib_holds set status = 'cancelled' where book_id = $1 and status in ('waiting', 'ready')").bind(id).execute(&mut *tx).await?;
    log(&mut tx, user.id, format!("Removed book: {title}")).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Count { count: i32 }

pub async fn add_copies(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(c): Json<Count>) -> Result<StatusCode> {
    desk(&user)?;
    let count = range(c.count, 1, 200)?;
    let mut tx = app.db.begin().await?;
    let title = lock_book(&mut tx, id).await?;
    new_copies(&mut tx, id, count).await?;
    let sent = promote(&mut tx, id, &app.timezone).await?;
    log(&mut tx, user.id, format!("Added {count} copies: {title}")).await?;
    tx.commit().await?;
    app.push(sent);
    Ok(StatusCode::CREATED)
}

#[derive(Deserialize)]
pub struct CopyStatus { status: String }

/// Marks a copy on the shelf as damaged, lost or withdrawn, or puts it back.
pub async fn set_copy(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(c): Json<CopyStatus>) -> Result<StatusCode> {
    desk(&user)?;
    if !["available", "lost", "damaged", "withdrawn"].contains(&c.status.as_str()) { return Err(ApiError::bad("Unknown status")); }
    let mut tx = app.db.begin().await?;
    let book: Uuid = sqlx::query_scalar("select book_id from lib_copies where id = $1").bind(id).fetch_optional(&mut *tx).await?.ok_or(ApiError::missing())?;
    let title = lock_book(&mut tx, book).await?;
    let code: Option<String> = sqlx::query_scalar("update lib_copies set status = $2 where id = $1 and status <> 'issued' returning code")
        .bind(id).bind(&c.status).fetch_optional(&mut *tx).await?;
    let code = code.ok_or(conflict("This copy is issued. Take it back first."))?;
    let sent = promote(&mut tx, book, &app.timezone).await?;
    log(&mut tx, user.id, format!("{code} {title}: {}", c.status)).await?;
    tx.commit().await?;
    app.push(sent);
    Ok(StatusCode::NO_CONTENT)
}

/// Students and staff who can borrow, found by name, admission number, roll or class.
pub async fn members(State(app): State<App>, user: User, Query(s): Query<Search>) -> Result<Json<Value>> {
    desk(&user)?;
    let sql = r#"select coalesce(json_agg(m), '[]') from (
        select p.id, p.name, p.cls, p.adm, p.role::text as role,
          (select count(*) from lib_loans where member_id = p.id and returned_on is null) as books,
          (select coalesce(sum(fine), 0) from lib_loans where member_id = p.id and fine_status = 'due') as fines,
          exists(select 1 from lib_blocks where member_id = p.id) as blocked
        from profiles p where p.role::text in ('student', 'teacher', 'admin')
          and ($1 = '' or strpos(lower(p.name || ' ' || p.adm || ' ' || p.cls), lower($1)) > 0)
        order by books desc, p.name limit 50) m"#;
    Ok(Json(sqlx::query_scalar(sql).bind(s.q.trim()).fetch_one(&app.db).await?))
}

/// Loans with the fine so far, for the desk and for a member's own page.
fn loan_list(filter: &str, limit: i64) -> String {
    format!(r#"select coalesce(json_agg(x), '[]') from (
        select l.id, l.member_id, b.id as book_id, b.title, b.author, b.cover_url, c.code, p.name, p.cls, l.issued_on, l.due_on, l.returned_on, l.renewals,
          l.fine_status, l.note,
          case when l.returned_on is not null then l.fine
               when d.today - l.due_on > s.grace_days then least((d.today - l.due_on) * s.fine_per_day, s.max_fine) else 0 end as fine,
          greatest(0, coalesce(l.returned_on, d.today) - l.due_on) as late
        from lib_loans l join lib_copies c on c.id = l.copy_id join lib_books b on b.id = c.book_id join profiles p on p.id = l.member_id
        cross join lib_settings s cross join (select (now() at time zone $1)::date as today) d
        where {filter}
        order by l.returned_on is not null, l.returned_on desc, l.due_on limit {limit}) x"#)
}

/// `filter`: open, overdue, fines or history.
pub async fn loans(State(app): State<App>, user: User, Query(s): Query<Search>) -> Result<Json<Value>> {
    desk(&user)?;
    let filter = match s.filter.as_str() {
        "" | "open" => "l.returned_on is null",
        "overdue" => "l.returned_on is null and l.due_on < d.today",
        "fines" => "l.fine_status = 'due'",
        "history" => "l.returned_on is not null",
        _ => return Err(ApiError::bad("Unknown list")),
    };
    let sql = loan_list(&format!("{filter} and ($2 = '' or strpos(lower(b.title || ' ' || c.code || ' ' || p.name || ' ' || p.cls), lower($2)) > 0)"), 300);
    Ok(Json(sqlx::query_scalar(&sql).bind(&app.timezone).bind(s.q.trim()).fetch_one(&app.db).await?))
}

pub async fn member(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<Json<Value>> {
    desk(&user)?;
    let who: Option<Value> = sqlx::query_scalar("select row_to_json(m) from (select p.id, p.name, p.cls, p.adm, p.role::text as role, k.reason as blocked
            from profiles p left join lib_blocks k on k.member_id = p.id where p.id = $1) m")
        .bind(id).fetch_optional(&app.db).await?;
    let mut body = who.ok_or(ApiError::missing())?;
    body["loans"] = sqlx::query_scalar(&loan_list("l.member_id = $2", 100)).bind(&app.timezone).bind(id).fetch_one(&app.db).await?;
    Ok(Json(body))
}

#[derive(Deserialize)]
pub struct Block { reason: Option<String> }

pub async fn block(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(b): Json<Block>) -> Result<StatusCode> {
    desk(&user)?;
    let reason = b.reason.map(|r| required(&r, 120, "Write a short reason")).transpose()?;
    let mut tx = app.db.begin().await?;
    let name: String = sqlx::query_scalar("select name from profiles where id = $1").bind(id).fetch_optional(&mut *tx).await?.ok_or(ApiError::missing())?;
    match &reason {
        Some(r) => sqlx::query("insert into lib_blocks (member_id, reason) values ($1, $2) on conflict (member_id) do update set reason = $2").bind(id).bind(r),
        None => sqlx::query("delete from lib_blocks where member_id = $1").bind(id),
    }.execute(&mut *tx).await?;
    log(&mut tx, user.id, format!("{} {name}", if reason.is_some() { "Blocked" } else { "Unblocked" })).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Issue { member_id: Uuid, code: Option<String>, book_id: Option<Uuid> }

/// Lends a copy, chosen by its code or as any free copy of a book.
pub async fn issue(State(app): State<App>, user: User, Json(i): Json<Issue>) -> Result<StatusCode> {
    desk(&user)?;
    let code = i.code.as_deref().map(str::trim).filter(|c| !c.is_empty());
    let mut tx = app.db.begin().await?;
    let r = rules(&mut tx).await?;

    let member: Option<(String, String)> = sqlx::query_as("select name, role::text from profiles where id = $1 for update")
        .bind(i.member_id).fetch_optional(&mut *tx).await?;
    let (name, role) = member.ok_or(ApiError::missing())?;
    let book: Uuid = match code {
        Some(c) => sqlx::query_scalar("select book_id from lib_copies where upper(code) = upper($1)").bind(c).fetch_optional(&mut *tx).await?
            .ok_or(ApiError::bad("No book has this code"))?,
        None => i.book_id.ok_or(ApiError::bad("Choose a book"))?,
    };
    let title = lock_book(&mut tx, book).await?;

    let (blocked, open, overdue, fines, holds_it): (bool, i64, bool, i64, bool) = sqlx::query_as(
            "select exists(select 1 from lib_blocks where member_id = $1),
               (select count(*) from lib_loans where member_id = $1 and returned_on is null),
               exists(select 1 from lib_loans where member_id = $1 and returned_on is null and due_on < (now() at time zone $2)::date),
               (select coalesce(sum(fine), 0) from lib_loans where member_id = $1 and fine_status = 'due'),
               exists(select 1 from lib_loans l join lib_copies c on c.id = l.copy_id where l.member_id = $1 and c.book_id = $3 and l.returned_on is null)")
        .bind(i.member_id).bind(&app.timezone).bind(book).fetch_one(&mut *tx).await?;
    if blocked { return Err(conflict("This member is blocked")); }
    let max = if role == "student" { r.max_student } else { r.max_staff };
    if open >= max as i64 { return Err(conflict("This member already has the most books allowed")); }
    if overdue { return Err(conflict("Return the overdue book first")); }
    if fines > r.fine_limit as i64 { return Err(conflict("Collect the unpaid fine first")); }
    if holds_it { return Err(conflict("This member already has this book")); }

    // Copies kept for other people's ready reservations are not free.
    let (free, own): (i64, bool) = sqlx::query_as(
            "select (select count(*) from lib_copies c join lib_books b on b.id = c.book_id where c.book_id = $1 and c.status = 'available' and not b.archived)
               - (select count(*) from lib_holds where book_id = $1 and status = 'ready' and member_id <> $2),
             exists(select 1 from lib_holds where book_id = $1 and member_id = $2 and status = 'ready')")
        .bind(book).bind(i.member_id).fetch_one(&mut *tx).await?;
    if free < 1 && !own { return Err(conflict("No free copy. It is issued or reserved for someone else.")); }
    let copy: Option<(Uuid, String)> = sqlx::query_as("update lib_copies set status = 'issued' where id = (
            select c.id from lib_copies c join lib_books b on b.id = c.book_id
            where c.book_id = $1 and not b.archived and c.status = 'available' and ($2::text is null or upper(c.code) = upper($2))
            order by c.code limit 1 for update of c) returning id, code")
        .bind(book).bind(code).fetch_optional(&mut *tx).await?;
    let (copy, code) = copy.ok_or(conflict("This copy is not on the shelf"))?;
    sqlx::query("insert into lib_loans (copy_id, member_id, issued_on, due_on, issued_by)
            values ($1, $2, (now() at time zone $3)::date, (now() at time zone $3)::date + $4, $5)")
        .bind(copy).bind(i.member_id).bind(&app.timezone).bind(r.loan_days).bind(user.id).execute(&mut *tx).await?;
    sqlx::query("update lib_holds set status = 'done' where book_id = $1 and member_id = $2 and status in ('waiting', 'ready')")
        .bind(book).bind(i.member_id).execute(&mut *tx).await?;
    let sent = notify(&mut tx, i.member_id, format!("Issued: {title}")).await?;
    log(&mut tx, user.id, format!("Issued {code} {title} to {name}")).await?;
    tx.commit().await?;
    app.push(vec![sent]);
    Ok(StatusCode::CREATED)
}

#[derive(Deserialize)]
pub struct Return { condition: String }

/// Takes a book back as good, damaged or lost, works out the fine and serves the next reservation.
pub async fn give_back(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(c): Json<Return>) -> Result<Json<Value>> {
    desk(&user)?;
    let (copy_status, note) = match c.condition.as_str() {
        "good" => ("available", ""), "damaged" => ("damaged", "Returned damaged"), "lost" => ("lost", "Book lost"),
        _ => return Err(ApiError::bad("Choose the condition")),
    };
    let mut tx = app.db.begin().await?;
    let r = rules(&mut tx).await?;
    let found: Option<(Uuid, Uuid)> = sqlx::query_as("select l.copy_id, c.book_id from lib_loans l join lib_copies c on c.id = l.copy_id where l.id = $1")
        .bind(id).fetch_optional(&mut *tx).await?;
    let (copy, book) = found.ok_or(ApiError::missing())?;
    let title = lock_book(&mut tx, book).await?;
    let loan: Option<(Uuid, i32, i32)> = sqlx::query_as(
            "select l.member_id, ((now() at time zone $2)::date - l.due_on)::int, b.price from lib_loans l, lib_books b
             where l.id = $1 and b.id = $3 and l.returned_on is null for update of l")
        .bind(id).bind(&app.timezone).bind(book).fetch_optional(&mut *tx).await?;
    let (member, late, price) = loan.ok_or(conflict("Already returned"))?;
    let mut fine = late_fine(late as i64, &r);
    if c.condition == "lost" { fine += price + r.lost_extra; }
    sqlx::query("update lib_loans set returned_on = (now() at time zone $2)::date, returned_by = $3, fine = $4,
            fine_status = case when $4 > 0 then 'due' else 'none' end, note = $5 where id = $1")
        .bind(id).bind(&app.timezone).bind(user.id).bind(fine).bind(note).execute(&mut *tx).await?;
    sqlx::query("update lib_copies set status = $2 where id = $1").bind(copy).bind(copy_status).execute(&mut *tx).await?;
    let mut sent = promote(&mut tx, book, &app.timezone).await?;
    if fine > 0 { sent.push(notify(&mut tx, member, format!("Library fine Rs {fine}: {title}")).await?); }
    log(&mut tx, user.id, format!("Returned {title} ({}){}", c.condition, if fine > 0 { format!(", fine Rs {fine}") } else { String::new() })).await?;
    tx.commit().await?;
    app.push(sent);
    Ok(Json(serde_json::json!({ "fine": fine })))
}

/// Adds another loan period from today. A student may do this only while nobody is waiting and nothing is late.
async fn extend(app: &App, user: &User, id: Uuid, own: bool) -> Result<()> {
    let mut tx = app.db.begin().await?;
    let r = rules(&mut tx).await?;
    let found: Option<(Uuid, Uuid)> = sqlx::query_as("select l.member_id, c.book_id from lib_loans l join lib_copies c on c.id = l.copy_id where l.id = $1")
        .bind(id).fetch_optional(&mut *tx).await?;
    let (member, book) = found.filter(|(m, _)| !own || *m == user.id).ok_or(ApiError::missing())?;
    let title = lock_book(&mut tx, book).await?;
    let (waiting, blocked): (bool, bool) = sqlx::query_as("select
            exists(select 1 from lib_holds where book_id = $1 and status in ('waiting', 'ready') and member_id <> $2),
            exists(select 1 from lib_blocks where member_id = $2)")
        .bind(book).bind(member).fetch_one(&mut *tx).await?;
    if waiting { return Err(conflict("Someone else is waiting for this book")); }
    let loan: Option<(i32, bool)> = sqlx::query_as("select renewals, due_on < (now() at time zone $2)::date from lib_loans
            where id = $1 and returned_on is null for update").bind(id).bind(&app.timezone).fetch_optional(&mut *tx).await?;
    let (renewals, late) = loan.ok_or(conflict("Already returned"))?;
    if own {
        if blocked { return Err(conflict("Please see the librarian")); }
        if late { return Err(conflict("This book is late. Please return it.")); }
        if renewals >= r.max_renewals { return Err(conflict("It cannot be renewed again")); }
    } else if late {
        // Renewing would wipe the fine, so a late book is returned and issued again.
        return Err(conflict("This book is late. Return it to record the fine."));
    }
    sqlx::query("update lib_loans set due_on = greatest(due_on, (now() at time zone $2)::date + $3), renewals = renewals + 1 where id = $1")
        .bind(id).bind(&app.timezone).bind(r.loan_days).execute(&mut *tx).await?;
    log(&mut tx, user.id, format!("Renewed {title}")).await?;
    tx.commit().await?;
    Ok(())
}

pub async fn renew(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    desk(&user)?;
    extend(&app, &user, id, false).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Fine { action: String, #[serde(default)] note: String }

/// Records a fine as collected, or forgives it with a reason.
pub async fn settle(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(f): Json<Fine>) -> Result<StatusCode> {
    desk(&user)?;
    if !["paid", "waived"].contains(&f.action.as_str()) { return Err(ApiError::bad("Unknown action")); }
    let note = if f.action == "waived" { required(&f.note, 120, "Write why the fine is waived")? } else { text(&f.note, 120, "Note is too long")? };
    let mut tx = app.db.begin().await?;
    let row: Option<(i32, String)> = sqlx::query_as("update lib_loans l set fine_status = $2, note = case when $3 = '' then note else $3 end
            from profiles p where l.id = $1 and l.fine_status = 'due' and p.id = l.member_id returning l.fine, p.name")
        .bind(id).bind(&f.action).bind(&note).fetch_optional(&mut *tx).await?;
    let (fine, name) = row.ok_or(conflict("No fine is due here"))?;
    log(&mut tx, user.id, format!("Fine Rs {fine} {} for {name} {note}", f.action)).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn cancel(app: &App, user: &User, id: Uuid, own: bool) -> Result<()> {
    let mut tx = app.db.begin().await?;
    let found: Option<(Uuid, Uuid)> = sqlx::query_as("select book_id, member_id from lib_holds where id = $1").bind(id).fetch_optional(&mut *tx).await?;
    let (book, member) = found.filter(|(_, m)| !own || *m == user.id).ok_or(ApiError::missing())?;
    let title = lock_book(&mut tx, book).await?;
    let done = sqlx::query("update lib_holds set status = 'cancelled' where id = $1 and status in ('waiting', 'ready')").bind(id).execute(&mut *tx).await?;
    if done.rows_affected() == 0 { return Err(conflict("This reservation is already closed")); }
    let mut sent = promote(&mut tx, book, &app.timezone).await?;
    if !own { sent.push(notify(&mut tx, member, format!("Reservation cancelled: {title}")).await?); }
    log(&mut tx, user.id, format!("Cancelled a reservation: {title}")).await?;
    tx.commit().await?;
    app.push(sent);
    Ok(())
}

pub async fn cancel_hold(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    desk(&user)?;
    cancel(&app, &user, id, false).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Answer { status: String }

pub async fn answer(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(a): Json<Answer>) -> Result<StatusCode> {
    desk(&user)?;
    if !["approved", "bought", "rejected"].contains(&a.status.as_str()) { return Err(ApiError::bad("Unknown status")); }
    let mut tx = app.db.begin().await?;
    let row: Option<(Uuid, String)> = sqlx::query_as("update lib_suggestions set status = $2 where id = $1 returning member_id, title")
        .bind(id).bind(&a.status).fetch_optional(&mut *tx).await?;
    let (member, title) = row.ok_or(ApiError::missing())?;
    let word = match a.status.as_str() { "approved" => "will be bought", "bought" => "is now in the library", _ => "cannot be bought now" };
    let sent = notify(&mut tx, member, format!("{title} {word}")).await?;
    log(&mut tx, user.id, format!("Suggestion {}: {title}", a.status)).await?;
    tx.commit().await?;
    app.push(vec![sent]);
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Resource { title: String, url: String, #[serde(default)] cls: String }

/// A link in the e-library, for one class or everyone.
pub async fn add_resource(State(app): State<App>, user: User, Json(r): Json<Resource>) -> Result<StatusCode> {
    desk(&user)?;
    let title = required(&r.title, 100, "Write a title")?;
    let url = required(&r.url, 500, "Write the link")?;
    if !url.starts_with("https://") || url.chars().any(char::is_whitespace) { return Err(ApiError::bad("The link must start with https://")); }
    let mut tx = app.db.begin().await?;
    sqlx::query("insert into lib_resources (title, url, cls) values ($1, $2, $3)")
        .bind(&title).bind(url).bind(text(&r.cls, 40, "Class is too long")?).execute(&mut *tx).await?;
    log(&mut tx, user.id, format!("Added to e-library: {title}")).await?;
    tx.commit().await?;
    Ok(StatusCode::CREATED)
}

pub async fn remove_resource(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    desk(&user)?;
    let mut tx = app.db.begin().await?;
    let title: Option<String> = sqlx::query_scalar("delete from lib_resources where id = $1 returning title").bind(id).fetch_optional(&mut *tx).await?;
    log(&mut tx, user.id, format!("Removed from e-library: {}", title.ok_or(ApiError::missing())?)).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Settings {
    loan_days: i32, max_student: i32, max_staff: i32, fine_per_day: i32, grace_days: i32, max_fine: i32, fine_limit: i32,
    max_renewals: i32, hold_days: i32, lost_extra: i32, hours: String, rules: String,
}

pub async fn save_settings(State(app): State<App>, user: User, Json(s): Json<Settings>) -> Result<StatusCode> {
    desk(&user)?;
    let mut tx = app.db.begin().await?;
    sqlx::query("update lib_settings set loan_days = $1, max_student = $2, max_staff = $3, fine_per_day = $4, grace_days = $5,
            max_fine = $6, fine_limit = $7, max_renewals = $8, hold_days = $9, lost_extra = $10, hours = $11, rules = $12")
        .bind(range(s.loan_days, 1, 365)?).bind(range(s.max_student, 0, 50)?).bind(range(s.max_staff, 0, 50)?)
        .bind(range(s.fine_per_day, 0, 1000)?).bind(range(s.grace_days, 0, 30)?).bind(range(s.max_fine, 0, 100_000)?)
        .bind(range(s.fine_limit, 0, 100_000)?).bind(range(s.max_renewals, 0, 20)?).bind(range(s.hold_days, 1, 30)?)
        .bind(range(s.lost_extra, 0, 100_000)?).bind(text(&s.hours, 100, "Opening hours are too long")?)
        .bind(text(&s.rules, 1000, "Rules are too long")?).execute(&mut *tx).await?;
    log(&mut tx, user.id, "Changed the library rules".into()).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Notice { title: String, cls: Option<String> }

/// A message from the library to one class or to all students.
pub async fn announce(State(app): State<App>, user: User, Json(n): Json<Notice>) -> Result<StatusCode> {
    desk(&user)?;
    let title = required(&n.title, 120, "Write a short message")?;
    let cls = n.cls.filter(|c| !c.is_empty());
    let mut tx = app.db.begin().await?;
    let sent: Vec<Uuid> = sqlx::query_scalar("insert into notices (student_id, type, title, href)
            select id, 'library', $1, '/library' from profiles where role = 'student' and ($2::text is null or cls = $2) returning student_id")
        .bind(&title).bind(cls).fetch_all(&mut *tx).await?;
    log(&mut tx, user.id, format!("Announced: {title}")).await?;
    tx.commit().await?;
    app.push(sent.into_iter().map(|student| Message { student, title: title.clone(), href: "/library".into() }).collect());
    Ok(StatusCode::CREATED)
}

/// Reminds everyone whose book is late or due by tomorrow, at most once a day for each book.
async fn send_reminders(app: &App) -> std::result::Result<usize, sqlx::Error> {
    let sql = r#"with d as (select (now() at time zone $1)::date as today),
        due as (update lib_loans l set reminded_on = d.today from d
            where l.returned_on is null and l.due_on <= d.today + 1 and l.reminded_on is distinct from d.today
            returning l.copy_id, l.member_id, l.due_on, d.today)
        insert into notices (student_id, type, title, href)
        select due.member_id, 'library', case when due.due_on < due.today then 'Late library book: ' when due.due_on = due.today
            then 'Return today: ' else 'Return tomorrow: ' end || b.title, '/library'
        from due join lib_copies c on c.id = due.copy_id join lib_books b on b.id = c.book_id
        returning student_id, title"#;
    let sent: Vec<(Uuid, String)> = sqlx::query_as(sql).bind(&app.timezone).fetch_all(&app.db).await?;
    let count = sent.len();
    app.push(sent.into_iter().map(|(student, title)| Message { student, title, href: "/library".into() }).collect());
    Ok(count)
}

pub async fn remind(State(app): State<App>, user: User) -> Result<Json<Value>> {
    desk(&user)?;
    Ok(Json(serde_json::json!({ "sent": send_reminders(&app).await? })))
}

/// Closes reservations that were not collected and serves the next person.
async fn expire_holds(app: &App) -> Result<()> {
    let books: Vec<Uuid> = sqlx::query_scalar("select distinct book_id from lib_holds where status = 'ready' and ready_until < (now() at time zone $1)::date")
        .bind(&app.timezone).fetch_all(&app.db).await?;
    for book in books {
        let mut tx = app.db.begin().await?;
        lock_book(&mut tx, book).await?;
        sqlx::query("update lib_holds set status = 'expired' where book_id = $1 and status = 'ready' and ready_until < (now() at time zone $2)::date")
            .bind(book).bind(&app.timezone).execute(&mut *tx).await?;
        let sent = promote(&mut tx, book, &app.timezone).await?;
        tx.commit().await?;
        app.push(sent);
    }
    Ok(())
}

/// Once a minute: expired reservations, and from 8 in the morning the day's reminders.
pub async fn run_daily(app: App) {
    let mut every = tokio::time::interval(std::time::Duration::from_secs(60));
    loop {
        every.tick().await;
        if let Err(e) = expire_holds(&app).await { tracing::warn!("library reservations (run 0018_library.sql?): {}", e.1); }
        let morning: sqlx::Result<bool> = sqlx::query_scalar("select extract(hour from now() at time zone $1) between 8 and 19")
            .bind(&app.timezone).fetch_one(&app.db).await;
        if matches!(morning, Ok(true)) {
            if let Err(e) = send_reminders(&app).await { tracing::warn!("library reminders: {e}"); }
        }
    }
}

// ---------- Student ----------

/// The student's library: own books, reservations, fines, the catalogue and the e-library.
pub async fn mine(State(app): State<App>, user: User, Query(s): Query<Search>) -> Result<Json<Value>> {
    user.student()?;
    let sql = format!(r#"select json_build_object(
        'settings', {SETTINGS},
        'blocked', (select reason from lib_blocks where member_id = $1),
        'categories', coalesce((select json_agg(x.category order by x.category) from (select distinct category from lib_books where not archived) x), '[]'),
        'holds', coalesce((select json_agg(h) from (select h.id, h.book_id, h.status, h.ready_until, b.title, b.cover_url, b.author, b.category, b.publisher, b.isbn, b.price, b.shelf,
              (select count(*) from lib_copies where book_id = b.id and status <> 'withdrawn') as copies,
              greatest(0, (select count(*) from lib_copies where book_id = b.id and status = 'available')
                - (select count(*) from lib_holds where book_id = b.id and status = 'ready')) as free,
              (select count(*) + 1 from lib_holds o where o.book_id = h.book_id and o.status = 'waiting' and o.created_at < h.created_at) as place
            from lib_holds h join lib_books b on b.id = h.book_id where h.member_id = $1 and h.status in ('waiting', 'ready') order by h.created_at) h), '[]'),
        'suggestions', coalesce((select json_agg(g) from (select id, title, author, status from lib_suggestions
            where member_id = $1 order by created_at desc limit 20) g), '[]'),
        'resources', coalesce((select json_agg(r) from (select id, title, url, cls from lib_resources
            where cls in ('', $2) order by created_at desc limit 200) r), '[]'))"#);
    let mut body: Value = sqlx::query_scalar(&sql).bind(user.id).bind(&user.cls).fetch_one(&app.db).await?;
    body["loans"] = sqlx::query_scalar(&loan_list("l.member_id = $2", 100)).bind(&app.timezone).bind(user.id).fetch_one(&app.db).await?;
    body["books"] = catalogue(&app, &s).await?;
    Ok(Json(body))
}

#[derive(Deserialize)]
pub struct Reserve { book_id: Uuid }

pub async fn reserve(State(app): State<App>, user: User, Json(h): Json<Reserve>) -> Result<StatusCode> {
    user.student()?;
    let mut tx = app.db.begin().await?;
    let r = rules(&mut tx).await?;
    sqlx::query("select 1 from profiles where id = $1 for update").bind(user.id).execute(&mut *tx).await?;
    let title = lock_book(&mut tx, h.book_id).await?;
    let (listed, blocked, active, has): (bool, bool, i64, bool) = sqlx::query_as("select
            exists(select 1 from lib_books where id = $2 and not archived),
            exists(select 1 from lib_blocks where member_id = $1),
            (select count(*) from lib_holds where member_id = $1 and status in ('waiting', 'ready')),
            exists(select 1 from lib_loans l join lib_copies c on c.id = l.copy_id where l.member_id = $1 and c.book_id = $2 and l.returned_on is null)
              or exists(select 1 from lib_holds where member_id = $1 and book_id = $2 and status in ('waiting', 'ready'))")
        .bind(user.id).bind(h.book_id).fetch_one(&mut *tx).await?;
    if !listed { return Err(ApiError::missing()); }
    if blocked { return Err(conflict("Please see the librarian")); }
    if has { return Err(conflict("You already have or reserved this book")); }
    if active >= r.max_student as i64 { return Err(conflict("You have the most reservations allowed")); }
    sqlx::query("insert into lib_holds (book_id, member_id) values ($1, $2)").bind(h.book_id).bind(user.id).execute(&mut *tx).await?;
    let sent = promote(&mut tx, h.book_id, &app.timezone).await?;
    log(&mut tx, user.id, format!("Reserved {title}")).await?;
    tx.commit().await?;
    app.push(sent);
    Ok(StatusCode::CREATED)
}

pub async fn my_cancel(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    user.student()?;
    cancel(&app, &user, id, true).await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn my_renew(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    user.student()?;
    extend(&app, &user, id, true).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Suggest { title: String, #[serde(default)] author: String }

pub async fn suggest(State(app): State<App>, user: User, Json(s): Json<Suggest>) -> Result<StatusCode> {
    user.student()?;
    let title = required(&s.title, 150, "Write the book name")?;
    // A few open suggestions each, so the list cannot be flooded.
    let done = sqlx::query("insert into lib_suggestions (member_id, title, author) select $1, $2, $3
            where (select count(*) from lib_suggestions where member_id = $1 and status = 'new') < 5")
        .bind(user.id).bind(title).bind(text(&s.author, 100, "Author is too long")?).execute(&app.db).await?;
    if done.rows_affected() == 0 { return Err(conflict("Wait for an answer to your earlier suggestions")); }
    Ok(StatusCode::CREATED)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn covers() {
        assert!(cover("").is_ok());
        assert!(cover("https://books.google.com/books/content?id=1").is_ok());
        assert!(cover("https://books.google.com.evil.test/a.jpg").is_err());
    }

    #[test]
    fn fines() {
        let r = Rules { loan_days: 14, max_student: 2, max_staff: 5, fine_per_day: 2, grace_days: 1, max_fine: 50, fine_limit: 100, max_renewals: 1, lost_extra: 50 };
        assert_eq!(late_fine(-3, &r), 0);
        assert_eq!(late_fine(1, &r), 0);
        assert_eq!(late_fine(2, &r), 4);
        assert_eq!(late_fine(400, &r), 50);
    }
}
