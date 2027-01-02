//! Exam seating. The datesheet says which classes sit on a day; their students are spread over classroom
//! benches (counted in Inventory) so that nobody shares a bench with a classmate. Each day is mixed differently.
//! The office approves, and the seats are shown to students and teachers from the day before.
use std::{collections::{BTreeMap, VecDeque}, time::Duration};

use axum::{extract::{Path, Query, State}, http::StatusCode, Json};
use chrono::{NaiveDate, NaiveTime};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{auth::User, cover::school_today, error::{ApiError, Result}, App};

const COLUMNS: usize = 3;
const RELEASE_HOUR: i32 = 8;

#[derive(Clone)]
pub struct Room { pub name: String, pub benches: usize, pub per: usize }
pub struct Seat<T> { pub student: T, pub room: usize, pub bench: usize, pub side: usize }

/// Fills each bench from the classes with the most students still waiting, one from each.
/// This seats everyone whenever the benches number at least max(largest class, students / places).
pub fn arrange<T>(mut classes: Vec<VecDeque<T>>, rooms: &[Room], turn: usize) -> (Vec<Seat<T>>, usize) {
    let mut seats = Vec::new();
    if !classes.is_empty() {
        let by = turn % classes.len();
        classes.rotate_left(by);
    }
    for (r, room) in rooms.iter().enumerate() {
        // The class on each side of the benches already placed, to keep front and back different.
        let mut placed: Vec<Vec<Option<usize>>> = Vec::new();
        for bench in 0..room.benches {
            let mut order: Vec<usize> = (0..classes.len()).filter(|&c| !classes[c].is_empty()).collect();
            if order.is_empty() { break; }
            order.sort_by_key(|&c| std::cmp::Reverse(classes[c].len())); // stable, so ties follow the day's turn
            order.truncate(room.per);
            let mut sides: Vec<Option<usize>> = order.into_iter().map(Some).collect();
            sides.resize(room.per, None);
            // Pick the rotation that repeats the fewest classes from the bench in front and the one beside.
            let front = bench.checked_sub(COLUMNS).map(|i| &placed[i]);
            let beside = (bench % COLUMNS > 0).then(|| &placed[bench - 1]);
            let clashes = |s: &[Option<usize>]| {
                front.map_or(0, |f| s.iter().zip(f).filter(|(a, b)| a.is_some() && a == b).count())
                    + beside.map_or(0, |b| usize::from(s[0].is_some() && s[0] == b[room.per - 1]))
            };
            let first = (turn / 2 + bench / COLUMNS + bench % COLUMNS) % room.per;
            let best = (0..room.per).map(|k| { let mut s = sides.clone(); s.rotate_left((first + k) % room.per); s })
                .min_by_key(|s| clashes(s)).expect("a bench has places");
            for (side, class) in best.iter().enumerate() {
                if let Some(student) = class.and_then(|c| classes[c].pop_front()) { seats.push(Seat { student, room: r, bench, side }); }
            }
            placed.push(best);
        }
    }
    let left = classes.iter().map(VecDeque::len).sum();
    (seats, left)
}

/// Classrooms and their usable benches, biggest first, so fewer rooms need a teacher.
async fn rooms(app: &App) -> sqlx::Result<Vec<Room>> {
    let found: Vec<(String, i64, i32)> = sqlx::query_as("select r.name, sum(s.total - s.damaged)::bigint, max(i.seats)
          from inv_rooms r join inv_stock s on s.room_id = r.id join inv_items i on i.id = s.item_id
          where r.kind = 'class' and i.seats > 0 and not i.archived group by r.name
          having sum(s.total - s.damaged) > 0 order by 2 desc, r.name").fetch_all(&app.db).await?;
    // More than two to a bench is too close for an exam.
    Ok(found.into_iter().map(|(name, n, per)| Room { name, benches: n as usize, per: (per as usize).clamp(1, 2) }).collect())
}

pub async fn overview(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&["admin"])?;
    let today = school_today(&app).await?;
    let sql = r#"select json_build_object(
      'students', (select count(*) from profiles where role = 'student'),
      'classes', coalesce((select json_agg(c order by length(c), c) from (select distinct cls as c from profiles where role = 'student' and cls <> '') x), '[]'),
      'papers', coalesce((select json_agg(x) from (select on_date as date, cls, subject, to_char(starts, 'HH24:MI') as start,
            (select count(*) from profiles p where p.role = 'student' and p.cls = e.cls) as students
          from exam_papers e where on_date >= $1 order by on_date, length(cls), cls) x), '[]'),
      'days', coalesce((select json_agg(x) from (select d.on_date as date, d.approved, d.released_at is not null as released, d.unplaced,
            count(s.student_id) as seated, count(distinct s.room) as rooms,
            count(distinct s.room) - (select count(*) from exam_duties u where u.on_date = d.on_date) as no_teacher
          from exam_days d left join exam_seats s on s.on_date = d.on_date where d.on_date >= $1 group by d.on_date order by d.on_date) x), '[]'))"#;
    let mut body: Value = sqlx::query_scalar(sql).bind(today).fetch_one(&app.db).await?;
    body["rooms"] = rooms(&app).await?.iter().map(|r| json!({ "name": r.name, "benches": r.benches, "per": r.per })).collect();
    Ok(Json(body))
}

