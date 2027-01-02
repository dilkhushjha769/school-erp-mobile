// Turns a pasted or uploaded list into students. Columns are found by their headings, in any order.
const HEADS = {
  name: /^(student'?s? )?(full )?name( of (the )?student)?$|^student$/, dob: /^(dob|d o b|date of birth|birth ?date)$/,
  cls: /^(class|std|standard|grade)$/, section: /^(section|sec|div|division)$/, roll: /^roll( ?(no|number))?$/,
  adm: /^(adm|admission|sr|scholar)( ?(no|number))?$/, parent: /^(parent|father|mother|guardian)('?s)?( name)?$/,
  phone: /^(phone|mobile|contact)( ?(no|number))?$/, email: /^(e ?mail)( id| address)?$/, blood: /^blood( group)?$/, route: /^(bus )?route$/,
};
// Without headings, the columns are read in this order.
export const ORDER = ['name', 'dob', 'cls', 'section', 'roll', 'parent', 'phone', 'email', 'adm'];
export const SAMPLE = 'Name, DOB, Class, Section, Roll, Father name, Phone\nAarav Sharma, 05/03/2014, 7, A, 1, Rakesh Sharma, 9876500000';

// CSV or tab separated text (a paste from Excel or Sheets) into rows of cells.
export function parseText(text) {
  const first = text.split('\n', 1)[0];
  const sep = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((x) => x.replace(/^\uFEFF/, '').trim())).filter((r) => r.some(Boolean));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// Indian order, day first. Also 2014-03-05 and 5-Mar-2014. Returns YYYY-MM-DD or null.
export function toDate(text) {
  const parts = String(text).trim().split(/[-/. ]+/);
  if (parts.length !== 3) return null;
  let [d, m, y] = parts[0].length === 4 ? [parts[2], parts[1], parts[0]] : parts;
  m = /^[a-z]/i.test(m) ? MONTHS.indexOf(m.slice(0, 3).toLowerCase()) + 1 : Number(m);
  d = Number(d);
  y = y.length === 2 ? 2000 + Number(y) : Number(y);
  const date = new Date(y, m - 1, d);
  if (!(y >= 1930) || date.getDate() !== d || date.getMonth() !== m - 1 || date > new Date()) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// "8", "VIII", "8th B", "Class 8-B" all become "Class 8 B". Section A when none is given.
export function className(cls, section = '') {
  const text = String(cls).trim();
  if (!text) return '';
  const m = /^(?:class|std\.?|grade)?\s*(\d{1,2}|[ivx]+)(?:st|nd|rd|th)?(?:\s*[-/ ]?\s*([a-z]))?$/i.exec(text);
  if (!m) return [text, section.trim()].filter(Boolean).join(' ');
  const n = /\d/.test(m[1]) ? Number(m[1]) : ROMAN.indexOf(m[1].toUpperCase()) + 1;
  if (n < 1 || n > 12) return text;
  return `Class ${n} ${(section.trim() || m[2] || 'A').toUpperCase()}`;
}

// Each student comes with `problem` when the row cannot be added.
export function toStudents(rows, { cls: fallback = '', existing = [] } = {}) {
  if (!rows.length) return [];
  const clean = (h) => h.toLowerCase().replace(/[._]/g, ' ').replace(/\s+/g, ' ').trim();
  const found = rows[0].map((h) => Object.keys(HEADS).find((k) => HEADS[k].test(clean(h))));
  const headed = found.includes('name');
  const keys = headed ? found : ORDER;
  const same = (a, b) => a.toLowerCase().replace(/\s+/g, ' ') === b.toLowerCase().replace(/\s+/g, ' ');
  const taken = new Set(existing.map((p) => p.adm.toLowerCase()).filter(Boolean));
  const list = [];
  for (const row of rows.slice(headed ? 1 : 0)) {
    const v = {};
    keys.forEach((k, i) => { if (k && row[i]) v[k] = row[i].trim(); });
    const dob = toDate(v.dob ?? '');
    const s = {
      name: v.name ?? '', dob: dob ?? '', cls: className(v.cls ?? '', v.section ?? '') || fallback, roll: v.roll ?? '', adm: v.adm ?? '',
      parent: v.parent ?? '', phone: v.phone ?? '', email: v.email ?? '', blood: v.blood ?? '', route: v.route ?? '', emp_id: '',
    };
    const known = (p) => same(p.name, s.name) && p.dob === s.dob;
    s.problem = !s.name ? 'No name' : !dob ? 'Check date of birth' : !s.cls ? 'No class' : s.cls.length > 30 ? 'Check class'
      : s.adm && taken.has(s.adm.toLowerCase()) ? 'Already added' : existing.some(known) || list.some(known) ? 'Already added' : '';
    if (s.adm) taken.add(s.adm.toLowerCase());
    list.push(s);
  }
  return list;
}
