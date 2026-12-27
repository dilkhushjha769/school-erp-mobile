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

// Set to false once these are your school's real dates and timings (also used by the PDFs).
export const SAMPLE_SCHEDULE = true;
export const events = [
  { date: '2026-08-15', title: 'Independence Day', type: 'Holiday' },
  { date: '2026-10-02', title: 'Gandhi Jayanti', type: 'Holiday' },
  { date: '2026-12-18', title: 'Annual sports day', type: 'Event' },
  { date: '2026-12-22', title: 'Parent teacher meeting', type: 'Meeting' },
  { date: '2026-12-25', title: 'Christmas', type: 'Holiday' },
  { date: '2026-12-28', title: 'Winter break begins', type: 'Holiday' },
  { date: '2027-01-26', title: 'Republic Day', type: 'Holiday' },
];

// Sample coordinates (Ludhiana). Replace with your school's real stops.
export const stops = [
  { name: 'School', time: '13:45', lat: 30.901, lng: 75.8573 },
  { name: 'Clock Tower', time: '14:00', lat: 30.9127, lng: 75.8537 },
  { name: 'Model Town', time: '14:12', lat: 30.8865, lng: 75.8415 },
  { name: 'Your stop', time: '14:20', lat: 30.877, lng: 75.836 },
];
export const bus = { number: 'PB 10 AB 1234', driver: 'Harjit Singh', phone: '+910000000000' };

export const fees = [
  { id: 'f1', title: 'Term 1', amount: 12000, date: 'Paid 8 Apr', status: 'Paid' },
  { id: 'f2', title: 'Term 2', amount: 12000, date: 'Paid 5 Aug', status: 'Paid' },
  { id: 'f3', title: 'Term 3', amount: 12000, date: 'Due 20 Dec', status: 'Due' },
];

// Documents the class teacher asks every student for.
export const docTypes = [
  ['id', 'Aadhaar / ID', 'card-outline'], ['birth', 'Birth certificate', 'ribbon-outline'],
  ['photo', 'Passport photo', 'image-outline'], ['medical', 'Medical record', 'medkit-outline'],
  ['address', 'Address proof', 'home-outline'],
];

export const leaves = [{ id: 'l1', reason: 'Sick', from: 4, to: 4, status: 'Approved' }];
export const tickets = [{ id: 'h1', kind: 'Complaint', topic: 'Bus', text: 'Bus came late', status: 'Solved' }];
export const notices = [
  { id: 'n1', type: 'fee', title: 'Term 3 fee due 20 Dec', time: 'Today', href: '/fees?focus=f3', action: 'Pay now', read: false },
  { id: 'n2', type: 'work', title: 'Upload friction lab report', time: 'Today', href: '/assignments?focus=a2', action: 'Upload', read: false },
  { id: 'n3', type: 'doc', title: 'Medical record needed', time: 'Today', href: '/documents?focus=medical', action: 'Add file', read: false },
  { id: 'n4', type: 'event', title: 'Sports day on 18 Dec', time: 'Yesterday', href: '/calendar?focus=18', action: 'View', read: false },
  { id: 'n5', type: 'leave', title: 'Sick leave approved', time: '4 Dec', href: '/leave?focus=l1', action: 'View', read: true },
];

export const quizzes = [
  { id: 'q1', subject: 'math', title: 'Equations quiz', date: '21 Dec', max: 20 },
  { id: 'q2', subject: 'math', title: 'Squares and roots', date: '4 Dec', max: 20, score: 17 },
  { id: 'q3', subject: 'sci', title: 'Force quiz', date: '9 Dec', max: 20, score: 15 },
  { id: 'q4', subject: 'eng', title: 'Grammar quiz', date: '7 Dec', max: 10, score: 9 },
  { id: 'q5', subject: 'comp', title: 'HTML basics', date: '23 Dec', max: 10 },
];
export const classmates = [
  { name: 'Aarav Sharma', roll: '14', me: true }, { name: 'Diya Patel', roll: '8' }, { name: 'Harleen Kaur', roll: '11' },
  { name: 'Kabir Mehta', roll: '17' }, { name: 'Meera Joshi', roll: '19' }, { name: 'Rohan Gupta', roll: '24' },
];

// Set EXPO_PUBLIC_SCHOOL_NAME in .env to show your school's name.
export const SCHOOL_NAME = process.env.EXPO_PUBLIC_SCHOOL_NAME || 'Your School Name';
