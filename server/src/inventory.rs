//! School inventory. Admin manages everything; a teacher sees their own classes and reports problems.
use axum::{extract::{Path, State}, http::StatusCode, Json};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::Value;
use sqlx::PgConnection;
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, App};

const STAFF: [&str; 2] = ["admin", "teacher"];

fn admin(user: &User) -> Result<()> { user.allow(&["admin"]) }

fn name(s: &str, max: usize) -> Result<String> {
    let s = s.trim();
    if s.is_empty() || s.chars().count() > max { Err(ApiError::bad("Write a short name")) } else { Ok(s.to_owned()) }
}

fn range(n: i32, min: i32, max: i32) -> Result<i32> {
    if (min..=max).contains(&n) { Ok(n) } else { Err(ApiError::bad("That number is not allowed")) }
}

fn taken(e: sqlx::Error) -> ApiError {
    if e.as_database_error().is_some_and(|d| d.is_unique_violation()) { ApiError::bad("That name is already used") } else { e.into() }
}

async fn log(db: &mut PgConnection, user: Uuid, what: String) -> Result<()> {
    sqlx::query("insert into inv_log (who, what) select name, $2 from profiles where id = $1")
        .bind(user).bind(what).execute(db).await?;
    Ok(())
}

/// Everything the inventory screen shows. A teacher gets only the rooms of their classes.
pub async fn overview(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&STAFF)?;
    let all = user.role == "admin";
    // A new class gets its room by itself.
    if all {
        sqlx::query("insert into inv_rooms (name) select distinct cls from profiles where role = 'student' and cls <> '' on conflict do nothing")
            .execute(&app.db).await?;
    }
    let sql = r#"with r as (
        select r.id, r.name, r.kind, (select count(*) from profiles p where p.role = 'student' and p.cls = r.name) as students
        from inv_rooms r where $2 or r.name in (select cls from class_incharge where teacher_id = $1))
      select json_build_object(
        'rooms', coalesce((select json_agg(r order by r.kind <> 'class', length(r.name), r.name) from r), '[]'),
        'items', coalesce((select json_agg(i order by i.name) from (
            select id, name, icon, seats, per_class, service_days from inv_items where not archived) i), '[]'),
        'stock', coalesce((select json_agg(s) from (
            select s.room_id, s.item_id, s.total, s.damaged, s.serviced_on from inv_stock s
            join r on r.id = s.room_id join inv_items i on i.id = s.item_id and not i.archived) s), '[]'),
        'tasks', coalesce((select json_agg(t) from (
            select t.id, t.room_id, t.item_id, t.kind, t.title, t.qty, t.priority, t.status, t.cost,
                   (t.created_at at time zone $3)::date as created_on, coalesce(p.name, '') as by
            from inv_tasks t join r on r.id = t.room_id left join profiles p on p.id = t.created_by
            where t.status <> 'Done' or t.done_at > now() - interval '90 days'
            order by t.status = 'Done', array_position(array['Urgent', 'Normal', 'Low'], t.priority), t.created_at desc) t), '[]'),
        'log', coalesce((select json_agg(l) from (
            select id, who, what, (created_at at time zone $3)::date as on_date from inv_log where $2 order by id desc limit 50) l), '[]'))"#;
    Ok(Json(sqlx::query_scalar(sql).bind(user.id).bind(all).bind(&app.timezone).fetch_one(&app.db).await?))
}

#[derive(Deserialize)]
pub struct Room { name: String, kind: String }

pub async fn add_room(State(app): State<App>, user: User, Json(r): Json<Room>) -> Result<StatusCode> {
    admin(&user)?;
    if !["class", "lab", "office", "common"].contains(&r.kind.as_str()) { return Err(ApiError::bad("Choose the kind of room")); }
    let label = name(&r.name, 40)?;
    let mut tx = app.db.begin().await?;
    sqlx::query("insert into inv_rooms (name, kind) values ($1, $2)").bind(&label).bind(&r.kind).execute(&mut *tx).await.map_err(taken)?;
    log(&mut tx, user.id, format!("Added room {label}")).await?;
    tx.commit().await?;
    Ok(StatusCode::CREATED)
}