#[derive(Deserialize)]
pub struct Paper { date: NaiveDate, cls: String, subject: String, #[serde(default)] start: String }
#[derive(Deserialize)]
pub struct Datesheet { papers: Vec<Paper> }

/// Adds or changes papers. A changed day loses its seating, which must be made and approved again.
pub async fn upload(State(app): State<App>, user: User, Json(d): Json<Datesheet>) -> Result<StatusCode> {
    user.allow(&["admin"])?;
    if d.papers.is_empty() || d.papers.len() > 600 { return Err(ApiError::bad("Add between 1 and 600 papers")); }
    let today = school_today(&app).await?;
    let classes: Vec<String> = sqlx::query_scalar("select distinct cls from profiles where role = 'student'").fetch_all(&app.db).await?;
    let mut tx = app.db.begin().await?;
    for p in &d.papers {
        let subject = p.subject.trim();
        if p.date < today { return Err(ApiError::bad("The datesheet has a past date")); }
        if !classes.contains(&p.cls) { return Err(ApiError::bad("The datesheet names a class with no students")); }
        if subject.is_empty() || subject.chars().count() > 40 { return Err(ApiError::bad("Check the subject names")); }
        let start = if p.start.is_empty() { "09:00" } else { &p.start };
        let start = NaiveTime::parse_from_str(start, "%H:%M").map_err(|_| ApiError::bad("Write the time as 09:00"))?;
        sqlx::query("insert into exam_papers (on_date, cls, subject, starts) values ($1, $2, $3, $4)
                on conflict (on_date, cls) do update set subject = excluded.subject, starts = excluded.starts")
            .bind(p.date).bind(&p.cls).bind(subject).bind(start).execute(&mut *tx).await?;
        sqlx::query("delete from exam_days where on_date = $1").bind(p.date).execute(&mut *tx).await?;
    }
    tx.commit().await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct Which { date: NaiveDate, cls: String }

pub async fn remove_paper(State(app): State<App>, user: User, Query(w): Query<Which>) -> Result<StatusCode> {
    user.allow(&["admin"])?;
    sqlx::query("delete from exam_papers where on_date = $1 and cls = $2").bind(w.date).bind(&w.cls).execute(&app.db).await?;
    sqlx::query("delete from exam_days where on_date = $1").bind(w.date).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Gives every room without a teacher one who is not on leave, sharing the duty out.
pub async fn give_duties(app: &App, date: NaiveDate) -> sqlx::Result<()> {
    let new: Vec<Uuid> = sqlx::query_scalar("with empty as (
            select room, row_number() over (order by room) as n from (select distinct room from exam_seats where on_date = $1) s
            where not exists (select 1 from exam_duties d where d.on_date = $1 and d.room = s.room)),
          free as (
            select p.id, row_number() over (order by (select count(*) from exam_duties d where d.teacher_id = p.id), md5(p.id::text || $1::text)) as n
            from profiles p where p.role = 'teacher'
              and not exists (select 1 from teacher_leaves l where l.teacher_id = p.id and $1 between l.from_date and l.to_date)
              and not exists (select 1 from exam_duties d where d.teacher_id = p.id and d.on_date = $1))
          insert into exam_duties (on_date, room, teacher_id) select $1, empty.room, free.id from empty join free using (n)
          returning teacher_id")
        .bind(date).fetch_all(&app.db).await?;
    // After the seating has gone out, a stand-in has to be told.
    let out: bool = sqlx::query_scalar("select exists(select 1 from exam_days where on_date = $1 and released_at is not null)")
        .bind(date).fetch_one(&app.db).await?;
    if out && !new.is_empty() {
        app.tell(&new, "exam", &format!("You have exam duty on {}", date.format("%-d %b")), "/teacher/duties").await?;
    }
    Ok(())
}

async fn generate_day(app: &App, date: NaiveDate, rooms: &[Room]) -> Result<()> {
    // Shuffled differently each day, so neighbours change from paper to paper.
    let students: Vec<(Uuid, String)> = sqlx::query_as("select p.id, p.cls from profiles p join exam_papers e on e.cls = p.cls and e.on_date = $1
          where p.role = 'student' order by md5(p.id::text || $1::text)").bind(date).fetch_all(&app.db).await?;
    let mut classes: BTreeMap<String, VecDeque<Uuid>> = BTreeMap::new();
    for (id, cls) in students { classes.entry(cls).or_default().push_back(id); }
    let turn = usize::try_from(chrono::Datelike::num_days_from_ce(&date)).unwrap_or(0);
    let (seats, left) = arrange(classes.into_values().collect(), rooms, turn);

    let mut tx = app.db.begin().await?;
    sqlx::query("delete from exam_days where on_date = $1").bind(date).execute(&mut *tx).await?;
    sqlx::query("insert into exam_days (on_date, unplaced) values ($1, $2)").bind(date).bind(left as i32).execute(&mut *tx).await?;
    sqlx::query("insert into exam_seats (on_date, student_id, room, bench, side, per_bench, benches)
          select $1, * from unnest($2::uuid[], $3::text[], $4::int[], $5::int[], $6::int[], $7::int[])")
        .bind(date)
        .bind(seats.iter().map(|s| s.student).collect::<Vec<_>>())
        .bind(seats.iter().map(|s| rooms[s.room].name.clone()).collect::<Vec<_>>())
        .bind(seats.iter().map(|s| s.bench as i32).collect::<Vec<_>>())
        .bind(seats.iter().map(|s| s.side as i32).collect::<Vec<_>>())
        .bind(seats.iter().map(|s| rooms[s.room].per as i32).collect::<Vec<_>>())
        .bind(seats.iter().map(|s| rooms[s.room].benches as i32).collect::<Vec<_>>())
        .execute(&mut *tx).await?;
    tx.commit().await?;
    give_duties(app, date).await?;
    Ok(())
}

/// Makes seating for every upcoming exam day that is not yet approved.
pub async fn generate(State(app): State<App>, user: User) -> Result<StatusCode> {
    user.allow(&["admin"])?;
    let rooms = rooms(&app).await?;
    if rooms.is_empty() { return Err(ApiError::bad("Count the benches of each classroom in Inventory first")); }
    let dates: Vec<NaiveDate> = sqlx::query_scalar("select distinct on_date from exam_papers p where on_date >= $1
            and not exists (select 1 from exam_days d where d.on_date = p.on_date and d.approved) order by on_date")
        .bind(school_today(&app).await?).fetch_all(&app.db).await?;
    if dates.is_empty() { return Err(ApiError::bad("There is nothing new to seat")); }
    for date in dates { generate_day(&app, date, &rooms).await?; }
    Ok(StatusCode::CREATED)
}

/// Approves every day where everyone has a seat and every room a teacher.
pub async fn approve(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.allow(&["admin"])?;
    let today = school_today(&app).await?;
    let open: Vec<NaiveDate> = sqlx::query_scalar("select on_date from exam_days where on_date >= $1 and not approved order by on_date")
        .bind(today).fetch_all(&app.db).await?;
    for &date in &open { give_duties(&app, date).await?; }
    let approved = sqlx::query("update exam_days d set approved = true where on_date >= $1 and not approved and unplaced = 0
            and (select count(distinct room) from exam_seats s where s.on_date = d.on_date)
              = (select count(*) from exam_duties u where u.on_date = d.on_date)")
        .bind(today).execute(&app.db).await?.rows_affected();
    release(&app).await?;
    Ok(Json(json!({ "approved": approved, "held": open.len() as u64 - approved })))
}

/// Publishes approved days from the day before, and tells everyone concerned once.
async fn release(app: &App) -> sqlx::Result<()> {
    let due: Vec<NaiveDate> = sqlx::query_scalar("update exam_days set released_at = now()
            where approved and released_at is null
              and on_date >= (now() at time zone $1)::date
              and (on_date = (now() at time zone $1)::date
                or (on_date = (now() at time zone $1)::date + 1 and extract(hour from now() at time zone $1) >= $2))
            returning on_date").bind(&app.timezone).bind(RELEASE_HOUR).fetch_all(&app.db).await?;
    for date in due {
        let day = date.format("%-d %b");
        let students: Vec<Uuid> = sqlx::query_scalar("select student_id from exam_seats where on_date = $1").bind(date).fetch_all(&app.db).await?;
        app.tell(&students, "exam", &format!("Your exam seat for {day} is ready"), "/exams").await?;
        let teachers: Vec<Uuid> = sqlx::query_scalar("select id from profiles where role = 'teacher'").fetch_all(&app.db).await?;
        app.tell(&teachers, "exam", &format!("Exam seating and duties for {day} are ready"), "/teacher/duties").await?;
    }
    Ok(())
}

pub async fn run_release(app: App) {
    let mut tick = tokio::time::interval(Duration::from_secs(300));
    loop {
        tick.tick().await;
        if let Err(e) = release(&app).await { tracing::warn!("exam seating not released: {e}"); }
    }
}

/// The whole plan of a day, room by room. Teachers see it once released.
pub async fn day(State(app): State<App>, user: User, Path(date): Path<NaiveDate>) -> Result<Json<Value>> {
    user.allow(&["teacher", "admin"])?;
    let sql = r#"select coalesce(json_agg(r order by r.room), '[]') from (
        select s.room, max(s.per_bench) as per, max(s.benches) as benches,
          (select p.name from exam_duties d join profiles p on p.id = d.teacher_id where d.on_date = $1 and d.room = s.room) as teacher,
          json_agg(json_build_object('bench', s.bench, 'side', s.side, 'name', p.name, 'roll', p.roll, 'cls', p.cls) order by s.bench, s.side) as seats
        from exam_seats s join profiles p on p.id = s.student_id join exam_days e on e.on_date = s.on_date
        where s.on_date = $1 and ($2 or e.released_at is not null) group by s.room) r"#;
    let rooms: Value = sqlx::query_scalar(sql).bind(date).bind(user.role == "admin").fetch_one(&app.db).await?;
    Ok(Json(json!({ "date": date, "columns": COLUMNS, "rooms": rooms })))
}

/// A student's datesheet, with their own seat once released. Other seats show only class and roll number, never a name.
pub async fn mine(State(app): State<App>, user: User) -> Result<Json<Value>> {
    user.student()?;
    let sql = r#"with t as (select (now() at time zone $3)::date as today) select coalesce(json_agg(x), '[]') from (
        select e.on_date as date, e.subject, to_char(e.starts, 'HH24:MI') as start,
          (select json_build_object('room', s.room, 'bench', s.bench, 'side', s.side, 'per', s.per_bench, 'benches', s.benches,
              'teacher', (select p.name from exam_duties u join profiles p on p.id = u.teacher_id where u.on_date = s.on_date and u.room = s.room),
              'others', (select json_agg(json_build_object('bench', o.bench, 'side', o.side, 'cls', p.cls, 'roll', p.roll))
                  from exam_seats o join profiles p on p.id = o.student_id where o.on_date = s.on_date and o.room = s.room))
            from exam_seats s join exam_days d on d.on_date = s.on_date and d.released_at is not null
            where s.on_date = e.on_date and s.student_id = $1) as seat
        from exam_papers e, t where e.cls = $2 and e.on_date >= today order by e.on_date) x"#;
    let papers: Value = sqlx::query_scalar(sql).bind(user.id).bind(&user.cls).bind(&app.timezone).fetch_one(&app.db).await?;
    Ok(Json(json!({ "columns": COLUMNS, "papers": papers })))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn classes(sizes: &[usize]) -> Vec<VecDeque<(usize, usize)>> {
        sizes.iter().enumerate().map(|(c, &n)| (0..n).map(|i| (c, i)).collect()).collect()
    }

    #[test]
    fn nobody_shares_a_bench_with_a_classmate() {
        for sizes in [&[30, 30][..], &[40, 25, 15], &[7, 3, 3, 2, 1], &[45, 44, 1]] {
            let total: usize = sizes.iter().sum();
            let benches = (*sizes.iter().max().unwrap()).max(total.div_ceil(2));
            let rooms = [Room { name: "A".into(), benches: benches / 2, per: 2 }, Room { name: "B".into(), benches: benches - benches / 2, per: 2 }];
            for turn in 0..5 {
                let (seats, left) = arrange(classes(sizes), &rooms, turn);
                assert_eq!((seats.len(), left), (total, 0), "{sizes:?}");
                for a in &seats {
                    assert!(!seats.iter().any(|b| a.room == b.room && a.bench == b.bench && a.side != b.side && a.student.0 == b.student.0), "{sizes:?}");
                }
            }
        }
    }

    #[test]
    fn says_who_has_no_seat() {
        let rooms = [Room { name: "A".into(), benches: 4, per: 2 }];
        assert_eq!(arrange(classes(&[6]), &rooms, 0).1, 2);   // one class alone: one to a bench
        assert_eq!(arrange(classes(&[6, 6]), &rooms, 0).1, 4); // 8 places for 12
    }

    #[test]
    fn two_classes_make_a_checkerboard_and_days_differ() {
        let rooms = [Room { name: "A".into(), benches: 12, per: 2 }];
        let plan = |turn| { let mut s = arrange(classes(&[12, 12]), &rooms, turn).0; s.sort_by_key(|s| (s.bench, s.side)); s.iter().map(|s| s.student.0).collect::<Vec<_>>() };
        let a = plan(0);
        for i in 2 * COLUMNS..a.len() { assert_ne!(a[i], a[i - 2 * COLUMNS], "same class in front"); }
        assert_ne!(a, plan(1));
    }
}
