// Classes, sections, subjects and timetables: helpers, and the sample data used without a school server.
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { live } from './api';
import { timetable as sample, classes as sampleClasses } from './data';
import { useStore } from './store';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const GRADES = Array.from({ length: 12 }, (_, i) => i + 1);

// "Class 8 B" is grade 8, section B. Other names (Nursery, UKG) have no grade.
export const gradeOf = (cls) => Number(/^Class (\d{1,2})(?: |$)/.exec(cls)?.[1] ?? 0);
export const sectionOf = (cls) => cls.replace(/^Class \d{1,2} ?/, '') || 'A';
export const nextSection = (names) => [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((l) => !names.some((n) => sectionOf(n) === l));

// The usual subjects of each stage of an Indian school. Any other one can still be added.
export const subjectsFor = (grade) => (grade === 0 ? ['eng', 'hin', 'math', 'art', 'pe']
  : grade <= 5 ? ['eng', 'hin', 'math', 'evs', 'comp', 'art', 'pe']
    : grade <= 8 ? ['eng', 'hin', 'math', 'sci', 'sst', 'san', 'pun', 'comp', 'art', 'pe']
      : grade <= 10 ? ['eng', 'hin', 'math', 'sci', 'sst', 'pun', 'comp', 'pe']
        : ['eng', 'phy', 'chem', 'math', 'bio', 'comp', 'acc', 'bst', 'eco', 'pe']);

const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const clockText = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// The day's periods from the school profile. Lunch is a period with the subject "brk".
export function bell({ day_start, period_mins, periods, lunch_after, lunch_mins }) {
  const out = [];
  let at = mins(day_start);
  for (let i = 1; i <= periods; i++) {
    out.push({ no: i, start: clockText(at), end: clockText(at + period_mins) });
    at += period_mins;
    if (i === lunch_after && i < periods && lunch_mins) {
      out.push({ start: clockText(at), end: clockText(at + lunch_mins), lunch: true });
      at += lunch_mins;
    }
  }
  return out;
}

// ---------- demo ----------

let school = {
  name: 'EduFlow Public School', address: 'Model Town, Ludhiana, Punjab', lat: null, lng: null, phone: '0161 400 0000', email: 'office@school.edu', website: '',
  principal: 'Dr. Meera Sharma', board: 'CBSE', affiliation_no: '', udise: '', session: '2026-27',
  day_start: '08:00', period_mins: 40, periods: 8, lunch_after: 4, lunch_mins: 30,
};

const row = (cls, day, start, end, subject, teacher_id, room = '') => ({ cls, day, start, end, subject, teacher_id, room });
// Class 8 B starts with the sample week the student panel has always shown.
let table = DAYS.flatMap((d, i) => sample[d].map((p) => row('Class 8 B', i + 1, p.start, p.end, p.subject, p.subject === 'math' ? 'demo-neha' : null, p.room)));
let teaching = [];
let names = () => Object.fromEntries(sampleClasses.map((c) => [c.id, c.teacher]));
let staffList = () => [];

const withNames = (rows) => {
  const list = staffList();
  const fallback = names();
  return rows.map((r) => ({ ...r, teacher: list.find((t) => t.id === r.teacher_id)?.name ?? fallback[r.subject] ?? '' }));
};
const sorted = (rows) => [...rows].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
const overlaps = (a, b) => a.day === b.day && a.start < b.end && b.start < a.end;

export function demoAcademics({ teachers, move }) {
  staffList = teachers;
  // The first sample teacher takes maths in 8 B.
  const first = () => teachers()[0]?.id;
  const own = (rows) => rows.map((r) => (r.teacher_id === 'demo-neha' ? { ...r, teacher_id: first() } : r));
  table = own(table);
  teaching = [{ cls: 'Class 8 B', subject: 'math', teacher_id: first() }];
  return {
    school: async () => ({ ...school }),
    saveSchool: async (s) => { school = { ...s }; },
    classDetail: async (cls) => ({ subjects: teaching.filter((t) => t.cls === cls), timetable: withNames(sorted(table.filter((r) => r.cls === cls))) }),
    setSubject: async (cls, subject, teacher_id) => {
      const mine = table.filter((r) => r.cls === cls && r.subject === subject);
      if (teacher_id && table.some((r) => r.teacher_id === teacher_id && (r.cls !== cls || r.subject !== subject) && mine.some((m) => overlaps(m, r)))) {
        throw new Error('This teacher has another class at that time');
      }
      teaching = [...teaching.filter((t) => t.cls !== cls || t.subject !== subject), ...(teacher_id ? [{ cls, subject, teacher_id }] : [])];
      table = table.map((r) => (r.cls === cls && r.subject === subject ? { ...r, teacher_id } : r));
    },
    moveStudents: async (cls, ids) => move(cls, ids),
    saveTimetable: async ({ cls, days, periods }) => {
      const next = days.flatMap((day) => periods.map((p) => row(cls, day, p.start, p.end, p.subject, p.subject === 'brk' ? null : p.teacher_id, p.room)));
      if (next.some((n) => n.teacher_id && table.some((r) => r.cls !== cls && r.teacher_id === n.teacher_id && overlaps(r, n)))) {
        throw new Error('A teacher here has another class at the same time');
      }
      table = [...table.filter((r) => r.cls !== cls || !days.includes(r.day)), ...next];
    },
    readImport: async ({ file }) => {
      if (file && /\.(csv|txt|tsv)$/i.test(file.name)) return { text: await (await fetch(file.uri)).text() };
      throw new Error('Demo reads CSV or pasted lists. Excel, photo and Google Sheets need the school server.');
    },
  };
}

// The demo teacher's week: periods given to them in class timetables, then the older sample ones.
export function demoTeacherWeek(older) {
  const me = staffList()[0]?.id;
  const mine = table.filter((r) => r.teacher_id === me);
  return sorted([...mine, ...older.filter((o) => !mine.some((m) => overlaps(m, o)))]);
}

// The signed-in student's week, as rows with `day` 1 (Monday) to 6.
export function useMyTimetable() {
  const { timetable, profile } = useStore();
  const [demo, setDemo] = useState([]);
  useFocusEffect(useCallback(() => {
    if (!live) setDemo(withNames(sorted(table.filter((r) => r.cls === (profile?.cls ?? 'Class 8 B')))));
  }, [profile?.cls]));
  return live ? timetable : demo;
}
