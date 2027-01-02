// Talks to Supabase (sign in) and the Rust API (everything else).
// With no .env values the app runs as an offline demo.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const API = process.env.EXPO_PUBLIC_API_URL;
const SUPABASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY; // publishable key, safe to ship
export const live = !!(API && SUPABASE && KEY);

// Passwords and school records travel only over https. Plain http is for a server on the same Wi-Fi.
const LOCAL = /^http:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[\w-]+\.local[:/])/;
const safe = (url) => {
  if (url.startsWith('https://') || LOCAL.test(`${url}/`)) return url;
  throw new Error('This server address is not secure. It must start with https://');
};

const web = Platform.OS === 'web';
const vault = {
  get: async () => (web ? globalThis.localStorage?.getItem('session') : SecureStore.getItemAsync('session')),
  set: async (v) => (web ? globalThis.localStorage?.setItem('session', v) : SecureStore.setItemAsync('session', v)),
  clear: async () => (web ? globalThis.localStorage?.removeItem('session') : SecureStore.deleteItemAsync('session')),
};

// Small values kept on this phone.
export const keep = {
  get: async (key) => { try { return JSON.parse(web ? globalThis.localStorage?.getItem(key) : await SecureStore.getItemAsync(key)); } catch { return null; } },
  set: async (key, v) => { try { const s = JSON.stringify(v); if (web) globalThis.localStorage?.setItem(key, s); else await SecureStore.setItemAsync(key, s); } catch {} },
};

let session = null;
let onSignedOut = () => {};
export const onSignOut = (fn) => { onSignedOut = fn; };

