// Office data. Live: the school server. Demo: sample people kept in memory until the app restarts.
import { api, live } from './api';
import * as data from './data';
import { demoAcademics } from './academics';

const password = (dob) => dob.split('-').reverse().join('');
let n = 0;
const uid = () => `demo-${++n}`;
const person = (kind, p) => ({
  id: uid(), kind, cls: '', roll: '', adm: '', emp_id: '', parent: '', phone: '', email: '', blood: '', route: '', dob: '2012-03-05',
  must_change: false, login_sent_at: null, incharge: [], ...p,
});
let students = [
  ...data.classmates.map((m, i) => person('student', { name: m.name, roll: m.roll, cls: 'Class 8 B', adm: `ADM-${2041 + i}`, route: i % 2 ? 'Route 7' : '' })),
  ...['Anaya Singh', 'Dev Malhotra', 'Ishaan Verma'].map((name, i) => person('student', { name, roll: String(i + 1), cls: 'Class 7 A', adm: `ADM-${2101 + i}` })),
];
let teachers = [
  person('teacher', { name: 'Neha Kapoor', emp_id: 'TCH-101', incharge: ['Class 8 B'], dob: '1990-07-14' }),
  person('teacher', { name: 'Rohit Bansal', emp_id: 'TCH-102', dob: '1987-01-22' }),
];
let left = [];
let classes = [...Array.from({ length: 12 }, (_, i) => `Class ${i + 1} A`), 'Class 8 B'];
let routes = [{ id: 'r7', name: 'Route 7', bus_no: 'PB 10 AB 1234', driver: 'Harpreet Singh', driver_phone: '98765 00000', pickup: '07:15', stops: 'Model Town, Civil Lines' }];

const everyone = () => [...students, ...teachers, ...left];
const find = (id) => everyone().find((p) => p.id === id);
const drop = (id) => { students = students.filter((p) => p.id !== id); teachers = teachers.filter((p) => p.id !== id); left = left.filter((p) => p.id !== id); };
const login = (p) => ({ id: p.id, login: p.adm || p.emp_id, password: password(p.dob), sent: [], problem: 'Demo: no email is sent' });
const byClass = (cls) => teachers.find((t) => t.incharge.includes(cls));

const academics = demoAcademics({
  teachers: () => teachers,
  move: (cls, ids) => { students = students.map((s) => (ids.includes(s.id) && s.cls !== cls ? { ...s, cls, roll: '' } : s)); },
});

const demo = {
  ...academics,
  overview: async () => ({
    students: students.length, teachers: teachers.length, present: students.length - 2, marked: students.length,
    complaints: 1, leaves: 1, cameras: 1, routes: routes.length,
    classes: classes.map((cls) => ({ cls, students: students.filter((s) => s.cls === cls).length, teacher: byClass(cls)?.name ?? null, teacher_id: byClass(cls)?.id ?? null })),
  }),
  people: async (kind) => (kind === 'student' ? [...students] : kind === 'teacher' ? [...teachers] : [...left]),
  add: async (kind, p) => {
    const list = kind === 'student' ? students : teachers;
    const key = kind === 'student' ? 'adm' : 'emp_id';
    const next = Math.max(100, ...[...list, ...left].map((x) => Number(x[key].replace(/\D/g, '')) || 0)) + 1;
    const made = person(kind, { ...p, [key]: p[key] || `${kind === 'student' ? 'ADM' : 'TCH'}-${next}`, incharge: kind === 'teacher' && p.cls ? [p.cls] : [], cls: kind === 'student' ? p.cls : '' });
    if (everyone().some((x) => (x.adm || x.emp_id).toLowerCase() === made[key].toLowerCase())) throw new Error('This login ID is already used');
    if (made.cls && !classes.includes(made.cls)) classes = [...classes, made.cls];
    if (kind === 'student') students = [...students, made];
    else teachers = [...teachers, made];
    return login(made);
  },
  update: async (id, p) => { Object.assign(find(id), p, find(id).kind === 'teacher' ? { cls: '' } : {}); },
  remove: async (id) => { const p = find(id); drop(id); left = [...left, { ...p, incharge: [] }]; },
  restore: async (id) => { const p = find(id); drop(id); if (p.kind === 'student') students = [...students, p]; else teachers = [...teachers, p]; },
  erase: async (id) => drop(id),
  sendLogin: async (id) => login(find(id)),
  addClass: async (name) => { if (!classes.includes(name)) classes = [...classes, name]; },
  removeClass: async (name) => {
    if (students.some((s) => s.cls === name)) throw new Error('Move its students to another class first');
    classes = classes.filter((c) => c !== name);
  },
  setTeacher: async (cls, id) => { teachers = teachers.map((t) => ({ ...t, incharge: t.incharge.filter((c) => c !== cls).concat(t.id === id ? [cls] : []) })); },
  routes: async () => routes.map((r) => ({ ...r, riders: students.filter((s) => s.route === r.name).length, away: 0 })),
  saveRoute: async (r) => {
    const old = routes.find((x) => x.id === r.id);
    if (routes.some((x) => x.id !== r.id && x.name.toLowerCase() === r.name.toLowerCase())) throw new Error('A route with this name exists');
    if (old) students = students.map((s) => (s.route === old.name ? { ...s, route: r.name } : s));
    routes = old ? routes.map((x) => (x.id === r.id ? r : x)) : [...routes, { ...r, id: uid() }];
  },
  removeRoute: async (id) => {
    const old = routes.find((x) => x.id === id);
    students = students.map((s) => (s.route === old?.name ? { ...s, route: '' } : s));
    routes = routes.filter((x) => x.id !== id);
  },
};

export const office = live
  ? {
    overview: api.adminOverview, people: api.adminPeople, add: api.addPerson, update: api.updatePerson, remove: api.removePerson,
    restore: api.restorePerson, erase: api.erasePerson, sendLogin: api.sendLogin, addClass: api.addClass, removeClass: api.removeClass,
    setTeacher: api.setClassTeacher, school: api.school, saveSchool: api.saveSchoolProfile, classDetail: api.adminClass,
    setSubject: api.setSubjectTeacher, moveStudents: api.moveStudents, saveTimetable: api.saveTimetable, readImport: api.readImport, routes: api.busRoutes, saveRoute: api.saveRoute, removeRoute: api.removeRoute,
  }
  : demo;
