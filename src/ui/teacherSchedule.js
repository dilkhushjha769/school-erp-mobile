// Timetable and pay helpers, with the sample data used when there is no school server.
import { live } from '../api';
import { NOW } from '../data';

export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const toMins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

// The real clock with a school server, the fixed demo time without one. `day` is 1 (Monday) to 7.
export function clock() {
  if (!live) return { day: WEEK.indexOf(NOW.day) + 1, minutes: NOW.minutes };
  const d = new Date();
  return { day: d.getDay() || 7, minutes: d.getHours() * 60 + d.getMinutes() };
}

// Today's periods, the one running now and the teaching periods still to come.
export function dayPlan(rows, { day, minutes } = clock()) {
  const list = rows.filter((p) => p.day === day);
  const current = list.find((p) => minutes >= toMins(p.start) && minutes < toMins(p.end)) ?? null;
  const upcoming = list.filter((p) => p.subject !== 'brk' && toMins(p.start) > minutes);
  return { list, current, upcoming, minutes };
}

const period = (start, end, subject, cls, room) => ({ start, end, subject, cls, room });
const A = 'Class 8 B';
const B = 'Class 7 A';
const morning = [period('08:30', '09:15', 'math', A, 'Room 12'), period('09:15', '10:00', 'math', B, 'Room 08'), period('10:00', '10:45', 'brk', '', 'Staff room')];
const later = [
  [period('10:45', '11:30', 'sci', B, 'Lab 2'), period('11:30', '12:15', 'math', A, 'Room 12')],
  [period('10:45', '11:30', 'math', A, 'Room 12'), period('11:30', '12:15', 'sci', B, 'Lab 2')],
];
export const demoTimetable = WEEK.flatMap((_, i) => [...morning, ...later[i % 2]].map((p) => ({ ...p, day: i + 1 })));

const earnings = [['Basic pay', 36000], ['HRA', 12000], ['Allowances', 8400]];
const deductions = [['PF', 2800], ['Professional tax', 1200]];
export const demoSalary = ['12', '11', '10'].map((m) => ({ month: `2026-${m}-01`, earnings, deductions, paid_on: `2026-${m}-28` }));

export const demoTeacher = {
  name: 'Teacher', emp_id: 'TCH-204', joined_on: '2022-04-10', email: 'teacher@school.edu', phone: '+91 98765 43210',
};
