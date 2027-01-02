# School app

## Run
    npm install
    npx expo start
Scan the QR code with Expo Go (it must support this project's Expo SDK 58), or press `a` / `i` for an emulator.

## Where things are
- src/app        screens (Expo Router); (tabs) holds the bottom bar
- src/ui         colours, fonts, shared components
- src/data.js    sample data, replace with your API
- src/store.js   to-do and assignment state (not saved after restart)

## Before launch
- Password reset and account creation
- Timetable, attendance, marks, events and bus are still sample data
- NOW in data.js is a fixed demo time; use the real clock
- Month.js is set to December 2026; make it follow the date
- Bus screen: real 3D map, but movement is simulated, the route is straight lines and stop coordinates are samples (`src/data.js`)
- Student bus map and timings are still sample data; the office's routes set only the route name a student sees
- Fees: online payment is demo-only and hidden with a real backend; connect a payment gateway and verify payments on the server

## Admin panel
A user with `role = 'admin'` gets the office panel: students, teachers, classes, bus routes, complaints, notifications, and the finance, camera and inventory screens.
Make the first admin by hand (add the user under Authentication, then `insert into profiles (id, role, name) values ('USER-UUID', 'admin', 'Office');`). Everyone else is added in the app.

- **Login ID** is the admission number (students) or employee ID (teachers). **First password** is the date of birth as `DDMMYYYY`.
- A new password (8+ characters) is required at the first sign in. Until then the server opens nothing else, because a date of birth is easy to guess. Someone who knows both before that first sign in can still take the account, so hand logins out promptly.
- **Email**: set `RESEND_API_KEY` and `MAIL_FROM` on the server, with your domain verified at Resend. A student's login goes to their email and their class teacher's. Without these, the app shows the login to share by hand.
- **Remove** blocks sign in and hides the person; records stay and they can be restored. **Delete for ever** is a second step.
- Login IDs are stored in Supabase Auth as `id@login.school.invalid`.

## Classes, timetable and import
- Classes 1 to 12 start with section A; add more under **Classes**. In a section, set the students, the class in-charge, a teacher for each subject and the timetable. Students and teachers see their own week.
- **School** holds the school's details and period timings, which the timetable editor uses.
- **Import** reads Excel, CSV, a pasted list, a Google Sheet (shared as "anyone with the link") or a photo/PDF of a list (needs `GEMINI_API_KEY`). Columns: Name, DOB (DD/MM/YYYY), Class, Section, Roll, Parent, Phone, Email, Admission no. Each student added is mailed their login if email is set up.

## Finance (admin)
A user with `role = 'finance'` sees only Finance. An `admin` opens **Finance** from the home screen. It covers fees, staff salaries, expenses and categories.
Payments are recorded, not processed: the app shows the school's UPI code for fees and opens a UPI app for salaries, then the admin confirms the money moved.

## Library
A user with `role = 'librarian'` sees only the library panel. An `admin` opens **Library** from the office home screen. Students use **My library**.

    insert into profiles (id, role, name) values ('USER-UUID', 'librarian', 'Librarian name');

The panel covers books and copies (single or pasted list, printable QR labels), issue, return, renew, reservations, late and lost fines,
blocking members, notices and reminders, book requests, e-library links, rules, PDF reports and an activity log.
The server enforces every rule. Library fines are recorded in the library and are not added to Finance.

## Backend (Rust + Supabase)
The app signs in with Supabase Auth and sends everything else to the Rust API in `server/`.

1. Create a Supabase project (pick the region nearest your school).
2. Run `supabase/migrations/0001_init.sql`, then `0002_photo_push.sql`, `0003_classes.sql`, `0004_attendance.sql`, `0005_teaching.sql`, `0006_cameras.sql`, `0007_teacher_panel.sql`, `0008_homework_auto.sql`, `0009_finance.sql`, `0010_finance_role.sql` and `0011_bus.sql`, `0012_homework_files.sql`, `0013_report_cards.sql`, `0014_face_match.sql`, `0015_attendance_window.sql`, `0016_inventory.sql`, `0017_admin.sql`, `0017_library_role.sql`, then `0018_library.sql`, `0019_library_covers.sql`, `0020_academics.sql` and `0021_cover_exams.sql`, in the SQL editor (run `0017_library_role.sql` by itself first).
3. Add a user under Authentication, then give it a school profile:

       insert into profiles (id, role, name, cls, roll, adm)
       values ('USER-UUID', 'student', 'Aarav Sharma', 'Class 8 B', '14', 'ADM-2041');

4. `cp server/.env.example server/.env` and fill it in. Use the **Session pooler** connection string.
5. `cd server && set -a && . ./.env && set +a && cargo run --release`
6. In the project root, `cp .env.example .env`, fill it in, then `npx expo start -c`.

Teachers (`role = 'teacher'`) get the teacher panel when they sign in. Give each one the classes they are in charge of:

    insert into class_incharge (teacher_id, cls) values ('TEACHER-UUID', 'Class 8 B');

Attendance is possible only for those. To also list other classes the teacher teaches (no attendance):

    insert into class_teaching (teacher_id, cls, subject) values ('TEACHER-UUID', 'Class 7 A', 'math');

Leaves, messages, documents, announcements and student details follow `class_incharge` too.
Homework, quizzes and scores are also open for the subjects in `class_teaching`.

Each teacher's timetable and salary slips are in `teacher_timetable` and `salary_slips`; see `supabase/seed_teacher.sql`.

**After any change in `server/`, deploy the server again.** An old server answers new app features with 404.

## Substitute teachers
A teacher opens **Leave and duties** and marks leave (an admin can also do it). **Exams and substitutes → Substitutes** in the office panel lists each open
lecture with the free teachers, ranked: teaches that class, then same subject, then lighter day and fewer recent covers.
It is a fixed scoring rule, not a language model. **Allow** notifies the teacher. It uses the class timetables.

## Exam seating
1. Count the benches of each classroom in **Inventory** (at most 2 students sit on a bench).
2. In **Exams and substitutes → Datesheet**, add the datesheet by tapping, or from CSV rows `date, class, subject, time`.
3. Under **Seating**, **Generate**, check the seat maps, then **Approve**.

Classmates never share a bench, each day is mixed differently, and every room gets an invigilator.
Students and teachers see the seats from 08:00 on the day before (the server checks every 5 minutes) and can save them as PDF.

## Attendance
Teachers mark their own classes, today or up to 6 days back, in one of three ways. They always check and press Save.

- **Manual**: "All present", then change the exceptions.
- **Register photo**: Gemini reads the paper register. Needs `GEMINI_API_KEY` on the server. The photo is sent to Google and not stored by the school server.
- **Class photo or class camera**: with `GEMINI_API_KEY`, Gemini matches the faces in the picture with students' profile photos. Sure matches are marked present; doubtful ones and students without a photo are left for the teacher. Class pictures are not stored. Children's photos go to Google, so use a paid Gemini key and get parents' written consent first.
- **Automatic attendance**: an admin sets the hours (default 09:00 to 11:00) under Attendance on the teacher home. The camera takes 10 pictures spread over them; a student seen in 2 or more is marked present, and the teacher checks the rest. If the camera was off, it catches up for up to 3 hours after the end.
- **Live view**: the in-charge teacher can watch the class camera from a phone on the school Wi-Fi.
- **Camera**, on demand or at a fixed time: needs `CAMERA_KEY` on the server and the program in [`bridge/`](bridge/README.md) on a school computer.

Without a server, "Open teacher panel (demo)" on the Profile tab shows the screens with sample results.

| Method | Path | Who |
|---|---|---|
| GET | `/staff/inbox` | teacher, admin |
| GET | `/staff/students/{id}` | in-charge teacher, admin |
| GET | `/staff/timetable`, `/staff/salary` | own records only |
| GET | `/staff/notices` | teacher, admin |
| PATCH | `/staff/me` `{"phone":"..."}` | teacher, admin |
| GET | `/staff/files/{document,work}/{studentId}/{kind or assignment}` | teacher, admin |
| GET | `/staff/files/{leave,ticket,receipt}/{recordId}/file` | teacher, admin (receipt: admin) |
| PATCH | `/staff/leaves/{id}` `{"status":"Approved"}` | teacher, admin |
| POST | `/staff/tickets/{id}/solve` | teacher, admin |
| PATCH | `/staff/fees/{id}` `{"status":"Paid"}` | admin |
| GET | `/staff/work?cls=` | teacher, admin |
| GET | `/staff/quizzes/{id}/scores` | teacher, admin |
| PATCH | `/staff/submissions/{studentId}/{assignment}` `{"grade":"A"}` | teacher, admin |

## Notifications
In Expo Go the app shows a phone notification when it sees a new notice (it checks every 30 seconds while open).

Push while the app is closed needs your own build, because Expo Go on Android does not support it:

1. `npx eas-cli@latest init` (adds the project id to `app.json`).
2. Add `android.package` (for example `in.yourschool.app`) to `app.json`.
3. Android: create a Firebase project for that package, add `google-services.json` and set `android.googleServicesFile`, then upload the FCM V1 service account key with `npx eas-cli@latest credentials`.
4. `npx @expo/agent-cli install expo-dev-client`, then `npx eas-cli@latest build --profile development --platform android`.

The server sends a push when staff update a leave, complaint or fee, or post an announcement:
`POST /staff/notices` `{"title":"School closed tomorrow"}` (a teacher reaches their class; an admin can add `"cls"` or omit it for everyone).
Rows inserted directly in SQL do not send a push.

## Classes, homework and quizzes
`supabase/seed_class_8b.sql` adds sample content. Staff can add more through the API (an admin also sends `"cls"`):

    POST /staff/homework                 form: subject=math title="Exercise 3.1" due_on=2027-01-12 [file=@sheet.pdf]
    POST /staff/homework/rules           form: subject, title, post_on=2027-01-11 at=16:00 due_days=2 weekly=true [file]
    GET  /homework/{id}/file             link to the attached file (that class, or its teachers)
    DELETE /staff/homework/rules/{id}
    POST /staff/quizzes                  {"subject":"math","title":"Unit quiz","held_on":"2027-01-15","max":20}
    POST /staff/quizzes/{id}/scores      {"roll":"14","score":18}
