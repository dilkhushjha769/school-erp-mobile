export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const EVENT_LOOK = { Event: ['#1C1C22', '#ECECF0'], Meeting: ['#B86E00', '#FFF0D6'], Holiday: ['#D63F35', '#FCE5E3'] };

// month is 0-11
export const iso = (year, month, day) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export const dayIso = (d) => iso(d.getFullYear(), d.getMonth(), d.getDate());

// Day numbers laid out in weeks starting Monday, with null blanks.
export function monthCells(year, month) {
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(blanks).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return cells;
}

// The school year runs April to March.
export function academicMonths(date) {
  const start = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return Array.from({ length: 12 }, (_, i) => ({ year: start + Math.floor((i + 3) / 12), month: (i + 3) % 12 }));
}
