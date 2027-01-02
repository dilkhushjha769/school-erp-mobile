// Printable library papers: the list of loans, the catalogue and copy labels.
import qrcode from 'qrcode-generator';
import { savePdf } from './pdf';
import { niceDay } from './teacher';

const safe = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const page = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><title>${safe(title)}</title><style>
  body{font:12px sans-serif;color:#12302C;margin:24px}h1{font-size:18px}table{width:100%;border-collapse:collapse}
  th,td{border:1px solid #ccd;padding:5px 7px;text-align:left}th{background:#E0F2EE}
  .labels{display:flex;flex-wrap:wrap;gap:8px}.label{border:1px dashed #889;padding:8px;width:150px;text-align:center;break-inside:avoid}
  .label svg{width:80px;height:80px}</style></head><body><h1>${safe(title)}</h1>${body}</body></html>`;
const table = (head, rows) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${safe(c)}</td>`).join('')}</tr>`).join('')}</table>`;

export const loansPdf = (title, loans) => savePdf(page(title, table(['Code', 'Book', 'Member', 'Class', 'Issued', 'Due', 'Returned', 'Fine'],
  loans.map((l) => [l.code, l.title, l.name, l.cls, niceDay(l.issued_on), niceDay(l.due_on), l.returned_on ? niceDay(l.returned_on) : '', l.fine ? `Rs ${l.fine}` : '']))), title, true);

export const booksPdf = (books) => savePdf(page('Library catalogue', table(['Title', 'Author', 'Category', 'Shelf', 'ISBN', 'Copies', 'Free'],
  books.map((b) => [b.title, b.author, b.category, b.shelf, b.isbn, b.copies, b.free]))), 'Library catalogue', true);

export function labelsPdf(book, copies) {
  const label = (c) => {
    const qr = qrcode(0, 'M');
    qr.addData(c.code); qr.make();
    return `<div class="label">${qr.createSvgTag({ scalable: true, margin: 0 })}<div><b>${safe(c.code)}</b></div><div>${safe(book.title.slice(0, 40))}</div><div>${safe(book.shelf)}</div></div>`;
  };
  return savePdf(page(`Labels: ${book.title}`, `<div class="labels">${copies.map(label).join('')}</div>`), 'Book labels');
}
