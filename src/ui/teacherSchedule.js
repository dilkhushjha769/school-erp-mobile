// Teacher schedule & payroll display helpers.
// Used by the Teacher Home, Timetable, Profile, and Salary screens so they share one clean source.
import { NOW } from '../data';

export const TEACHER_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TEACHER_TIMETABLE = {
  Mon: [
    { start: '08:30', end: '09:15', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '09:15', end: '10:00', subject: 'math', cls: 'Class 7 A', room: 'Room 08' },
    { start: '10:00', end: '10:45', subject: 'brk', cls: 'Break', room: 'Staff Room' },
    { start: '10:45', end: '11:30', subject: 'sci', cls: 'Class 7 A', room: 'Lab 2' },
    { start: '11:30', end: '12:15', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '12:15', end: '13:00', subject: 'comp', cls: 'Class 8 B', room: 'Comp Lab' },
  ],
  Tue: [
    { start: '08:30', end: '09:15', subject: 'math', cls: 'Class 7 A', room: 'Room 08' },
    { start: '09:15', end: '10:00', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '10:00', end: '10:45', subject: 'brk', cls: 'Break', room: 'Staff Room' },
    { start: '10:45', end: '11:30', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '11:30', end: '12:15', subject: 'sci', cls: 'Class 7 A', room: 'Lab 2' },
  ],
  Wed: [
    { start: '08:30', end: '09:15', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '09:15', end: '10:00', subject: 'sci', cls: 'Class 7 A', room: 'Lab 2' },
    { start: '10:00', end: '10:45', subject: 'brk', cls: 'Break', room: 'Staff Room' },
    { start: '10:45', end: '11:30', subject: 'math', cls: 'Class 7 A', room: 'Room 08' },
    { start: '11:30', end: '12:15', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
  ],
  Thu: [
    { start: '08:30', end: '09:15', subject: 'sci', cls: 'Class 7 A', room: 'Lab 2' },
    { start: '09:15', end: '10:00', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '10:00', end: '10:45', subject: 'brk', cls: 'Break', room: 'Staff Room' },
    { start: '10:45', end: '11:30', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '11:30', end: '12:15', subject: 'math', cls: 'Class 7 A', room: 'Room 08' },
  ],
  Fri: [
    { start: '08:30', end: '09:15', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '09:15', end: '10:00', subject: 'math', cls: 'Class 7 A', room: 'Room 08' },
    { start: '10:00', end: '10:45', subject: 'brk', cls: 'Break', room: 'Staff Room' },
    { start: '10:45', end: '11:30', subject: 'sci', cls: 'Class 7 A', room: 'Lab 2' },
  ],
  Sat: [
    { start: '08:30', end: '09:15', subject: 'math', cls: 'Class 8 B', room: 'Room 12' },
    { start: '09:15', end: '10:00', subject: 'sci', cls: 'Class 7 A', room: 'Lab 2' },
  ],
};

export const toMins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

export function getTodayPeriods() {
  const day = TEACHER_TIMETABLE[NOW.day] ? NOW.day : 'Mon';
  return { day, list: TEACHER_TIMETABLE[day] };
}

export function getCurrentAndNext() {
  const { day, list } = getTodayPeriods();
  const current = list.find((p) => NOW.minutes >= toMins(p.start) && NOW.minutes < toMins(p.end)) ?? null;
  const upcoming = list.filter((p) => p.subject !== 'brk' && toMins(p.start) > NOW.minutes);
  const next = current
    ? list.slice(list.indexOf(current) + 1).find((p) => p.subject !== 'brk') ?? null
    : upcoming[0] ?? null;
  return { day, list, current, next, upcoming };
}

export const TEACHER_SALARY = {
  month: 'December 2026',
  status: 'Paid',
  paidOn: '28 Dec 2026',
  net: 52400,
  earnings: [
    ['Basic pay', 36000],
    ['HRA', 12000],
    ['Allowances', 8400],
  ],
  deductions: [
    ['PF', 2800],
    ['Professional tax', 1200],
  ],
  history: [
    { month: 'December 2026', net: 52400, date: '28 Dec', status: 'Paid' },
    { month: 'November 2026', net: 52400, date: '28 Nov', status: 'Paid' },
    { month: 'October 2026', net: 52400, date: '29 Oct', status: 'Paid' },
    { month: 'September 2026', net: 50900, date: '28 Sep', status: 'Paid' },
  ],
};

export const TEACHER_META = {
  empId: 'TCH-204',
  subject: 'Maths & Science',
  batch: 'Class 8 B',
  joined: '10 Apr 2022',
  email: 'teacher@school.edu',
  phone: '+91 98765 43210',
};
