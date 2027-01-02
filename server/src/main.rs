mod admin;
mod attendance;
mod auth;
mod bus;
mod cover;
mod error;
mod exam;
mod faces;
mod files;
mod finance;
mod inventory;
mod library;
mod office;
mod push;
mod report;
mod staff;
mod student;

use std::{sync::Arc, time::Duration};

use axum::{extract::DefaultBodyLimit, http::StatusCode, routing::{delete, get, patch, post}, Router};
use sqlx::postgres::PgPoolOptions;
use tokio::sync::RwLock;
use tower_http::{compression::CompressionLayer, cors::CorsLayer, timeout::TimeoutLayer, trace::TraceLayer};

#[derive(Clone)]
pub struct App {
    db: sqlx::PgPool,
    http: reqwest::Client,
    supabase_url: String,
    secret_key: String,
    push_url: String,
    timezone: String,
    camera_key: Option<String>,
    live: Arc<RwLock<std::collections::HashMap<String, attendance::LiveAt>>>,
    gemini_key: Option<String>,
    gemini_model: String,
    gemini_url: String,
    keys: Arc<RwLock<auth::Keys>>,
    mail_url: String,
    mail_key: Option<String>,
    mail_from: Option<String>,
}

fn env(name: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| panic!("set {name} (see server/.env.example)"))
}

fn optional(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|v| !v.is_empty())
}