async function grant(type, body) {
  const r = await fetch(safe(`${SUPABASE}/auth/v1/token?grant_type=${type}`), {
    method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) {
    const error = new Error(type === 'password' ? 'Wrong email or password' : 'Please sign in again');
    error.status = r.status;
    throw error;
  }
  const d = await r.json();
  session = { token: d.access_token, until: Date.now() + (d.expires_in - 60) * 1000 };
  await vault.set(d.refresh_token);
}

let refreshing = null; // one refresh at a time: the refresh token is single use
const refresh = () => (refreshing ??= (async () => {
  const token = await vault.get();
  if (!token) return false;
  try { await grant('refresh_token', { refresh_token: token }); return true; }
  catch (e) {
    if (e.status >= 400 && e.status < 500) { await signOut(); return false; }
    throw e; // offline or server trouble: stay signed in
  }
})().finally(() => { refreshing = null; }));

export const restore = () => refresh();
// Students and teachers made by the office sign in with their admission number or employee ID.
// The ending is the same as LOGIN_DOMAIN in server/src/admin.rs.
export const signIn = (id, password) => grant('password', { email: id.includes('@') ? id : `${id.toLowerCase()}@login.school.invalid`, password });
export async function signOut() {
  // End the session on the server too, so a copied token stops working. Offline still signs out here.
  if (session) {
    fetch(`${SUPABASE}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: KEY, authorization: `Bearer ${session.token}` } }).catch(() => {});
  }
  session = null;
  await vault.clear();
  onSignedOut();
}

const json = (text) => { try { return JSON.parse(text); } catch { return null; } };

async function get(method, url, headers) {
  const r = await fetch(url, { method, headers });
  return { status: r.status, data: json(await r.text()) };
}

// Uploads use XMLHttpRequest: React Native streams a picked file from its uri natively.
// Expo's fetch reads it in JavaScript first, which Expo Go can refuse ("Missing 'READ' permission").
const send = (method, url, headers, body) => new Promise((resolve, reject) => {
  const x = new XMLHttpRequest();
  x.open(method, url);
  Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
  x.timeout = 60000;
  x.onload = () => resolve({ status: x.status, data: json(x.responseText) });
  x.onerror = () => reject(new Error('Cannot reach the school server'));
  x.ontimeout = () => reject(new Error('Upload took too long. Try again.'));
  x.send(body);
});

async function call(path, { method = 'GET', body, type } = {}) {
  safe(API);
  if (!session || Date.now() > session.until) {
    if (!(await refresh())) throw new Error('Please sign in again');
  }
  const headers = { authorization: `Bearer ${session.token}`, ...(type && { 'content-type': type }) };
  const r = body ? await send(method, `${API}${path}`, headers, body) : await get(method, `${API}${path}`, headers);
  if (r.status === 401) await signOut();
  const { data } = r;
  if (r.status < 200 || r.status >= 300) {
    // Our server always explains itself. A bare 404 means it is older than the app.
    const message = data?.error ?? (r.status === 404 ? 'The school server is out of date. Ask the office to update it.' : `Something went wrong (${r.status})`);
    const error = new Error(message);
    error.status = r.status;
    throw error;
  }
  // A successful GET without data means this address is not the school API.
  if (method === 'GET' && !data) throw new Error('Wrong server address. Check EXPO_PUBLIC_API_URL.');
  return data;
}

async function form(fields, file) {
  const f = new FormData();
  Object.entries(fields).forEach(([k, v]) => v != null && f.append(k, String(v)));
  if (file) {
    f.append('name', file.name);
    if (web) f.append('file', await (await fetch(file.uri)).blob(), file.name);
    else f.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream' });
  }
  return f;
}

const post = async (path, fields = {}, file) => call(path, { method: 'POST', body: await form(fields, file) });

const sendJson = (path, method, value) => call(path, { method, body: JSON.stringify(value), type: 'application/json' });

const query = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v ?? '')}`).join('&');

export const api = {
  me: () => call('/me'),
  setPassword: (password) => sendJson('/me/password', 'POST', { password }),
  adminOverview: () => call('/admin/overview'),
  adminPeople: (kind) => call(`/admin/people?kind=${kind}`),
  addPerson: (kind, person) => sendJson(`/admin/${kind}s`, 'POST', person),
  updatePerson: (id, person) => sendJson(`/admin/people/${id}`, 'PATCH', person),
  removePerson: (id) => call(`/admin/people/${id}/remove`, { method: 'POST' }),
  restorePerson: (id) => call(`/admin/people/${id}/restore`, { method: 'POST' }),
  erasePerson: (id) => call(`/admin/people/${id}`, { method: 'DELETE' }),
  sendLogin: (id) => call(`/admin/people/${id}/send-login`, { method: 'POST' }),
  addClass: (name) => sendJson('/admin/classes', 'POST', { name }),
  removeClass: (name) => call(`/admin/classes?name=${encodeURIComponent(name)}`, { method: 'DELETE' }),
  setClassTeacher: (cls, teacher_id) => sendJson('/admin/classes/teacher', 'PUT', { cls, teacher_id }),
  school: () => call('/school'),
  saveSchoolProfile: (school) => sendJson('/admin/school', 'PUT', school),
  adminClass: (cls) => call(`/admin/class?cls=${encodeURIComponent(cls)}`),
  setSubjectTeacher: (cls, subject, teacher_id) => sendJson('/admin/class/subject', 'PUT', { cls, subject, teacher_id }),
  moveStudents: (cls, ids) => sendJson('/admin/class/students', 'POST', { cls, ids }),
  saveTimetable: (timetable) => sendJson('/admin/timetable', 'PUT', timetable),
  readImport: ({ file, url }) => post('/admin/import/read', { url }, file),
  busRoutes: () => call('/admin/routes'),
  saveRoute: (route) => sendJson('/admin/routes', 'POST', route),
  removeRoute: (id) => call(`/admin/routes/${id}`, { method: 'DELETE' }),
  coverBoard: (date) => call(`/admin/cover${date ? `?date=${date}` : ''}`),
  assignCover: (cover) => sendJson('/admin/cover', 'PUT', cover),
  addTeacherLeave: (leave) => sendJson('/staff/leave', 'POST', leave),
  removeTeacherLeave: (id) => call(`/staff/leave/${id}`, { method: 'DELETE' }),
  duties: () => call('/staff/duties'),
  exams: () => call('/admin/exams'),
  uploadDatesheet: (papers) => sendJson('/admin/exams/datesheet', 'PUT', { papers }),
  removePaper: (date, cls) => call(`/admin/exams/datesheet?date=${date}&cls=${encodeURIComponent(cls)}`, { method: 'DELETE' }),
  generateSeating: () => call('/admin/exams/generate', { method: 'POST' }),
  approveSeating: () => call('/admin/exams/approve', { method: 'POST' }),
  examDay: (date) => call(`/staff/exams/${date}`),
  myExams: () => call('/me/exams'),
  staffClasses: () => call('/staff/classes'),
  staffStudent: (id) => call(`/staff/students/${id}`),
  timetable: () => call('/staff/timetable'),
  salary: () => call('/staff/salary'),
  upi: () => call('/staff/me/upi'),
  saveUpi: (upi_id) => sendJson('/staff/me/upi', 'PUT', { upi_id }),
  announcements: () => call('/staff/notices'),
  saveStaffContact: (phone) => sendJson('/staff/me', 'PATCH', { phone }),
  roster: (cls, date) => call(`/staff/attendance?cls=${encodeURIComponent(cls)}&date=${date}`),
  saveAttendance: (sheet) => sendJson('/staff/attendance', 'PUT', sheet),
  readRegister: (cls, date, file) => post('/staff/attendance/register', { cls, date }, file),
  classPhoto: (cls, date, file) => post('/staff/attendance/photo', { cls, date }, file),
  addStudentPhoto: (id, file) => post(`/staff/students/${id}/photo`, {}, file),
  setSchedule: (window) => sendJson('/staff/attendance/schedule', 'PUT', window),
  liveCamera: (cls) => call(`/staff/attendance/live?cls=${encodeURIComponent(cls)}`),
  cameraStart: (cls) => sendJson('/staff/attendance/camera', 'POST', { cls }),
  cameraStatus: (id) => call(`/staff/attendance/camera/${id}`),
  cameras: () => call('/staff/cameras'),
  discoverCameras: () => call('/staff/cameras/discover'),
  addCamera: (cam) => sendJson('/staff/cameras', 'POST', cam),
  updateCamera: (id, patch) => sendJson(`/staff/cameras/${id}`, 'PATCH', patch),
  deleteCamera: (id) => call(`/staff/cameras/${id}`, { method: 'DELETE' }),
  inbox: () => call('/staff/inbox'),
  staffFile: (kind, id, key) => call(`/staff/files/${kind}/${id}/${encodeURIComponent(key)}`),
  decideLeave: (id, status) => sendJson(`/staff/leaves/${id}`, 'PATCH', { status }),
  solveTicket: (id) => call(`/staff/tickets/${id}/solve`, { method: 'POST' }),
  verifyFee: (id, status) => sendJson(`/staff/fees/${id}`, 'PATCH', { status }),
  gradeWork: (student, key, grade) => sendJson(`/staff/submissions/${student}/${encodeURIComponent(key)}`, 'PATCH', { grade }),
  staffWork: (cls) => call(`/staff/work?cls=${encodeURIComponent(cls ?? '')}`),
  addHomework: ({ file, ...fields }) => post('/staff/homework', fields, file),
  homeworkFile: (id) => call(`/homework/${encodeURIComponent(id)}/file`),
  addRule: ({ file, ...fields }) => post('/staff/homework/rules', fields, file),
  deleteRule: (id) => call(`/staff/homework/rules/${id}`, { method: 'DELETE' }),
  addQuiz: (quiz) => sendJson('/staff/quizzes', 'POST', quiz),
  scores: (id) => call(`/staff/quizzes/${id}/scores`),
  setScore: (id, roll, score) => sendJson(`/staff/quizzes/${id}/scores`, 'POST', { roll, score }),
  announce: (title, cls) => sendJson('/staff/notices', 'POST', { title, cls }),
  finance: (month) => call(`/finance?month=${month}`),
  addFee: (fee) => sendJson('/finance/fees', 'POST', fee),
  collectFee: (id, pay) => sendJson(`/finance/fees/${id}/pay`, 'POST', pay),
  feeReceipt: (id) => call(`/finance/fees/${id}/receipt`),
  rejectReceipt: (id) => call(`/finance/fees/${id}/receipt`, { method: 'DELETE' }),
  remindFee: (id) => call(`/finance/fees/${id}/remind`, { method: 'POST' }),
  setStaffPay: (id, pay) => sendJson(`/finance/staff/${id}`, 'PUT', pay),
  payStaff: (id, pay) => sendJson(`/finance/staff/${id}/pay`, 'POST', pay),
  addCategory: (category) => sendJson('/finance/categories', 'POST', category),
  removeCategory: (id) => call(`/finance/categories/${id}`, { method: 'DELETE' }),
  addExpense: (expense) => sendJson('/finance/expenses', 'POST', expense),
  undoPayment: (id) => call(`/finance/payments/${id}`, { method: 'DELETE' }),
  saveSchool: (school) => sendJson('/finance/school', 'PUT', school),
  inventory: () => call('/inventory'),
  addRoom: (room) => sendJson('/inventory/rooms', 'POST', room),
  removeRoom: (id) => call(`/inventory/rooms/${id}`, { method: 'DELETE' }),
  setStock: (room, item, count) => sendJson(`/inventory/rooms/${room}/items/${item}`, 'PUT', count),
  saveItem: (item) => sendJson('/inventory/items', 'POST', item),
  removeItem: (id) => call(`/inventory/items/${id}`, { method: 'DELETE' }),
  addTask: (task) => sendJson('/inventory/tasks', 'POST', task),
  moveTask: (id, change) => sendJson(`/inventory/tasks/${id}`, 'PATCH', change),
  removeTask: (id) => call(`/inventory/tasks/${id}`, { method: 'DELETE' }),
  library: () => call('/library'),
  libBooks: (s) => call(`/library/books?${query(s)}`),
  libBook: (id) => call(`/library/books/${id}`),
  libSaveBook: (book) => sendJson('/library/books', 'POST', book),
  libImport: (books) => sendJson('/library/books/import', 'POST', { books }),
  libRemoveBook: (id) => call(`/library/books/${id}`, { method: 'DELETE' }),
  libAddCopies: (id, count) => sendJson(`/library/books/${id}/copies`, 'POST', { count }),
  libSetCopy: (id, status) => sendJson(`/library/copies/${id}`, 'PATCH', { status }),
  libMembers: (q) => call(`/library/members?${query({ q })}`),
  libMember: (id) => call(`/library/members/${id}`),
  libBlock: (id, reason) => sendJson(`/library/members/${id}/block`, 'PUT', { reason }),
  libLoans: (s) => call(`/library/loans?${query(s)}`),
  libIssue: (loan) => sendJson('/library/loans', 'POST', loan),
  libReturn: (id, condition) => sendJson(`/library/loans/${id}/return`, 'POST', { condition }),
  libRenew: (id) => call(`/library/loans/${id}/renew`, { method: 'POST' }),
  libFine: (id, action, note) => sendJson(`/library/loans/${id}/fine`, 'POST', { action, note }),
  libCancelHold: (id) => call(`/library/holds/${id}`, { method: 'DELETE' }),
  libAnswer: (id, status) => sendJson(`/library/suggestions/${id}`, 'PATCH', { status }),
  libAddResource: (resource) => sendJson('/library/resources', 'POST', resource),
  libRemoveResource: (id) => call(`/library/resources/${id}`, { method: 'DELETE' }),
  libSettings: (settings) => sendJson('/library/settings', 'PUT', settings),
  libAnnounce: (title, cls) => sendJson('/library/notices', 'POST', { title, cls }),
  libRemind: () => call('/library/remind', { method: 'POST' }),
  myLibrary: (s) => call(`/me/library?${query(s)}`),
  libReserve: (book_id) => sendJson('/me/library/holds', 'POST', { book_id }),
  libMyCancel: (id) => call(`/me/library/holds/${id}`, { method: 'DELETE' }),
  libMyRenew: (id) => call(`/me/library/loans/${id}/renew`, { method: 'POST' }),
  libSuggest: (suggestion) => sendJson('/me/library/suggestions', 'POST', suggestion),
  mySkips: () => call('/me/bus'),
  setTrip: (trip) => sendJson('/me/bus', 'PUT', trip),
  busSkips: () => call('/staff/bus'),
  classList: (cls) => call(`/staff/classes/students?cls=${encodeURIComponent(cls)}`),
  addReportCard: (student, { file, ...fields }) => post(`/staff/students/${student}/report-cards`, fields, file),
  removeReportCard: (id) => call(`/staff/report-cards/${id}`, { method: 'DELETE' }),
  reportLink: (id) => call(`/report-cards/${id}/link`),
  myReportCards: () => call('/me/report-cards'),
  state: () => call('/me/state'),
  saveContact: (contact) => call('/me/profile', { method: 'PATCH', body: JSON.stringify(contact), type: 'application/json' }),
  savePhoto: (file) => post('/me/photo', {}, file),
  removePhoto: () => call('/me/photo', { method: 'DELETE' }),
  savePushToken: (token) => call('/me/push-token', { method: 'POST', body: JSON.stringify({ token }), type: 'application/json' }),
  removePushToken: (token) => call('/me/push-token', { method: 'DELETE', body: JSON.stringify({ token }), type: 'application/json' }),
  saveDoc: (kind, file) => post(`/documents/${kind}`, {}, file),
  removeDoc: (kind) => call(`/documents/${kind}`, { method: 'DELETE' }),
  addLeave: ({ file, ...fields }) => post('/leaves', fields, file),
  addTicket: ({ file, ...fields }) => post('/tickets', fields, file),
  submitWork: (id, file) => post(`/assignments/${id}/submission`, {}, file),
  undoWork: (id) => call(`/assignments/${id}`, { method: 'DELETE' }),
  addReceipt: (id, file) => post(`/fees/${id}/receipt`, {}, file),
  readNotice: (id) => call(`/notices/${id}/read`, { method: 'POST' }),
  readAll: () => call('/notices/read-all', { method: 'POST' }),
};
