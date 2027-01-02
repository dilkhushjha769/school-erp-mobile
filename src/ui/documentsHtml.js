// The printable calendar and timetable. Built from the same data the screens show.
import { events, SAMPLE_SCHEDULE } from '../data';
import { SUBJECTS } from './theme';
import { MONTHS, academicMonths, iso, monthCells, EVENT_LOOK } from './dates';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const page = (title, sub, body, landscape) => `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: sans-serif; color: #151D45; margin: 0; padding: 0 1px; }
  h1 { font-size: 20px; margin: 0; } h2 { font-size: 14px; margin: 14px 0 6px; }
  p { color: #6B7294; font-size: 11px; margin: 4px 0 12px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #E4E7F2; padding: 6px; font-size: 11px; text-align: left; }
  th { background: #E9ECFC; }
  tr { break-inside: avoid; }
  .months { display: flex; flex-wrap: wrap; gap: 8px; }
  .month { width: 32%; break-inside: avoid; }
  .month b { font-size: 11px; }
  .month th, .month td { border: 0; padding: 2px; font-size: 9px; text-align: center; background: none; }
</style></head><body><h1>${esc(title)}</h1><p>${esc(sub)}</p>${body}
${SAMPLE_SCHEDULE ? '<p>Sample schedule. Confirm dates and timings with the school office.</p>' : ''}
</body></html>`;

export function calendarHtml(date) {
  const months = academicMonths(date);
  const first = months[0], last = months[months.length - 1];
  const inRange = events.filter((e) => e.date >= iso(first.year, first.month, 1) && e.date <= iso(last.year, last.month, 31))
    .sort((a, b) => a.date.localeCompare(b.date));
  const grids = months.map(({ year, month }) => {
    const cells = monthCells(year, month);
    const rows = Array.from({ length: cells.length / 7 }, (_, w) => `<tr>${cells.slice(w * 7, w * 7 + 7).map((d) => {
      const e = d && events.find((x) => x.date === iso(year, month, d));
      return `<td${e ? ` style="background:${EVENT_LOOK[e.type][1]};color:${EVENT_LOOK[e.type][0]};font-weight:bold"` : ''}>${d ?? ''}</td>`;
    }).join('')}</tr>`).join('');
    return `<div class="month"><b>${MONTHS[month]} ${year}</b><table><tr>${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<th>${d}</th>`).join('')}</tr>${rows}</table></div>`;
  }).join('');
  const list = inRange.map((e) => {
    const [y, m, d] = e.date.split('-').map(Number);
    return `<tr><td>${d} ${MONTHS[m - 1]} ${y}</td><td>${esc(e.title)}</td><td>${esc(e.type)}</td></tr>`;
  }).join('');
  return page(`Academic calendar ${first.year}-${String(last.year).slice(2)}`, 'April to March',
    `<div class="months">${grids}</div><h2>Events and holidays</h2><table><tr><th>Date</th><th>Event</th><th>Type</th></tr>${list}</table>`);
}

// `rows` are periods with `day` 1 (Monday) to 6.
export function timetableHtml(cls, rows) {
  const days = [...new Set(rows.map((p) => p.day))].sort();
  // One row per time slot, taken from every day, so shorter days leave blanks.
  const slots = [...new Set(rows.map((p) => `${p.start}-${p.end}`))].sort();
  const body = slots.map((slot) => `<tr><th>${slot}</th>${days.map((d) => {
    const p = rows.find((x) => x.day === d && `${x.start}-${x.end}` === slot);
    if (!p) return '<td>-</td>';
    const s = SUBJECTS[p.subject];
    return `<td style="background:${s.tint}"><b style="color:${s.color}">${esc(s.name)}</b><br>${esc([p.teacher, /^\d/.test(p.room) ? `Room ${p.room}` : p.room].filter(Boolean).join(', '))}</td>`;
  }).join('')}</tr>`).join('');
  return page('Class timetable', cls, `<table><tr><th>Time</th>${days.map((d) => `<th>${DAY_NAMES[d - 1]}</th>`).join('')}</tr>${body}</table>`, true);
}
