// Substitute lectures and exam seating. Live: the school server. Demo: a small sample school kept in memory.
import { api, live } from './api';
import * as data from './data';
import { dayIso } from './ui/dates';

export const schoolToday = () => (live ? new Date() : new Date(data.NOW.year, 11, data.NOW.date));
export const COLUMNS = 3;

// ---------- demo ----------
const T = [['t1', 'Neha Kapoor'], ['t2', 'Rohit Bansal'], ['t3', 'Simran Gill'], ['t4', 'Amit Sharma'], ['t5', 'Pooja Rani']].map(([id, name]) => ({ id, name }));
const teacherName = (id) => T.find((t) => t.id === id)?.name;
const PERIODS = [['08:30', '09:15'], ['09:15', '10:00'], ['10:45', '11:30'], ['11:30', '12:15']];
// For each teacher, the class and subject of each period ('' is free).
const WEEK = {
  t1: [['Class 8 B', 'math'], ['Class 7 A', 'math'], ['Class 9 A', 'math'], null],
  t2: [null, ['Class 8 B', 'sci'], ['Class 7 A', 'sci'], ['Class 9 A', 'sci']],
  t3: [['Class 7 A', 'eng'], null, ['Class 8 B', 'eng'], ['Class 7 A', 'math']],
  t4: [['Class 9 A', 'sst'], null, null, ['Class 8 B', 'math']],
  t5: [null, ['Class 9 A', 'pun'], null, null],
};
let leaves = [{ id: 'dl1', teacher_id: 't1', from_date: dayIso(schoolToday()), to_date: dayIso(schoolToday()), reason: 'Sick' }];
let covers = []; // { date, absent_id, start, substitute_id }
const away = (id, date) => leaves.some((l) => l.teacher_id === id && date >= l.from_date && date <= l.to_date);

function demoBoard(date = dayIso(schoolToday())) {
  const lectures = T.filter((t) => away(t.id, date)).flatMap((absent) => WEEK[absent.id].flatMap((p, i) => {
    if (!p) return [];
    const [cls, subject] = p;
    const [start, end] = PERIODS[i];
    const taken = covers.find((c) => c.date === date && c.absent_id === absent.id && c.start === start);
    const suggestions = T.filter((t) => t.id !== absent.id && !away(t.id, date) && !WEEK[t.id][i]
      && !covers.some((c) => c.date === date && c.start === start && c.substitute_id === t.id))
      .map((t) => {
        const mine = WEEK[t.id].filter(Boolean);
        const why = ['Free now'];
        let score = 100;
        if (mine.some((m) => m[0] === cls)) { score += 50; why.push('Teaches this class'); }
        if (mine.some((m) => m[1] === subject)) { score += 30; why.push('Same subject'); }
        if (mine.length <= 2) why.push('Light day');
        score -= 3 * mine.length + 5 * covers.filter((c) => c.substitute_id === t.id).length;
        const day = WEEK[t.id].map((m, n) => (n === i ? 'this' : covers.some((c) => c.date === date && c.substitute_id === t.id && c.start === PERIODS[n][0]) ? 'cover' : m ? 'busy' : 'free'));
        return { id: t.id, name: t.name, score, why, day };
      }).sort((a, b) => b.score - a.score).slice(0, 8);
    return [{ absent_id: absent.id, absent: absent.name, start, end, subject, cls, room: '', assigned: taken ? { id: taken.substitute_id, name: teacherName(taken.substitute_id) } : null, suggestions }];
  })).sort((a, b) => a.start.localeCompare(b.start));
  return { date, teachers: T, away: T.filter((t) => away(t.id, date)), lectures };
}

const CLASSES = { 'Class 7 A': 22, 'Class 8 B': 24, 'Class 9 A': 20 };
const NAMES = ['Anaya', 'Dev', 'Ishaan', 'Sara', 'Vivaan', 'Meher', 'Kabir', 'Riya', 'Arjun', 'Tara', 'Nikhil', 'Zoya'];
const pupils = Object.entries(CLASSES).flatMap(([cls, n]) => Array.from({ length: n }, (_, i) => ({
  cls, roll: String(i + 1), name: cls === 'Class 8 B' && i === 13 ? data.student.name : `${NAMES[i % NAMES.length]} ${'SKGMBR'[i % 6]}.`,
})));
const ROOMS = [{ name: 'Room 12', benches: 18, per: 2 }, { name: 'Room 08', benches: 15, per: 2 }, { name: 'Lab 1', benches: 12, per: 2 }];
const later = (n) => { const d = schoolToday(); d.setDate(d.getDate() + n); return dayIso(d); };
let papers = [1, 3].flatMap((n, k) => Object.keys(CLASSES).map((cls) => ({ date: later(n), cls, subject: k ? 'English' : 'Maths', start: '09:00' })));
const days = {}; // date -> { approved, rooms }

