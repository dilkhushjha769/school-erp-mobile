// Sample school money for the demo. It lasts until the app restarts.
const fee = (id, student, cls, title, amount, due_on) => ({ id, student, cls, title, amount, due_on, status: 'Due' });
let dues = [
  fee('f1', 'Aarav Sharma', 'Class 8 B', 'Term 3', 12500, '2026-12-20'),
  fee('f2', 'Diya Kapoor', 'Class 8 B', 'Term 3', 12500, '2026-12-20'),
  fee('f3', 'Sara Khan', 'Class 7 A', 'Bus, December', 1800, '2027-01-05'),
];
let staffList = [
  { id: 's1', name: 'Neha Verma', salary: 48000, upi_id: 'neha.verma@okbank' },
  { id: 's2', name: 'Rohit Mehta', salary: 42000, upi_id: '' },
  { id: 's3', name: 'Simran Kaur', salary: 39000, upi_id: 'simran@okbank' },
];
let categories = [
  ['c1', 'Electricity', 'flash', '#B86E00'], ['c2', 'Transport', 'bus', '#0F766E'],
  ['c3', 'Supplies', 'pencil', '#0E7C99'], ['c4', 'Repairs', 'construct', '#C23A78'],
].map(([id, name, icon, color]) => ({ id, name, icon, color }));
let school = { name: 'School', upi_id: 'school@okbank' };
const row = (id, kind, amount, party, title, paid_on, more) => ({ id, kind, amount, party, title, paid_on, method: 'Bank', reference: '', ...more });
let payments = [
  row('p1', 'fee', 126000, 'Class 8', 'Term 2', '2026-12-03'),
  row('p2', 'expense', 18400, '', 'November bill', '2026-12-08', { category_id: 'c1' }),
  row('p3', 'expense', 32000, '', 'Diesel', '2026-12-12', { category_id: 'c2', method: 'UPI' }),
  row('p4', 'expense', 6500, '', 'Chalk and paper', '2026-12-15', { category_id: 'c3', method: 'Cash' }),
  row('p5', 'salary', 39000, 'Simran Kaur', 'Salary', '2026-12-24', { teacher_id: 's3', month: '2026-12' }),
];
// Earlier months, as totals only.
const history = { '2026-07': [198000, 162000], '2026-08': [142000, 151000], '2026-09': [176000, 149000], '2026-10': [215000, 171000], '2026-11': [164000, 158000] };

const today = '2026-12-31';
const next = () => `p${Date.now()}`;
const shift = (month, by) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const total = (list) => list.reduce((a, p) => a + p.amount, 0);
const inMonth = (month) => payments.filter((p) => p.paid_on.startsWith(month));

export const financeDemo = {
  finance: async (month) => {
    const rows = inMonth(month);
    const of = (kind) => total(rows.filter((p) => p.kind === kind));
    return {
      income: of('fee'), salaries: of('salary'), expenses: of('expense'),
      trend: [-5, -4, -3, -2, -1, 0].map((by) => {
        const m = shift(month, by);
        const list = inMonth(m);
        if (history[m] && !list.length) return { month: m, in: history[m][0], out: history[m][1] };
        return { month: m, in: total(list.filter((p) => p.kind === 'fee')), out: total(list.filter((p) => p.kind !== 'fee')) };
      }),
      dues: [...dues],
      staff: staffList.map((s) => {
        const paid = payments.find((p) => p.teacher_id === s.id && p.month === month);
        return { ...s, net: paid?.amount ?? s.salary, paid_on: paid?.paid_on ?? null, payment_id: paid?.id ?? null };
      }),
      categories: categories.map((c) => ({ ...c, spent: total(rows.filter((p) => p.category_id === c.id)) })).sort((a, b) => b.spent - a.spent),
      recent: rows.map((p) => {
        const c = categories.find((x) => x.id === p.category_id);
        return { ...p, category: c?.name, icon: c?.icon, color: c?.color };
      }).sort((a, b) => b.paid_on.localeCompare(a.paid_on)),
      classes: ['Class 7 A', 'Class 8 B'],
      students: [{ id: '14', name: 'Aarav Sharma', cls: 'Class 8 B' }, { id: '12', name: 'Sara Khan', cls: 'Class 7 A' }],
      school,
    };
  },
  addFee: async ({ cls, student_id, title, amount, due_on }) => {
    const who = student_id ? [[student_id === '14' ? 'Aarav Sharma' : 'Sara Khan', student_id === '14' ? 'Class 8 B' : 'Class 7 A']]
      : (cls === 'Class 8 B' ? ['Aarav Sharma', 'Diya Kapoor'] : ['Sara Khan', 'Dev Malhotra']).map((n) => [n, cls]);
    dues = [...dues, ...who.map(([name, c], i) => fee(`f${Date.now()}${i}`, name, c, title, amount, due_on))];
  },
  collectFee: async (id, { method, reference }) => {
    const f = dues.find((x) => x.id === id);
    if (!f) throw new Error('Already paid');
    dues = dues.filter((x) => x !== f);
    payments = [...payments, row(next(), 'fee', f.amount, f.student, f.title, today, { method, reference, due: f })];
  },
  remindFee: async () => {},
  feeReceipt: async () => null,
  rejectReceipt: async (id) => { dues = dues.map((d) => (d.id === id ? { ...d, status: 'Due' } : d)); },
  setStaffPay: async (id, pay) => { staffList = staffList.map((s) => (s.id === id ? { ...s, ...pay } : s)); },
  payStaff: async (id, { method, reference, month }) => {
    if (payments.some((p) => p.teacher_id === id && p.month === month)) throw new Error('Already paid');
    const s = staffList.find((x) => x.id === id);
    payments = [...payments, row(next(), 'salary', s.salary, s.name, 'Salary', today, { method, reference, teacher_id: id, month })];
  },
  addCategory: async (c) => {
    if (categories.some((x) => x.name.toLowerCase() === c.name.toLowerCase())) throw new Error('This category exists');
    categories = [...categories, { ...c, id: `c${Date.now()}` }];
  },
  removeCategory: async (id) => { categories = categories.filter((c) => c.id !== id); },
  addExpense: async ({ category_id, amount, method, note }) => { payments = [...payments, row(next(), 'expense', amount, '', note, today, { method, category_id })]; },
  undoPayment: async (id) => {
    const p = payments.find((x) => x.id === id);
    payments = payments.filter((x) => x !== p);
    if (p?.due) dues = [...dues, p.due];
  },
  saveSchool: async (next_) => { school = next_; },
};
