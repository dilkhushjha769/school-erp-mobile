//! A student says which bus trips they will not take; staff see the list.
use axum::{extract::State, http::StatusCode, Json};
use chrono::NaiveDate;
use serde::Deserialize;
use serde_json::Value;

use crate::{auth::User, error::{ApiError, Result}, App};

/// My skipped trips from today on.
pub async fn mine(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.student()?;
    let sql = "select coalesce(json_agg(s order by s.on_date, s.trip), '[]') from (select on_date, trip from bus_skips
        where student_id = $1 and on_date >= (now() at time zone $2)::date) s";
    Ok(Json(sqlx::query_scalar(sql).bind(user.id).bind(&app.timezone).fetch_one(&app.db).await?))
}

#[derive(Deserialize)]
pub struct Trip { on_date: NaiveDate, trip: String, riding: bool }

pub async fn set(State(app): State<App>, user: User, Json(t): Json<Trip>) -> Result<StatusCode> {
    user.student()?;
    if t.trip != "morning" && t.trip != "afternoon" { return Err(ApiError::bad("Unknown trip")); }
    let soon: bool = sqlx::query_scalar("select $1 between (now() at time zone $2)::date and (now() at time zone $2)::date + 7")
        .bind(t.on_date).bind(&app.timezone).fetch_one(&app.db).await?;
    if !soon { return Err(ApiError::bad("Choose a day in the next week")); }
    let sql = if t.riding {
        "delete from bus_skips where student_id = $1 and on_date = $2 and trip = $3"
    } else {
        "insert into bus_skips (student_id, on_date, trip) values ($1, $2, $3) on conflict do nothing"
    };
    sqlx::query(sql).bind(user.id).bind(t.on_date).bind(t.trip).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Who is not on the bus: every student for an admin, own classes for a teacher.
pub async fn skips(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&["teacher", "admin"])?;
    let sql = "select coalesce(json_agg(x order by x.on_date, x.trip, x.student), '[]') from (
        select s.student_id, p.name as student, p.cls, p.route, s.on_date, s.trip from bus_skips s join profiles p on p.id = s.student_id
        where s.on_date >= (now() at time zone $3)::date
          and ($1 or exists(select 1 from class_incharge i where i.teacher_id = $2 and i.cls = p.cls))) x";
    Ok(Json(sqlx::query_scalar(sql).bind(user.role == "admin").bind(user.id).bind(&app.timezone).fetch_one(&app.db).await?))
}