// The same rule as the server: one bench, different classes; the fuller class goes first.
function demoSeat(date) {
  const turn = Number(date.slice(8));
  const sitting = [...new Set(papers.filter((p) => p.date === date).map((p) => p.cls))];
  const queues = sitting.map((cls) => {
    const list = pupils.filter((p) => p.cls === cls);
    return list.map((_, i) => list[(i + turn * 5) % list.length]);
  });
  if (turn % 2) queues.reverse();
  const rooms = [];
  ROOMS.forEach((room, r) => {
    const seats = [];
    for (let bench = 0; bench < room.benches; bench += 1) {
      const two = queues.filter((q) => q.length).sort((a, b) => b.length - a.length).slice(0, 2);
      if (!two.length) break;
      if ((Math.floor(bench / COLUMNS) + (bench % COLUMNS)) % 2) two.reverse();
      two.forEach((q, side) => seats.push({ ...q.shift(), bench, side }));
    }
    if (seats.length) rooms.push({ room: room.name, per: 2, benches: room.benches, teacher: T[(r + turn) % T.length].name, seats });
  });
  return { approved: false, rooms, unplaced: queues.reduce((n, q) => n + q.length, 0) };
}
const released = (date) => days[date]?.approved && date <= later(1);

const demo = {
  board: async (date) => demoBoard(date),
  assign: async ({ date, absent_id, start, substitute_id }) => {
    covers = covers.filter((c) => !(c.date === date && c.absent_id === absent_id && c.start === start));
    if (substitute_id) covers.push({ date, absent_id, start, substitute_id });
  },
  addLeave: async ({ from, to, reason, teacher_id = 't1' }) => {
    if (leaves.some((l) => l.teacher_id === teacher_id && l.from_date <= to && l.to_date >= from)) throw new Error('Leave is already marked for these days');
    leaves.push({ id: `dl${Date.now()}`, teacher_id, from_date: from, to_date: to, reason });
    covers = covers.filter((c) => !(c.substitute_id === teacher_id && c.date >= from && c.date <= to));
  },
  removeLeave: async (id) => {
    const old = leaves.find((l) => l.id === id);
    leaves = leaves.filter((l) => l.id !== id);
    covers = covers.filter((c) => !(c.absent_id === old?.teacher_id && c.date >= old.from_date && c.date <= old.to_date));
  },
  // The demo teacher is Neha.
  duties: async () => ({
    leaves: leaves.filter((l) => l.teacher_id === 't1'),
    covers: covers.filter((c) => c.substitute_id === 't1').map((c) => {
      const i = PERIODS.findIndex((p) => p[0] === c.start);
      const [cls, subject] = WEEK[c.absent_id][i];
      return { on_date: c.date, start: c.start, end: PERIODS[i][1], cls, subject, room: '', absent: teacherName(c.absent_id) };
    }),
    exams: Object.keys(days).filter(released).flatMap((date) => days[date].rooms.filter((r) => r.teacher === 'Neha Kapoor').map((r) => ({ on_date: date, room: r.room }))),
    plans: Object.keys(days).filter(released).sort(),
    news: [],
  }),
  exams: async () => {
    const dates = [...new Set(papers.map((p) => p.date))].sort();
    return {
      students: pupils.length,
      classes: Object.keys(CLASSES),
      rooms: ROOMS,
      papers: [...papers].sort((a, b) => a.date.localeCompare(b.date)).map((p) => ({ ...p, students: CLASSES[p.cls] })),
      days: dates.filter((d) => days[d]).map((date) => ({
        date, approved: days[date].approved, released: released(date), unplaced: days[date].unplaced, no_teacher: 0,
        rooms: days[date].rooms.length, seated: days[date].rooms.reduce((n, r) => n + r.seats.length, 0),
      })),
    };
  },
  upload: async (list) => {
    list.forEach((p) => {
      papers = [...papers.filter((x) => !(x.date === p.date && x.cls === p.cls)), { start: '09:00', ...p }];
      delete days[p.date];
    });
  },
  removePaper: async (date, cls) => { papers = papers.filter((p) => !(p.date === date && p.cls === cls)); delete days[date]; },
  generate: async () => {
    const open = [...new Set(papers.map((p) => p.date))].filter((d) => !days[d]?.approved);
    if (!open.length) throw new Error('There is nothing new to seat');
    open.forEach((d) => { days[d] = demoSeat(d); });
  },
  approve: async () => {
    const open = Object.values(days).filter((d) => !d.approved);
    open.forEach((d) => { d.approved = !d.unplaced; });
    return { approved: open.filter((d) => d.approved).length, held: open.filter((d) => !d.approved).length };
  },
  examDay: async (date) => ({ date, columns: COLUMNS, rooms: days[date]?.rooms ?? [] }),
  myExams: async () => ({
    columns: COLUMNS,
    papers: papers.filter((p) => p.cls === 'Class 8 B').sort((a, b) => a.date.localeCompare(b.date)).map((p) => {
      let seat = null;
      if (released(p.date)) {
        days[p.date].rooms.forEach((r) => {
          const me = r.seats.find((s) => s.name === data.student.name);
          if (me) seat = { room: r.room, bench: me.bench, side: me.side, per: r.per, benches: r.benches, teacher: r.teacher, others: r.seats.map(({ bench, side, cls, roll }) => ({ bench, side, cls, roll })) };
        });
      }
      return { date: p.date, subject: p.subject, start: p.start, seat };
    }),
  }),
};

export const school = live ? {
  board: api.coverBoard, assign: api.assignCover, addLeave: api.addTeacherLeave, removeLeave: api.removeTeacherLeave, duties: api.duties,
  exams: api.exams, upload: api.uploadDatesheet, removePaper: api.removePaper, generate: api.generateSeating, approve: api.approveSeating,
  examDay: api.examDay, myExams: api.myExams,
} : demo;
