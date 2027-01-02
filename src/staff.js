// Teacher panel data. Live: the school server. Demo: sample classes kept in memory.
import { api, live } from './api';
import * as data from './data';
import { dayIso } from './ui/dates';
import { financeDemo } from './ui/financeDemo';
import { demoSalary, demoTimetable } from './ui/teacherSchedule';
import { demoTeacherWeek } from './academics';

export const today = () => (live ? new Date() : new Date(data.NOW.year, 11, data.NOW.date));

const names = (list) => list.map(([name, roll]) => ({ id: roll, name, roll }));
const rosters = {
  'Class 8 B': names(data.classmates.map((m) => [m.name, m.roll]).sort((a, b) => a[1] - b[1])),
  'Class 7 A': names([['Anaya Singh', '2'], ['Dev Malhotra', '5'], ['Ishaan Verma', '9'], ['Sara Khan', '12'], ['Vivaan Arora', '21']]),
};
// The sample teacher is in charge of 8 B, and only teaches 7 A.
const teaching = { 'Class 8 B': { incharge: true, subjects: ['math'] }, 'Class 7 A': { incharge: false, subjects: ['math', 'sci'] } };
const sheets = {}; // "cls|date" -> { id: status }
const times = { 'Class 8 B': '09:00' }; // cls -> "HH:MM" the automatic pictures start
const untils = { 'Class 8 B': '11:00' };
let demoCameras = [
  { id: 'cam-1', name: 'Room 12 Camera', rtsp_url: 'rtsp://admin:pass@192.168.1.64:554/cam/realmonitor?channel=1&subtype=0', cls: 'Class 8 B' },
];
const sample = (cls) => rosters[cls].map((s, i) => ({ student_id: s.id, status: i === 2 ? 'A' : 'P' }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const demoPhotos = {};
let demoUpi = '';
// A sample result: one not seen, one to double-check, one without a photo.
const demoScan = (cls) => {
  const ids = rosters[cls].map((s) => s.id);
  const last = ids.length - 1;
  const none = demoPhotos[ids[last]] ? [] : [ids[last]];
  return { present: ids.filter((id, i) => i !== 2 && i !== 4 && !none.includes(id)), unsure: ids.slice(4, 5), no_photo: none, faces: ids.length - 1 };
};

// Sample requests and class work for the demo. They last until the app restarts.
let requests = {
  leaves: [{ id: 'l1', student: 'Aarav Sharma', reason: 'Family', from_date: '2026-12-22', to_date: '2026-12-23', status: 'Waiting', file_name: null }],
  submissions: [{ student_id: '14', student: 'Aarav Sharma', assignment_key: 'a1', title: 'Fractions worksheet', name: 'worksheet.pdf', grade: null }],
  tickets: [{ id: 't1', student: 'Aarav Sharma', kind: 'Complaint', topic: 'Bus', mood: 'Sad', text: 'The bus was late twice this week.', status: 'Sent', file_name: null }],
  documents: [{ student_id: '14', student: 'Aarav Sharma', kind: 'medical', name: 'medical.pdf' }],
  receipts: [],
};
const change = (list, match, patch) => { requests = { ...requests, [list]: requests[list].map((x) => (match(x) ? { ...x, ...patch } : x)) }; };
const work = {}; // cls -> { homework, quizzes }
const workOf = (cls) => (work[cls] ??= { homework: [], quizzes: [], rules: [] });
// The demo has no server clock, so due rules are posted when the list is read.
const isoOf = (d) => dayIso(d);
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return isoOf(new Date(y, m - 1, d + n)); };
const postDue = (w) => {
  const now = new Date();
  const day = isoOf(today());
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  w.rules = w.rules.flatMap((r) => {
    if (r.next_on > day || (r.next_on === day && r.at > clock)) return [r];
    w.homework.unshift({ id: `h${r.id}-${day}`, subject: r.subject, title: r.title, due_on: addDays(day, r.due_days), file_name: r.file_name, uri: r.uri });
    if (!r.weekly) return [];
    let next = r.next_on;
    while (next <= day) next = addDays(next, 7);
    return [{ ...r, next_on: next }];
  });
};
const marksOf = {}; // quiz id -> { roll: score }
const classOfQuiz = (id) => Object.keys(work).find((cls) => work[cls].quizzes.some((q) => q.id === id));

const sent = []; // announcements made in the demo
const demo = {
  ...financeDemo,
  timetable: async () => demoTeacherWeek(demoTimetable),
  salary: async () => demoSalary,
  upi: async () => ({ upi_id: demoUpi }),
  saveUpi: async (id) => { demoUpi = id; },
  announcements: async () => [...sent],
  student: async (id) => {
    const s = Object.entries(rosters).flatMap(([cls, list]) => list.map((x) => ({ ...x, cls }))).find((x) => x.id === id);
    if (!s) throw new Error('Not found');
    return {
      name: s.name, roll: s.roll, cls: s.cls, adm: `ADM-${2040 + Number(s.roll)}`, parent: 'Parent (sample)', phone: '+91 98765 00000', blood: 'B+',
      days: 40, present: 37, leaves: requests.leaves.filter((l) => l.student === s.name),
    };
  },
  inbox: async () => requests,
  file: async () => null,
  decideLeave: async (id, status) => change('leaves', (x) => x.id === id, { status }),
  solveTicket: async (id) => change('tickets', (x) => x.id === id, { status: 'Solved' }),
  verifyFee: async () => {},
  gradeWork: async (student, key, grade) => change('submissions', (x) => x.student_id === student && x.assignment_key === key, { grade }),
  addRule: async ({ cls, post_on, file, ...r }) => { workOf(cls).rules.push({ ...r, next_on: post_on, id: `r${Date.now()}`, file_name: file?.name, uri: file?.uri }); },
  deleteRule: async (id) => { Object.values(work).forEach((w) => { w.rules = w.rules.filter((r) => r.id !== id); }); },
  work: async (cls) => (postDue(workOf(cls)), {
    rules: [...workOf(cls).rules],
    homework: [...workOf(cls).homework],
    quizzes: workOf(cls).quizzes.map((q) => ({ ...q, scored: Object.keys(marksOf[q.id] ?? {}).length })),
  }),
  addHomework: async ({ cls, file, ...h }) => { workOf(cls).homework.unshift({ ...h, id: `h${Date.now()}`, file_name: file?.name, uri: file?.uri }); },
  homeworkFile: async (h) => h.uri,
  addQuiz: async ({ cls, ...q }) => { workOf(cls).quizzes.unshift({ ...q, id: `q${Date.now()}` }); },
  scores: async (id) => (rosters[classOfQuiz(id)] ?? []).map((s) => ({ name: s.name, roll: s.roll, score: marksOf[id]?.[s.roll] ?? null })),
  setScore: async (id, roll, score) => { (marksOf[id] ??= {})[roll] = score; },
  announce: async (title, cls) => {
    (cls ? [cls] : Object.keys(rosters)).forEach((c) => sent.unshift({ title, cls: c, created_at: new Date(today()).toISOString(), students: rosters[c].length, seen: 0 }));
  },
  classes: async (date) => Object.entries(rosters).map(([cls, list]) => {
    // Before the teacher saves, the sample automatic morning has already marked three of Class 8 B.
    const marks = Object.values(sheets[`${cls}|${date}`] ?? (cls === 'Class 8 B' && times[cls] ? { 1: 'P', 2: 'P', 3: 'P' } : {}));
    return { cls, ...teaching[cls], auto: times[cls], until: untils[cls], shots: 10, photos: cls === 'Class 8 B' && times[cls] ? 8 : 0, students: list.length, marked: marks.length, present: marks.filter((v) => v !== 'A').length };
  }),
  roster: async (cls, date) => {
    // Sample of an automatic morning: 8 pictures of Class 8 B so far today.
    const auto = cls === 'Class 8 B' && times[cls] && date === dayIso(today());
    const students = (rosters[cls] ?? []).map((s, i) => {
      const seen = auto ? [7, 8, 0, 6, 1, 0][i % 6] : 0;
      return { ...s, photo: demoPhotos[s.id], has_photo: !!demoPhotos[s.id], seen, status: sheets[`${cls}|${date}`]?.[s.id] ?? (seen >= 2 ? 'P' : undefined), method: seen >= 2 ? 'camera' : undefined };
    });
    return { students, auto: times[cls], until: untils[cls], shots: 10, photos: auto ? 8 : 0 };
  },
  schedule: async ({ cls, time, until, all }) => {
    (all ? Object.keys(rosters) : [cls]).forEach((c) => { times[c] = time; untils[c] = until; });
  },
  live: async () => ({ urls: [] }),
  cameras: async () => ({ cameras: [...demoCameras], classes: Object.keys(rosters) }),
  discoverCameras: async () => ({ cameras: [{ ip: '192.168.1.11', name: 'CP Plus Cloud Camera', onvif_url: 'http://192.168.1.11:8000/onvif/device_service', rtsp_port: 5543 }] }),
  addCamera: async (cam) => {
    const row = { id: `cam-${Date.now()}`, name: cam.name, rtsp_url: cam.rtsp_url, cls: cam.cls ?? '' };
    demoCameras = [...demoCameras, row];
    return row;
  },
  updateCamera: async (id, patch) => {
    demoCameras = demoCameras.map((c) => (c.id === id ? { ...c, ...patch } : c));
    return demoCameras.find((c) => c.id === id);
  },
  deleteCamera: async (id) => { demoCameras = demoCameras.filter((c) => c.id !== id); },
  save: async ({ cls, date, marks }) => { sheets[`${cls}|${date}`] = Object.fromEntries(marks.map((m) => [m.student_id, m.status])); },
  register: async (cls) => { await wait(900); return sample(cls); },
  camera: async (cls) => { await wait(1800); return demoScan(cls); },
  classPhoto: async (cls) => { await wait(1200); return demoScan(cls); },
  addPhoto: async (id, file) => { demoPhotos[id] = file.uri; },
};

const real = {
  finance: (month) => api.finance(month),
  addFee: (fee) => api.addFee(fee),
  collectFee: (id, pay) => api.collectFee(id, pay),
  remindFee: (id) => api.remindFee(id),
  feeReceipt: async (id) => (await api.feeReceipt(id)).url,
  rejectReceipt: (id) => api.rejectReceipt(id),
  setStaffPay: (id, pay) => api.setStaffPay(id, pay),
  payStaff: (id, pay) => api.payStaff(id, pay),
  addCategory: (category) => api.addCategory(category),
  removeCategory: (id) => api.removeCategory(id),
  addExpense: (expense) => api.addExpense(expense),
  undoPayment: (id) => api.undoPayment(id),
  saveSchool: (school) => api.saveSchool(school),
  timetable: () => api.timetable(),
  salary: () => api.salary(),
  upi: () => api.upi(),
  saveUpi: (id) => api.saveUpi(id),
  announcements: () => api.announcements(),
  student: (id) => api.staffStudent(id),
  inbox: () => api.inbox(),
  file: async (kind, id, key) => (await api.staffFile(kind, id, key)).url,
  decideLeave: (id, status) => api.decideLeave(id, status),
  solveTicket: (id) => api.solveTicket(id),
  verifyFee: (id, status) => api.verifyFee(id, status),
  gradeWork: (student, key, grade) => api.gradeWork(student, key, grade),
  work: (cls) => api.staffWork(cls),
  addHomework: (homework) => api.addHomework(homework),
  homeworkFile: async (h) => (await api.homeworkFile(h.id)).url,
  addRule: (rule) => api.addRule(rule),
  deleteRule: (id) => api.deleteRule(id),
  addQuiz: (quiz) => api.addQuiz(quiz),
  scores: (id) => api.scores(id),
  setScore: (id, roll, score) => api.setScore(id, roll, score),
  announce: (title, cls) => api.announce(title, cls),
  classes: () => api.staffClasses(),
  roster: (cls, date) => api.roster(cls, date),
  schedule: (window) => api.setSchedule(window),
  live: (cls) => api.liveCamera(cls),
  cameras: () => api.cameras(),
  discoverCameras: () => api.discoverCameras(),
  addCamera: (cam) => api.addCamera(cam),
  updateCamera: (id, patch) => api.updateCamera(id, patch),
  deleteCamera: (id) => api.deleteCamera(id),
  save: (sheet) => api.saveAttendance(sheet),
  register: async (cls, date, file) => (await api.readRegister(cls, date, file)).marks,
  classPhoto: (cls, date, file) => api.classPhoto(cls, date, file),
  addPhoto: (id, file) => api.addStudentPhoto(id, file),
  // Ask for a reading, then wait for the school computer to answer. `alive` stops the wait when the screen closes.
  camera: async (cls, alive) => {
    const { id } = await api.cameraStart(cls);
    let misses = 0;
    for (let i = 0; i < 75 && alive(); i += 1) {
      await wait(2000);
      let r;
      try { r = await api.cameraStatus(id); misses = 0; } catch (e) { if ((misses += 1) > 3) throw e; continue; }
      if (r.status === 'done') return r;
      if (r.status === 'failed') throw new Error(r.note || 'The camera could not be read.');
    }
    throw new Error('The camera took too long. Try again or mark by hand.');
  },
};

export const staff = live ? real : demo;