pub async fn remove_room(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let mut tx = app.db.begin().await?;
    // A class with students would come back at once, so it stays.
    let gone: Option<String> = sqlx::query_scalar("delete from inv_rooms r where id = $1
            and not exists(select 1 from profiles p where p.role = 'student' and p.cls = r.name) returning name")
        .bind(id).fetch_optional(&mut *tx).await?;
    let gone = gone.ok_or(ApiError::bad("A class with students cannot be removed"))?;
    log(&mut tx, user.id, format!("Removed room {gone}")).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Item { id: Option<Uuid>, name: String, seats: i32, per_class: i32, service_days: i32 }

/// Adds an item, or changes the rules of one when `id` is given.
pub async fn save_item(State(app): State<App>, user: User, Json(i): Json<Item>) -> Result<StatusCode> {
    admin(&user)?;
    let label = name(&i.name, 30)?;
    let (seats, per, days) = (range(i.seats, 0, 20)?, range(i.per_class, 0, 500)?, range(i.service_days, 0, 1825)?);
    let mut tx = app.db.begin().await?;
    let done = sqlx::query(if i.id.is_some() {
            "update inv_items set name = $1, seats = $2, per_class = $3, service_days = $4 where id = $5 and not archived"
        } else {
            "insert into inv_items (name, seats, per_class, service_days) select $1, $2, $3, $4 where $5::uuid is null"
        }).bind(&label).bind(seats).bind(per).bind(days).bind(i.id).execute(&mut *tx).await.map_err(taken)?;
    if done.rows_affected() == 0 { return Err(ApiError::missing()); }
    log(&mut tx, user.id, format!("Saved item {label}")).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn remove_item(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let mut tx = app.db.begin().await?;
    let gone: Option<String> = sqlx::query_scalar("update inv_items set archived = true where id = $1 and not archived returning name")
        .bind(id).fetch_optional(&mut *tx).await?;
    log(&mut tx, user.id, format!("Removed item {}", gone.ok_or(ApiError::missing())?)).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Count { total: i32, damaged: i32, serviced_on: Option<NaiveDate> }

pub async fn set_stock(State(app): State<App>, user: User, Path((room, item)): Path<(Uuid, Uuid)>, Json(c): Json<Count>) -> Result<StatusCode> {
    admin(&user)?;
    let total = range(c.total, 0, 10000)?;
    let damaged = range(c.damaged, 0, total)?;
    let mut tx = app.db.begin().await?;
    let names: Option<(String, String)> = sqlx::query_as("select r.name, i.name from inv_rooms r, inv_items i where r.id = $1 and i.id = $2 and not i.archived")
        .bind(room).bind(item).fetch_optional(&mut *tx).await?;
    let (r, i) = names.ok_or(ApiError::missing())?;
    sqlx::query("insert into inv_stock (room_id, item_id, total, damaged, serviced_on) values ($1, $2, $3, $4, $5)
            on conflict (room_id, item_id) do update set total = $3, damaged = $4, serviced_on = $5")
        .bind(room).bind(item).bind(total).bind(damaged).bind(c.serviced_on).execute(&mut *tx).await?;
    log(&mut tx, user.id, format!("{r}: {i} set to {total}, {damaged} damaged")).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Task { room_id: Uuid, item_id: Option<Uuid>, kind: String, title: String, qty: i32, priority: String }

pub async fn add_task(State(app): State<App>, user: User, Json(t): Json<Task>) -> Result<StatusCode> {
    user.allow(&STAFF)?;
    if !["repair", "buy", "service", "other"].contains(&t.kind.as_str()) { return Err(ApiError::bad("Choose the kind of work")); }
    if !["Low", "Normal", "Urgent"].contains(&t.priority.as_str()) { return Err(ApiError::bad("Choose how urgent it is")); }
    // Ordering and servicing are office work; the app hiding the buttons is not enough.
    if user.role != "admin" && !["repair", "other"].contains(&t.kind.as_str()) { return Err(ApiError(StatusCode::FORBIDDEN, "Only the office can do this")); }
    let title = name(&t.title, 80)?;
    let qty = range(t.qty, 1, 1000)?;
    let mut tx = app.db.begin().await?;
    let room: Option<String> = sqlx::query_scalar("select name from inv_rooms where id = $1
            and ($2 or name in (select cls from class_incharge where teacher_id = $3))")
        .bind(t.room_id).bind(user.role == "admin").bind(user.id).fetch_optional(&mut *tx).await?;
    let room = room.ok_or(ApiError(StatusCode::FORBIDDEN, "Not your class"))?;
    // The same open work is not listed twice.
    let added = sqlx::query("insert into inv_tasks (room_id, item_id, kind, title, qty, priority, created_by)
            select $1, $2, $3, $4, $5, $6, $7 where not exists(select 1 from inv_tasks
            where room_id = $1 and title = $4 and status <> 'Done')")
        .bind(t.room_id).bind(t.item_id).bind(&t.kind).bind(&title).bind(qty).bind(&t.priority).bind(user.id)
        .execute(&mut *tx).await?;
    if added.rows_affected() == 0 { return Err(ApiError::bad("This is already on the list")); }
    // A reported fault shows in the room's damaged count.
    if t.kind == "repair" {
        sqlx::query("update inv_stock set damaged = least(total, greatest(damaged, (select coalesce(sum(qty), 0)::int from inv_tasks
                where room_id = $1 and item_id = $2 and kind = 'repair' and status <> 'Done'))) where room_id = $1 and item_id = $2")
            .bind(t.room_id).bind(t.item_id).execute(&mut *tx).await?;
    }
    log(&mut tx, user.id, format!("{room}: {title}")).await?;
    tx.commit().await?;
    Ok(StatusCode::CREATED)
}

#[derive(Deserialize)]
pub struct Change { status: String, #[serde(default)] cost: i32 }

/// Moves work forward. Done updates the counts and books the cost as a Repairs expense.
pub async fn move_task(State(app): State<App>, user: User, Path(id): Path<Uuid>, Json(c): Json<Change>) -> Result<StatusCode> {
    admin(&user)?;
    if !["Open", "Working", "Done"].contains(&c.status.as_str()) { return Err(ApiError::bad("Unknown status")); }
    let cost = range(c.cost, 0, 100_000_000)?;
    let mut tx = app.db.begin().await?;
    let row: Option<(Uuid, Option<Uuid>, String, String, i32)> = sqlx::query_as(
            "update inv_tasks set status = $2, cost = $3, done_at = case when $2 = 'Done' then now() end
             where id = $1 and status <> 'Done' returning room_id, item_id, kind, title, qty")
        .bind(id).bind(&c.status).bind(cost).fetch_optional(&mut *tx).await?;
    let (room, item, kind, title, qty) = row.ok_or(ApiError(StatusCode::CONFLICT, "Already finished"))?;
    if c.status == "Done" {
        if let Some(item) = item {
            let sql = match kind.as_str() {
                "repair" => Some("update inv_stock set damaged = greatest(0, damaged - $3) where room_id = $1 and item_id = $2"),
                "buy" => Some("insert into inv_stock (room_id, item_id, total) values ($1, $2, $3)
                    on conflict (room_id, item_id) do update set total = least(10000, inv_stock.total + $3)"),
                "service" => Some("update inv_stock set serviced_on = (now() at time zone $4)::date where room_id = $1 and item_id = $2 and $3 > 0"),
                _ => None,
            };
            if let Some(sql) = sql {
                let q = sqlx::query(sql).bind(room).bind(item).bind(qty);
                let q = if kind == "service" { q.bind(&app.timezone) } else { q };
                q.execute(&mut *tx).await?;
            }
        }
        if cost > 0 {
            sqlx::query("insert into payments (kind, amount, title, category_id, request_id, created_by, paid_on)
                    values ('expense', $1, $2, (select id from expense_categories where lower(name) = 'repairs' and not archived), $3, $4, (now() at time zone $5)::date)
                    on conflict do nothing")
                .bind(cost).bind(&title).bind(id).bind(user.id).bind(&app.timezone).execute(&mut *tx).await?;
        }
    }
    log(&mut tx, user.id, format!("{title}: {}", c.status)).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn remove_task(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    admin(&user)?;
    let mut tx = app.db.begin().await?;
    let gone: Option<String> = sqlx::query_scalar("delete from inv_tasks where id = $1 returning title").bind(id).fetch_optional(&mut *tx).await?;
    log(&mut tx, user.id, format!("Deleted work: {}", gone.ok_or(ApiError::missing())?)).await?;
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}
