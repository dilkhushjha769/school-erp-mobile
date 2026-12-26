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
- Timetable, attendance, marks, events, bus and the assignment list are still sample data
- NOW in data.js is a fixed demo time; use the real clock
- Month.js is set to December 2026; make it follow the date
- Bus screen: real 3D map, but movement is simulated, the route is straight lines and stop coordinates are samples (`src/data.js`)
- Teacher and admin screens
- Fees: online payment is demo-only and hidden with a real backend; connect a payment gateway and verify payments on the server

## Backend (Rust + Supabase)
The app signs in with Supabase Auth and sends everything else to the Rust API in `server/`.

1. Create a Supabase project (pick the region nearest your school).
2. Run `supabase/migrations/0001_init.sql` in the SQL editor.
3. Add a user under Authentication, then give it a school profile:

       insert into profiles (id, role, name, cls, roll, adm)
       values ('USER-UUID', 'student', 'Aarav Sharma', 'Class 8 B', '14', 'ADM-2041');

4. `cp server/.env.example server/.env` and fill it in. Use the **Session pooler** connection string.
5. `cd server && set -a && . ./.env && set +a && cargo run --release`
6. In the project root, `cp .env.example .env`, fill it in, then `npx expo start -c`.

Teachers (`role = 'teacher'`, same `cls` as their students) and admins use the API; there is no teacher screen yet.

| Method | Path | Who |
|---|---|---|
| GET | `/staff/inbox` | teacher, admin |
| GET | `/staff/files/{document,work}/{studentId}/{kind or assignment}` | teacher, admin |
| GET | `/staff/files/{leave,ticket,receipt}/{recordId}/file` | teacher, admin (receipt: admin) |
| PATCH | `/staff/leaves/{id}` `{"status":"Approved"}` | teacher, admin |
| POST | `/staff/tickets/{id}/solve` | teacher, admin |
| PATCH | `/staff/fees/{id}` `{"status":"Paid"}` | admin |
