//! Teacher leave and substitute lectures. The suggestion is a plain score, so every choice can be explained:
//! only teachers free for the whole lecture, then those who already teach the class, then the subject,
//! then whoever has the lighter day and has covered less lately.
use axum::{extract::{Path, Query, State}, http::StatusCode, Json};
use chrono::{Datelike, NaiveDate, NaiveTime};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::User, error::{ApiError, Result}, push::Message, App};

const SUBJECT_NAMES: [(&str, &str); 17] = [("math", "Maths"), ("sci", "Science"), ("eng", "English"), ("sst", "Social studies"), ("comp", "Computer"), ("pun", "Punjabi"),
    ("hin", "Hindi"), ("evs", "EVS"), ("san", "Sanskrit"), ("phy", "Physics"), ("chem", "Chemistry"), ("bio", "Biology"), ("acc", "Accounts"),
    ("bst", "Business studies"), ("eco", "Economics"), ("art", "Art"), ("pe", "Games")];
fn subject_name(id: &str) -> &str { SUBJECT_NAMES.iter().find(|s| s.0 == id).map_or(id, |s| s.1) }

pub async fn school_today(app: &App) -> sqlx::Result<NaiveDate> {
    sqlx::query_scalar("select (now() at time zone $1)::date").bind(&app.timezone).fetch_one(&app.db).await
}

#[derive(sqlx::FromRow, Clone)]
struct Period { teacher_id: Uuid, starts: NaiveTime, ends: NaiveTime, subject: String, cls: String, room: String }

#[derive(Default)]
struct Teacher { id: Uuid, name: String, classes: Vec<String>, subjects: Vec<String>, both: Vec<(String, String)>, lessons: Vec<(NaiveTime, NaiveTime)>, covering: Vec<(NaiveTime, NaiveTime)>, recent: i64, away: bool }

fn overlaps(list: &[(NaiveTime, NaiveTime)], from: NaiveTime, to: NaiveTime) -> bool { list.iter().any(|&(a, b)| a < to && from < b) }

/// `None` when the teacher cannot take this lecture.
fn score(t: &Teacher, p: &Period) -> Option<(i64, Vec<&'static str>)> {
    if t.away || t.id == p.teacher_id || overlaps(&t.lessons, p.starts, p.ends) || overlaps(&t.covering, p.starts, p.ends) { return None; }
    let (mut points, mut why) = (100, vec!["Free now"]);
    if t.classes.contains(&p.cls) { points += 50; why.push("Teaches this class"); }
    if t.subjects.contains(&p.subject) { points += 30; why.push("Same subject"); }
    if t.both.iter().any(|(c, s)| *c == p.cls && *s == p.subject) { points += 20; }
    let busy = (t.lessons.len() + t.covering.len()) as i64;
    if busy <= 2 { why.push("Light day"); }
    points -= 3 * busy + 5 * t.recent;
    Some((points, why))
}

/// Who teaches what and when: the class timetables, plus older hand-entered periods nothing newer covers.
/// Same rule as the teacher's own timetable in staff.rs.
const WEEK: &str = "with week as (select teacher_id, day, starts, ends, subject, cls, room from class_timetable where teacher_id is not null
    union all select o.teacher_id, o.day, o.starts, o.ends, o.subject, o.cls, o.room from teacher_timetable o where not exists(
      select 1 from class_timetable n where n.teacher_id = o.teacher_id and n.day = o.day and n.starts < o.ends and o.starts < n.ends))";