/// Answers hold personal data: no phone, browser or proxy should keep a copy.
async fn private(mut response: axum::response::Response) -> axum::response::Response {
    use axum::http::{header, HeaderValue};
    let headers = response.headers_mut();
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    headers.insert(header::REFERRER_POLICY, HeaderValue::from_static("no-referrer"));
    response
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt().with_env_filter(std::env::var("RUST_LOG").unwrap_or_else(|_| "info".into())).init();
    let app = App {
        // Opening a connection to a far database takes seconds, so some stay open.
        // No ping before each use: that is one more round trip on every query.
        db: PgPoolOptions::new().max_connections(10).min_connections(1).acquire_timeout(Duration::from_secs(20))
            .test_before_acquire(true).idle_timeout(Duration::from_secs(120))
            .connect(&env("DATABASE_URL")).await.expect("database connection"),
        http: reqwest::Client::builder().timeout(Duration::from_secs(30)).build().expect("http client"),
        supabase_url: env("SUPABASE_URL").trim_end_matches('/').to_owned(),
        secret_key: env("SUPABASE_SECRET_KEY"),
        push_url: std::env::var("EXPO_PUSH_URL").unwrap_or_else(|_| "https://exp.host/--/api/v2/push/send".into()),
        timezone: optional("SCHOOL_TZ").unwrap_or_else(|| "Asia/Kolkata".into()),
        camera_key: optional("CAMERA_KEY").filter(|k| k.len() >= 16),
        gemini_key: optional("GEMINI_API_KEY"),
        gemini_model: optional("GEMINI_MODEL").unwrap_or_else(|| "gemini-3.8-flash".into()),
        gemini_url: optional("GEMINI_URL").unwrap_or_else(|| "https://generativelanguage.googleapis.com/v1beta/models".into()),
        live: Arc::default(),
        keys: Arc::default(),
        mail_url: optional("MAIL_URL").unwrap_or_else(|| "https://api.resend.com/emails".into()),
        mail_key: optional("RESEND_API_KEY"),
        mail_from: optional("MAIL_FROM"),
    };

    tokio::spawn(staff::run_rules(app.clone()));
    tokio::spawn(library::run_daily(app.clone()));
    tokio::spawn(exam::run_release(app.clone()));

    let routes = Router::new()
        .route("/health", get(|| async { "ok" }))
        .route("/me", get(attendance::me))
        .route("/me/password", post(admin::set_password))
        .route("/admin/overview", get(admin::overview))
        .route("/admin/people", get(admin::people))
        .route("/admin/students", post(admin::add_student))
        .route("/admin/teachers", post(admin::add_teacher))
        .route("/admin/people/{id}", patch(admin::update_person).delete(admin::erase))
        .route("/admin/people/{id}/remove", post(admin::remove))
        .route("/admin/people/{id}/restore", post(admin::restore))
        .route("/admin/people/{id}/send-login", post(admin::resend))
        .route("/admin/classes", post(admin::add_class).delete(admin::remove_class))
        .route("/admin/classes/teacher", axum::routing::put(admin::set_class_teacher))
        .route("/school", get(office::school))
        .route("/admin/school", axum::routing::put(office::save_school))
        .route("/admin/class", get(office::class))
        .route("/admin/class/subject", axum::routing::put(office::set_subject_teacher))
        .route("/admin/class/students", post(office::move_students))
        .route("/admin/timetable", axum::routing::put(office::save_timetable))
        .route("/admin/import/read", post(office::read_import))
        .route("/admin/routes", get(admin::routes).post(admin::save_route))
        .route("/admin/routes/{id}", delete(admin::remove_route))
        .route("/admin/cover", get(cover::board).put(cover::assign))
        .route("/staff/leave", post(cover::add_leave))
        .route("/staff/leave/{id}", delete(cover::remove_leave))
        .route("/staff/duties", get(cover::duties))
        .route("/admin/exams", get(exam::overview))
        .route("/admin/exams/datesheet", axum::routing::put(exam::upload).delete(exam::remove_paper))
        .route("/admin/exams/generate", post(exam::generate))
        .route("/admin/exams/approve", post(exam::approve))
        .route("/staff/exams/{date}", get(exam::day))
        .route("/me/exams", get(exam::mine))
        .route("/staff/classes", get(attendance::classes))
        .route("/staff/attendance", get(attendance::roster).put(attendance::save))
        .route("/staff/attendance/schedule", axum::routing::put(attendance::set_schedule))
        .route("/staff/attendance/live", get(attendance::live))
        .route("/staff/attendance/register", post(attendance::read_register))
        .route("/staff/attendance/photo", post(faces::from_phone))
        .route("/staff/students/{id}/photo", post(faces::add_photo))
        .route("/staff/attendance/camera", post(attendance::camera_start))
        .route("/staff/attendance/camera/{id}", get(attendance::camera_status))
        .route("/staff/cameras", get(attendance::list_cameras).post(attendance::add_camera))
        .route("/staff/cameras/discover", get(attendance::discover_cameras))
        .route("/staff/cameras/{id}", patch(attendance::update_camera).delete(attendance::delete_camera))
        .route("/camera/config", get(attendance::camera_config))
        .route("/camera/jobs", get(attendance::camera_next))
        .route("/camera/jobs/{id}", post(attendance::camera_result))
        .route("/me/bus", get(bus::mine).put(bus::set))
        .route("/staff/bus", get(bus::skips))
        .route("/staff/classes/students", get(report::class_list))
        .route("/staff/students/{id}/report-cards", post(report::upload))
        .route("/staff/report-cards/{id}", delete(report::remove))
        .route("/report-cards/{id}/link", get(report::link))
        .route("/me/report-cards", get(report::mine))
        .route("/me/state", get(student::state))
        .route("/me/profile", axum::routing::patch(student::update_profile))
        .route("/me/photo", post(student::set_photo).delete(student::remove_photo))
        .route("/me/push-token", post(student::save_push_token).delete(student::remove_push_token))
        .route("/staff/notices", get(staff::announcements).post(staff::announce))
        .route("/staff/students/{id}", get(staff::student))
        .route("/staff/timetable", get(staff::timetable))
        .route("/staff/salary", get(staff::salary))
        .route("/staff/me", patch(staff::update_contact))
        .route("/staff/me/upi", get(staff::upi).put(staff::set_upi))
        .route("/staff/homework", post(staff::add_homework))
        .route("/staff/homework/rules", post(staff::add_rule))
        .route("/homework/{id}/file", get(staff::homework_file))
        .route("/staff/homework/rules/{id}", delete(staff::delete_rule))
        .route("/staff/quizzes", post(staff::add_quiz))
        .route("/staff/quizzes/{id}/scores", get(staff::scores).post(staff::set_score))
        .route("/staff/work", get(staff::work))
        .route("/staff/submissions/{student}/{key}", patch(staff::grade_work))
        .route("/documents/{kind}", post(student::add_document).delete(student::remove_document))
        .route("/leaves", post(student::add_leave))
        .route("/tickets", post(student::add_ticket))
        .route("/assignments/{key}/submission", post(student::submit_work))
        .route("/assignments/{key}", delete(student::undo_work))
        .route("/fees/{id}/receipt", post(student::add_receipt))
        .route("/notices/{id}/read", post(student::read_notice))
        .route("/notices/read-all", post(student::read_all))
        .route("/staff/inbox", get(staff::inbox))
        .route("/staff/files/{kind}/{id}/{key}", get(staff::file_link))
        .route("/staff/leaves/{id}", patch(staff::decide_leave))
        .route("/staff/tickets/{id}/solve", post(staff::solve_ticket))
        .route("/staff/fees/{id}", patch(staff::verify_fee))
        .route("/finance", get(finance::overview))
        .route("/finance/fees", post(finance::add_fee))
        .route("/finance/fees/{id}/pay", post(finance::collect_fee))
        .route("/finance/fees/{id}/receipt", get(finance::receipt).delete(finance::reject_receipt))
        .route("/finance/fees/{id}/remind", post(finance::remind))
        .route("/finance/staff/{id}", axum::routing::put(finance::set_staff))
        .route("/finance/staff/{id}/pay", post(finance::pay_staff))
        .route("/finance/categories", post(finance::add_category))
        .route("/finance/categories/{id}", delete(finance::remove_category))
        .route("/finance/expenses", post(finance::add_expense))
        .route("/finance/payments/{id}", delete(finance::undo))
        .route("/finance/school", axum::routing::put(finance::set_school))
        .route("/inventory", get(inventory::overview))
        .route("/inventory/rooms", post(inventory::add_room))
        .route("/inventory/rooms/{id}", delete(inventory::remove_room))
        .route("/inventory/rooms/{room}/items/{item}", axum::routing::put(inventory::set_stock))
        .route("/inventory/items", post(inventory::save_item))
        .route("/inventory/items/{id}", delete(inventory::remove_item))
        .route("/inventory/tasks", post(inventory::add_task))
        .route("/inventory/tasks/{id}", patch(inventory::move_task).delete(inventory::remove_task))
        .route("/library", get(library::overview))
        .route("/library/books", get(library::books).post(library::save_book))
        .route("/library/books/import", post(library::import))
        .route("/library/books/{id}", get(library::book).delete(library::remove_book))
        .route("/library/books/{id}/copies", post(library::add_copies))
        .route("/library/copies/{id}", patch(library::set_copy))
        .route("/library/members", get(library::members))
        .route("/library/members/{id}", get(library::member))
        .route("/library/members/{id}/block", axum::routing::put(library::block))
        .route("/library/loans", get(library::loans).post(library::issue))
        .route("/library/loans/{id}/return", post(library::give_back))
        .route("/library/loans/{id}/renew", post(library::renew))
        .route("/library/loans/{id}/fine", post(library::settle))
        .route("/library/holds/{id}", delete(library::cancel_hold))
        .route("/library/suggestions/{id}", patch(library::answer))
        .route("/library/resources", post(library::add_resource))
        .route("/library/resources/{id}", delete(library::remove_resource))
        .route("/library/settings", axum::routing::put(library::save_settings))
        .route("/library/notices", post(library::announce))
        .route("/library/remind", post(library::remind))
        .route("/me/library", get(library::mine))
        .route("/me/library/holds", post(library::reserve))
        .route("/me/library/holds/{id}", delete(library::my_cancel))
        .route("/me/library/loans/{id}/renew", post(library::my_renew))
        .route("/me/library/suggestions", post(library::suggest))
        .layer(DefaultBodyLimit::max(files::MAX_BYTES + 64 * 1024))
        .layer(axum::middleware::map_response(private))
        .layer(CompressionLayer::new())
        .layer(TimeoutLayer::with_status_code(StatusCode::REQUEST_TIMEOUT, Duration::from_secs(60)))
        // Tokens travel in a header, not cookies, so any origin is safe to allow.
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(app);

    let addr = format!("0.0.0.0:{}", std::env::var("PORT").unwrap_or_else(|_| "8080".into()));
    let listener = tokio::net::TcpListener::bind(&addr).await.expect("bind");
    tracing::info!("listening on {addr}");
    axum::serve(listener, routes)
        .with_graceful_shutdown(async { let _ = tokio::signal::ctrl_c().await; })
        .await.expect("server");
}
