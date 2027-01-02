// Printed sheets: a student's slip with their place marked, and the room plans for teachers.
import { savePdf } from './pdf';
import { niceDay } from './teacher';
import { classColors, short } from './examArt';
import { SCHOOL_NAME } from '../data';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const STYLE = `<style>*{-webkit-print-color-adjust:exact;print-color-adjust:exact;box-sizing:border-box}
body{font-family:sans-serif;color:#151D45;margin:24px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:4px 0 12px;color:#6B7294}
.page{page-break-after:always}.page:last-child{page-break-after:auto}
.front{background:#151D45;color:#fff;text-align:center;border-radius:6px;padding:4px;margin:0 60px 10px;font-size:11px}
table{width:100%;border-collapse:separate;border-spacing:8px;table-layout:fixed}td{background:#C98B4B;border-radius:8px;padding:4px;vertical-align:top}
.seat{display:inline-block;width:49%;min-height:38px;border-radius:5px;color:#fff;font-size:9px;text-align:center;padding:3px;overflow:hidden;vertical-align:top;background:#F3E7D8}
.me{background:#FFC629!important;color:#151D45;border:2px solid #151D45;font-weight:bold}.no{font-size:8px;color:#fff;text-align:center}</style>`;

function grid({ benches, per, seats, columns, mine, colors }) {
  const at = Object.fromEntries(seats.map((x) => [`${x.bench}.${x.side}`, x]));
  const used = Math.min(benches, Math.ceil((Math.max(0, ...seats.map((x) => x.bench)) + 1) / columns) * columns);
  const cell = (b) => `<td>${Array.from({ length: per }, (_, side) => {
    const x = at[`${b}.${side}`];
    const me = mine && mine.bench === b && mine.side === side;
    const roll = x?.roll ? `<br><b style="font-size:13px">Roll ${esc(x.roll)}</b>` : '';
    const text = me ? `YOU${roll}` : x ? `<b>${esc(short(x.cls))}</b>${roll}${x.name ? `<br>${esc(x.name)}` : ''}` : '';
    return `<span class="seat${me ? ' me' : ''}" style="width:${per === 1 ? 100 : 49}%;${x ? `background:${colors[x.cls]}` : ''}">${text}</span> `;
  }).join('')}<div class="no">Bench ${b + 1}</div></td>`;
  const rows = Array.from({ length: Math.ceil(used / columns) }, (_, r) => `<tr>${Array.from({ length: columns }, (_, c) => (r * columns + c < used ? cell(r * columns + c) : '<td style="background:none"></td>')).join('')}</tr>`);
  return `<div class="front">BLACKBOARD · FRONT</div><table>${rows.join('')}</table>`;
}

export function slipPdf(name, cls, paper, columns) {
  const { seat } = paper;
  const colors = classColors([...new Set(seat.others.map((x) => x.cls))]);
  const html = `${STYLE}<div class="page"><h1>${esc(SCHOOL_NAME)}: exam seat</h1>
    <h2>${esc(name)} · ${esc(cls)}<br>${esc(paper.subject)} · ${niceDay(paper.date)} at ${esc(paper.start)}</h2>
    <h1>${esc(seat.room)} · Bench ${seat.bench + 1} · ${seat.per === 1 ? 'your own bench' : seat.side === 0 ? 'left seat' : 'right seat'}</h1>
    <h2>${seat.teacher ? `Invigilator: ${esc(seat.teacher)}` : ''}</h2>
    ${grid({ benches: seat.benches, per: seat.per, seats: seat.others, columns, mine: seat, colors })}</div>`;
  return savePdf(html, 'Exam seat');
}

export function planPdf(plan) {
  const colors = classColors([...new Set(plan.rooms.flatMap((r) => r.seats.map((x) => x.cls)))]);
  const html = STYLE + plan.rooms.map((r) => `<div class="page"><h1>${esc(r.room)} · ${niceDay(plan.date)}</h1>
    <h2>Invigilator: ${esc(r.teacher ?? 'not set')} · ${r.seats.length} students</h2>
    ${grid({ benches: r.benches, per: r.per, seats: r.seats, columns: plan.columns, colors })}</div>`).join('');
  return savePdf(html, `Seating ${niceDay(plan.date)}`);
}