/// Everything needed to judge one date.
async fn teachers_on(app: &App, date: NaiveDate) -> Result<(Vec<Teacher>, Vec<Period>)> {
    let day = date.weekday().number_from_monday() as i16;
    let names: Vec<(Uuid, String, bool, i64)> = sqlx::query_as("select p.id, p.name,
            exists(select 1 from teacher_leaves l where l.teacher_id = p.id and $1 between l.from_date and l.to_date),
            (select count(*) from substitutions s where s.substitute_id = p.id and s.on_date between $1 - 30 and $1 - 1)
          from profiles p where p.role = 'teacher' order by p.name").bind(date).fetch_all(&app.db).await?;
    let links: Vec<(Uuid, String, String)> = sqlx::query_as(&format!("{WEEK}
          select teacher_id, cls, subject from class_teaching
          union select teacher_id, cls, subject from week where subject <> 'brk'
          union select teacher_id, cls, '' from class_incharge")).fetch_all(&app.db).await?;
    let periods: Vec<Period> = sqlx::query_as(&format!("{WEEK}
          select teacher_id, starts, ends, subject, cls, room from week where day = $1 and subject <> 'brk' order by starts, cls"))
        .bind(day).fetch_all(&app.db).await?;
    let covers: Vec<(Uuid, NaiveTime, NaiveTime)> = sqlx::query_as("select substitute_id, starts, ends from substitutions where on_date = $1")
        .bind(date).fetch_all(&app.db).await?;
    let teachers = names.into_iter().map(|(id, name, away, recent)| {
        let mine = links.iter().filter(|l| l.0 == id);
        Teacher {
            id, name, away, recent,
            classes: mine.clone().map(|l| l.1.clone()).collect(),
            subjects: mine.clone().map(|l| l.2.clone()).collect(),
            both: mine.map(|l| (l.1.clone(), l.2.clone())).collect(),
            lessons: periods.iter().filter(|p| p.teacher_id == id).map(|p| (p.starts, p.ends)).collect(),
            covering: covers.iter().filter(|c| c.0 == id).map(|c| (c.1, c.2)).collect(),
        }
    }).collect();
    Ok((teachers, periods))
}

#[derive(Deserialize)]
pub struct Day { date: Option<NaiveDate> }

/// The lectures left open on one date, each with the best free teachers.
pub async fn board(State(app): State<App>, user: User, Query(q): Query<Day>) -> Result<Json<Value>> {
    user.allow(&["admin"])?;
    let today = school_today(&app).await?;
    let date = q.date.unwrap_or(today);
    let (teachers, periods) = teachers_on(&app, date).await?;
    let assigned: Vec<(Uuid, NaiveTime, Uuid)> = sqlx::query_as("select absent_id, starts, substitute_id from substitutions where on_date = $1")
        .bind(date).fetch_all(&app.db).await?;
    let name = |id: Uuid| teachers.iter().find(|t| t.id == id).map_or("", |t| t.name.as_str());
    // The day's periods, so each suggestion can show when that teacher is busy.
    let mut slots: Vec<(NaiveTime, NaiveTime)> = periods.iter().map(|p| (p.starts, p.ends)).collect();
    slots.sort();
    slots.dedup_by_key(|s| s.0);
    let strip = |t: &Teacher, p: &Period| -> Vec<&str> {
        slots.iter().map(|&(a, b)| if a == p.starts { "this" } else if overlaps(&t.covering, a, b) { "cover" } else if overlaps(&t.lessons, a, b) { "busy" } else { "free" }).collect()
    };
    let lectures: Vec<Value> = periods.iter().filter(|p| teachers.iter().any(|t| t.id == p.teacher_id && t.away)).map(|p| {
        let taken = assigned.iter().find(|a| a.0 == p.teacher_id && a.1 == p.starts);
        let mut ranked: Vec<_> = teachers.iter().filter_map(|t| score(t, p).map(|(points, why)| (points, why, t))).collect();
        ranked.sort_by(|a, b| b.0.cmp(&a.0).then_with(|| a.2.name.cmp(&b.2.name)));
        json!({
            "absent_id": p.teacher_id, "absent": name(p.teacher_id), "start": p.starts.format("%H:%M").to_string(),
            "end": p.ends.format("%H:%M").to_string(), "subject": p.subject, "cls": p.cls, "room": p.room,
            "assigned": taken.map(|a| json!({ "id": a.2, "name": name(a.2) })),
            "suggestions": ranked.iter().take(8).map(|(points, why, t)| json!({ "id": t.id, "name": t.name, "score": points, "why": why, "day": strip(t, p) })).collect::<Vec<_>>(),
        })
    }).collect();
    let away: Vec<Value> = teachers.iter().filter(|t| t.away).map(|t| json!({ "id": t.id, "name": t.name })).collect();
    let all: Vec<Value> = teachers.iter().map(|t| json!({ "id": t.id, "name": t.name })).collect();
    Ok(Json(json!({ "date": date, "away": away, "teachers": all, "lectures": lectures })))
}

#[derive(Deserialize)]
pub struct Assign { date: NaiveDate, absent_id: Uuid, start: String, substitute_id: Option<Uuid> }

/// Admin allows a teacher (or takes the lecture back with no `substitute_id`). The teacher is told.
pub async fn assign(State(app): State<App>, user: User, Json(a): Json<Assign>) -> Result<StatusCode> {
    user.allow(&["admin"])?;
    if a.date < school_today(&app).await? { return Err(ApiError::bad("That day has passed")); }
    let starts = NaiveTime::parse_from_str(&a.start, "%H:%M").map_err(|_| ApiError::bad("Unknown lecture"))?;
    let old: Option<(Uuid, String)> = sqlx::query_as("delete from substitutions where on_date = $1 and absent_id = $2 and starts = $3
            returning substitute_id, cls").bind(a.date).bind(a.absent_id).bind(starts).fetch_optional(&app.db).await?;
    let when = format!("{} at {}", a.date.format("%-d %b"), a.start);
    if let Some(new) = a.substitute_id {
        let (teachers, periods) = teachers_on(&app, a.date).await?;
        let period = periods.iter().find(|p| p.teacher_id == a.absent_id && p.starts == starts).ok_or(ApiError::missing())?;
        if !teachers.iter().any(|t| t.id == a.absent_id && t.away) { return Err(ApiError::bad("That teacher is not on leave")); }
        if !teachers.iter().any(|t| t.id == new && score(t, period).is_some()) { return Err(ApiError::bad("That teacher is not free then")); }
        // The unique key stops two taps from giving one teacher two lectures at once.
        let done = sqlx::query("insert into substitutions (on_date, starts, ends, absent_id, substitute_id, cls, subject, room)
                values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing")
            .bind(a.date).bind(starts).bind(period.ends).bind(a.absent_id).bind(new).bind(&period.cls).bind(&period.subject).bind(&period.room)
            .execute(&app.db).await?;
        if done.rows_affected() == 0 { return Err(ApiError(StatusCode::CONFLICT, "Already taken. Please look again.")); }
        app.tell(&[new], "cover", &format!("Extra lecture: {}, {}, {when}", period.cls, subject_name(&period.subject)), "/teacher/duties").await?;
    }
    if let Some((before, cls)) = old {
        if a.substitute_id != Some(before) {
            app.tell(&[before], "cover", &format!("Cancelled: your extra lecture for {cls}, {when}"), "/teacher/duties").await?;
        }
    }
    Ok(StatusCode::NO_CONTENT)
}

impl App {
    /// Saves a notice for each person and pushes it to their phones.
    pub async fn tell(&self, people: &[Uuid], kind: &str, title: &str, href: &str) -> sqlx::Result<()> {
        sqlx::query("insert into notices (student_id, type, title, href) select unnest($1::uuid[]), $2, $3, $4")
            .bind(people).bind(kind).bind(title).bind(href).execute(&self.db).await?;
        self.push(people.iter().map(|&student| Message { student, title: title.to_owned(), href: href.to_owned() }).collect());
        Ok(())
    }
}

#[derive(Deserialize)]
pub struct NewLeave { from: NaiveDate, to: NaiveDate, reason: String, teacher_id: Option<Uuid> }

/// A teacher marks their own leave; the office may do it for them.
pub async fn add_leave(State(app): State<App>, user: User, Json(l): Json<NewLeave>) -> Result<StatusCode> {
    user.allow(&["teacher", "admin"])?;
    let who = match l.teacher_id { Some(t) if user.role == "admin" => t, _ if user.role == "teacher" => user.id, _ => return Err(ApiError::bad("Choose a teacher")) };
    let today = school_today(&app).await?;
    if l.from < today || l.to < l.from || (l.to - l.from).num_days() > 60 || !["Sick", "Family", "Duty", "Other"].contains(&l.reason.as_str()) {
        return Err(ApiError::bad("Check the reason and dates"));
    }
    let name: String = sqlx::query_scalar("select name from profiles where id = $1 and role = 'teacher'")
        .bind(who).fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    let clash: bool = sqlx::query_scalar("select exists(select 1 from teacher_leaves where teacher_id = $1 and from_date <= $3 and to_date >= $2)")
        .bind(who).bind(l.from).bind(l.to).fetch_one(&app.db).await?;
    if clash { return Err(ApiError(StatusCode::CONFLICT, "Leave is already marked for these days")); }
    sqlx::query("insert into teacher_leaves (teacher_id, from_date, to_date, reason) values ($1, $2, $3, $4)")
        .bind(who).bind(l.from).bind(l.to).bind(&l.reason).execute(&app.db).await?;
    // Lectures this teacher had agreed to cover are open again.
    sqlx::query("delete from substitutions where substitute_id = $1 and on_date between $2 and $3").bind(who).bind(l.from).bind(l.to).execute(&app.db).await?;
    // Exam rooms they were watching go to another free teacher.
    let rooms: Vec<NaiveDate> = sqlx::query_scalar("delete from exam_duties where teacher_id = $1 and on_date between $2 and $3 returning on_date")
        .bind(who).bind(l.from).bind(l.to).fetch_all(&app.db).await?;
    for date in rooms { crate::exam::give_duties(&app, date).await?; }
    if user.role == "teacher" {
        let admins: Vec<Uuid> = sqlx::query_scalar("select id from profiles where role = 'admin'").fetch_all(&app.db).await?;
        app.tell(&admins, "cover", &format!("{name} is on leave from {}", l.from.format("%-d %b")), "/admin/academics").await?;
    }
    Ok(StatusCode::CREATED)
}

pub async fn remove_leave(State(app): State<App>, user: User, Path(id): Path<Uuid>) -> Result<StatusCode> {
    user.allow(&["teacher", "admin"])?;
    let today = school_today(&app).await?;
    let (who, from, to): (Uuid, NaiveDate, NaiveDate) = sqlx::query_as("delete from teacher_leaves where id = $1 and ($2 or teacher_id = $3)
            returning teacher_id, from_date, to_date").bind(id).bind(user.role == "admin").bind(user.id)
        .fetch_optional(&app.db).await?.ok_or(ApiError::missing())?;
    let gone: Vec<Uuid> = sqlx::query_scalar("delete from substitutions where absent_id = $1 and on_date between $2 and $3 returning substitute_id")
        .bind(who).bind(from.max(today)).bind(to).fetch_all(&app.db).await?;
    if !gone.is_empty() {
        app.tell(&gone, "cover", "Cancelled: an extra lecture is no longer needed", "/teacher/duties").await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

/// A teacher's own leave, extra lectures, exam duty and unread news.
pub async fn duties(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&["teacher", "admin"])?;
    let sql = r#"with t as (select (now() at time zone $2)::date as today) select json_build_object(
      'leaves', coalesce((select json_agg(x) from (select id, from_date, to_date, reason from teacher_leaves, t
          where teacher_id = $1 and to_date >= today order by from_date) x), '[]'),
      'covers', coalesce((select json_agg(x) from (select s.on_date, to_char(s.starts, 'HH24:MI') as start, to_char(s.ends, 'HH24:MI') as "end",
          s.cls, s.subject, s.room, p.name as absent from substitutions s join profiles p on p.id = s.absent_id, t
          where s.substitute_id = $1 and s.on_date >= today order by s.on_date, s.starts) x), '[]'),
      'exams', coalesce((select json_agg(x) from (select d.on_date, d.room from exam_duties d join exam_days e on e.on_date = d.on_date, t
          where d.teacher_id = $1 and d.on_date >= today and e.released_at is not null order by d.on_date) x), '[]'),
      'plans', coalesce((select json_agg(on_date order by on_date) from exam_days, t where released_at is not null and on_date >= today), '[]'),
      'news', coalesce((select json_agg(x) from (select id, title, href from notices
          where student_id = $1 and type in ('cover', 'exam') and not read order by created_at desc limit 10) x), '[]'))"#;
    Ok(Json(sqlx::query_scalar(sql).bind(user.id).bind(&app.timezone).fetch_one(&app.db).await?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ranking() {
        let at = |h, m| NaiveTime::from_hms_opt(h, m, 0).unwrap();
        let id = |n| Uuid::from_u128(n);
        let period = Period { teacher_id: id(1), starts: at(9, 0), ends: at(9, 45), subject: "math".into(), cls: "8 B".into(), room: String::new() };
        let teacher = |n, cls: &str, subject: &str| Teacher { id: id(n), classes: vec![cls.into()], subjects: vec![subject.into()], ..Default::default() };
        let points = |t: &Teacher| score(t, &period).map(|s| s.0);
        // Their own class beats the same subject elsewhere, which beats a stranger.
        assert!(points(&teacher(2, "8 B", "eng")) > points(&teacher(3, "7 A", "math")));
        assert!(points(&teacher(3, "7 A", "math")) > points(&teacher(4, "7 A", "eng")));
        // Busy for even part of the lecture, on leave, or the absent teacher: never suggested.
        let busy = Teacher { lessons: vec![(at(9, 30), at(10, 15))], ..teacher(5, "8 B", "math") };
        let away = Teacher { away: true, ..teacher(6, "8 B", "math") };
        assert_eq!((points(&busy), points(&away), points(&teacher(1, "8 B", "math"))), (None, None, None));
        // A lecture that only touches the end of another is fine.
        assert!(points(&Teacher { lessons: vec![(at(9, 45), at(10, 30))], ..teacher(7, "8 B", "math") }).is_some());
    }
}
