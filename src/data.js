// Sample data. Replace with your API responses.
// "Now" is fixed so the demo always shows a school day.
export const NOW = { day: 'Tue', date: 15, month: 'December', year: 2026, minutes: 10 * 60 + 20 };

export const student = { name: 'Aarav Sharma', cls: 'Class 8 B', roll: '14', adm: 'ADM-2041', parent: 'Neha Sharma', phone: '98XXX XXX10', blood: 'B+', route: 'Route 7' };

const P = (start, end, subject, room) => ({ start, end, subject, room });
const day = (s) => [
  P('08:30', '09:15', s[0], '12'), P('09:15', '10:00', s[1], '12'), P('10:00', '10:45', s[2], 'Lab 1'),
  P('10:45', '11:05', 'brk', 'Ground'), P('11:05', '11:50', s[3], '12'), P('11:50', '12:35', s[4], 'Lab 2'),
];
export const timetable = {
  Mon: day(['eng', 'math', 'sci', 'sst', 'pun']), Tue: day(['math', 'eng', 'sci', 'sst', 'comp']),
  Wed: day(['sci', 'math', 'pun', 'eng', 'sst']), Thu: day(['math', 'sst', 'comp', 'sci', 'eng']),
  Fri: day(['pun', 'sci', 'math', 'comp', 'eng']), Sat: day(['math', 'eng', 'sci', 'sst', 'pun']).slice(0, 3),
};

export const classes = [
  { id: 'math', teacher: 'Mrs. Kaur', done: 9, total: 14, topic: 'Linear equations' },
  { id: 'sci', teacher: 'Mr. Verma', done: 11, total: 16, topic: 'Force and pressure' },
  { id: 'eng', teacher: 'Ms. Dsouza', done: 8, total: 12, topic: 'Reported speech' },
  { id: 'sst', teacher: 'Mr. Singh', done: 10, total: 18, topic: 'The judiciary' },
  { id: 'comp', teacher: 'Ms. Gill', done: 6, total: 9, topic: 'HTML tables' },
  { id: 'pun', teacher: 'Mrs. Sandhu', done: 7, total: 11, topic: 'Grammar' },
];

export const assignments = [
  { id: 'a1', subject: 'math', title: 'Exercise 2.4', due: 'Today', done: false },
  { id: 'a2', subject: 'sci', title: 'Friction lab report', due: 'Thu, 17 Dec', done: false },
  { id: 'a3', subject: 'eng', title: 'Letter to the editor', due: 'Fri, 18 Dec', done: false },
  { id: 'a4', subject: 'sst', title: 'Map work: rivers', due: '11 Dec', done: true, grade: 'A' },
  { id: 'a5', subject: 'comp', title: 'Make a web page', due: '8 Dec', done: true, grade: 'A+' },
];

export const todos = [
  { id: 't1', text: 'Pack sports uniform', done: false },
  { id: 't2', text: 'Revise maths formulas', done: false },
  { id: 't3', text: 'Get diary signed', done: true },
];

// Keys are December dates. Weekends are blank.
export const attendance = { 1: 'P', 2: 'P', 3: 'P', 4: 'A', 7: 'P', 8: 'P', 9: 'L', 10: 'P', 11: 'P', 14: 'P', 15: 'P' };

export const marks = {
  'Unit test 1': { math: 42, sci: 39, eng: 44, sst: 36, comp: 47, pun: 40 },
  'Half yearly': { math: 45, sci: 41, eng: 43, sst: 38, comp: 48, pun: 42 },
};
export const MAX = 50;

export const events = [
  { date: 18, title: 'Annual sports day', type: 'Event' },
  { date: 22, title: 'Parent teacher meeting', type: 'Meeting' },
  { date: 25, title: 'Christmas', type: 'Holiday' },
  { date: 28, title: 'Winter break begins', type: 'Holiday' },
];

export const stops = [
  { name: 'School', time: '13:45', x: 40, y: 220 },
  { name: 'Clock Tower', time: '14:00', x: 110, y: 150 },
  { name: 'Model Town', time: '14:12', x: 210, y: 160 },
  { name: 'Your stop', time: '14:20', x: 290, y: 60 },
];
export const bus = { number: 'PB 10 AB 1234', driver: 'Harjit Singh', phone: '+910000000000' };
