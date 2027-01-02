// Library data. Live: the school server, which enforces every rule. Demo: a small library kept in memory.
import { api, live } from '../api';
import { dayIso } from './dates';
import { matches } from './bookSearch';
import { today } from '../staff';

const day = (offset = 0) => { const d = today(); d.setDate(d.getDate() + offset); return dayIso(d); };
const between = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
let n = 0;
const id = (p) => `${p}${++n}`;
const fail = (m) => { throw new Error(m); };
const find = (list, key) => list.find((x) => x.id === key) ?? fail('Not found');

const settings = { loan_days: 14, max_student: 2, max_staff: 5, fine_per_day: 2, grace_days: 0, max_fine: 200, fine_limit: 100, max_renewals: 1, hold_days: 3, lost_extra: 50,
  hours: 'Monday to Saturday, 8:00 to 15:00', rules: 'Keep books clean. Return them on time. Keep silence in the reading room.' };
const people = [
  ['me', 'Aarav Sharma', 'Class 8 B', 'student'], ['s2', 'Diya Verma', 'Class 8 B', 'student'],
  ['s3', 'Kabir Singh', 'Class 7 A', 'student'], ['t1', 'Ravi Kumar', '', 'teacher'],
].map(([key, name, cls, role], i) => ({ id: key, name, cls, role, adm: `ADM-204${i + 1}` }));
const books = [];
const copies = [];
let serial = 0;
const addCopies = (book_id, count) => { for (let i = 0; i < count; i++) copies.push({ id: id('c'), book_id, code: `L${String(++serial).padStart(5, '0')}`, status: 'available' }); };
const addBook = ({ copies: count = 1, ...b }) => {
  const book = { author: '', isbn: '', publisher: '', shelf: '', price: 0, cover_url: '', ...b, category: b.category || 'General', id: id('b') };
  books.push(book); addCopies(book.id, Math.max(1, count));
  return book;
};
[['Wings of Fire', 'A. P. J. Abdul Kalam', 'Biography', 'A1', 250, 2], ['Malgudi Days', 'R. K. Narayan', 'Stories', 'B2', 200, 3],
  ['Panchatantra', 'Vishnu Sharma', 'Stories', 'B1', 150, 4], ['The Blue Umbrella', 'Ruskin Bond', 'Stories', 'B3', 120, 1],
  ['A Brief History of Time', 'Stephen Hawking', 'Science', 'C1', 399, 1], ['Oxford School Atlas', 'Oxford', 'Reference', 'R1', 450, 3],
].forEach(([title, author, category, shelf, price, count]) => addBook({ title, author, category, shelf, price, copies: count }));

const loans = [];
const holds = [];
const blocks = {};
const suggestions = [{ id: 'g1', member_id: 's2', title: 'Cosmos', author: 'Carl Sagan', status: 'new' }];
let resources = [{ id: 'e1', title: 'NCERT textbooks', url: 'https://ncert.nic.in/textbook.php', cls: '' }, { id: 'e2', title: 'National Digital Library', url: 'https://ndl.iitkgp.ac.in', cls: '' }];
const log = [];
const note = (what) => log.unshift({ id: id('l'), who: 'Librarian', what, on_date: day() });
const lend = (book, member_id, ago) => {
  const c = copies.find((x) => x.book_id === books[book].id && x.status === 'available');
  c.status = 'issued';
  loans.push({ id: id('n'), copy_id: c.id, member_id, issued_on: day(-ago), due_on: day(settings.loan_days - ago), returned_on: null, renewals: 0, fine: 0, fine_status: 'none', note: '' });
};
lend(0, 'me', 5); lend(3, 's3', 20); lend(1, 's2', 2);

const onShelf = (book) => copies.filter((c) => c.book_id === book && c.status === 'available').length;
const freeOf = (book) => Math.max(0, onShelf(book) - holds.filter((h) => h.book_id === book && h.status === 'ready').length);
const promote = (book) => {
  holds.filter((h) => h.book_id === book && h.status === 'ready').slice(onShelf(book)).forEach((h) => Object.assign(h, { status: 'waiting', ready_until: null }));
  let free = freeOf(book);
  holds.filter((h) => h.book_id === book && h.status === 'waiting').forEach((h) => { if (free-- > 0) Object.assign(h, { status: 'ready', ready_until: day(settings.hold_days) }); });
};
const row = (l) => {
  const c = find(copies, l.copy_id);
  const b = find(books, c.book_id);
  const p = find(people, l.member_id);
  const late = Math.max(0, between(l.due_on, l.returned_on ?? day()));
  const fine = l.returned_on ? l.fine : late > settings.grace_days ? Math.min(late * settings.fine_per_day, settings.max_fine) : 0;
  return { ...l, book_id: b.id, title: b.title, author: b.author, cover_url: b.cover_url, code: c.code, name: p.name, cls: p.cls, fine, late };
};
const open = (member) => loans.filter((l) => !l.returned_on && (!member || l.member_id === member));
const dues = (member) => loans.filter((l) => l.fine_status === 'due' && (!member || l.member_id === member)).reduce((a, l) => a + l.fine, 0);
const shown = (b) => ({ ...b, copies: copies.filter((c) => c.book_id === b.id && c.status !== 'withdrawn').length, free: freeOf(b.id) });
const has = (text, q) => text.toLowerCase().includes((q ?? '').trim().toLowerCase());
// The most borrowed books are listed first.
const borrowed = (b) => loans.filter((l) => find(copies, l.copy_id).book_id === b.id).length;
const catalogue = ({ q = '', category = '', page = 0 }) => {
  const hit = books.filter((b) => !b.archived && (!category || b.category === category)
    && (matches(`${b.title} ${b.author} ${b.isbn} ${b.shelf}`, q) || copies.some((c) => c.book_id === b.id && c.code.toLowerCase() === q.trim().toLowerCase())))
    .sort((a, b) => borrowed(b) - borrowed(a) || a.title.localeCompare(b.title));
  return { total: hit.length, rows: hit.slice(page * 30, page * 30 + 30).map(shown) };
};
const categories = () => [...new Set(books.filter((b) => !b.archived).map((b) => b.category))].sort();
const holdRow = (h) => ({ ...h, title: find(books, h.book_id).title, cover_url: find(books, h.book_id).cover_url, name: find(people, h.member_id).name, cls: find(people, h.member_id).cls,
  place: holds.filter((o) => o.book_id === h.book_id && o.status === 'waiting' && o.n < h.n).length + 1 });
const active = () => holds.filter((h) => h.status === 'waiting' || h.status === 'ready');
const cancel = (key) => { const h = find(holds, key); h.status = 'cancelled'; promote(h.book_id); };
const renewLoan = (key, own) => {
  const l = find(loans, key);
  const book = find(copies, l.copy_id).book_id;
  if (active().some((h) => h.book_id === book && h.member_id !== l.member_id)) fail('Someone else is waiting for this book');
  if (l.due_on < day()) fail(own ? 'This book is late. Please return it.' : 'This book is late. Return it to record the fine.');
  if (own && l.renewals >= settings.max_renewals) fail('It cannot be renewed again');
  l.renewals += 1; if (day(settings.loan_days) > l.due_on) l.due_on = day(settings.loan_days);
};

const demo = {
  overview: async () => ({
    today: day(), settings: { ...settings },
    stats: {
      titles: books.filter((b) => !b.archived).length, copies: copies.filter((c) => c.status !== 'withdrawn' && !find(books, c.book_id).archived).length,
      issued: open().length, overdue: open().filter((l) => l.due_on < day()).length, fines: dues(),
      collected: loans.filter((l) => l.fine_status === 'paid').reduce((a, l) => a + l.fine, 0),
    },
    popular: books.map((b) => ({ title: b.title, cover_url: b.cover_url, times: loans.filter((l) => find(copies, l.copy_id).book_id === b.id).length }))
      .filter((b) => b.times).sort((a, b) => b.times - a.times).slice(0, 5),
    categories: categories(), classes: ['Class 7 A', 'Class 8 B'],
    holds: active().map(holdRow),
    suggestions: suggestions.map((s) => ({ ...s, name: find(people, s.member_id).name, cls: find(people, s.member_id).cls })),
    resources: [...resources], log: [...log],
  }),
  books: async (s) => catalogue(s),
  book: async (key) => ({
    copies: copies.filter((c) => c.book_id === key).map((c) => {
      const l = loans.find((x) => x.copy_id === c.id && !x.returned_on);
      return { ...c, holder: l && find(people, l.member_id).name, due_on: l?.due_on };
    }),
  }),
  saveBook: async (b) => {
    if (b.isbn && books.some((x) => x.id !== b.id && !x.archived && x.isbn === b.isbn)) fail('A book with this ISBN is already listed');
    if (b.id) { const { copies: _, ...rest } = b; Object.assign(find(books, b.id), rest); } else addBook(b);
    note(`Saved book: ${b.title}`);
  },
  importBooks: async (list) => { list.forEach(addBook); note('Imported a list of books'); },
  removeBook: async (key) => {
    if (copies.some((c) => c.book_id === key && c.status === 'issued')) fail('Take back the issued copies first');
    find(books, key).archived = true;
    active().filter((h) => h.book_id === key).forEach((h) => { h.status = 'cancelled'; });
    note(`Removed book: ${find(books, key).title}`);
  },
  addCopies: async (key, count) => { addCopies(key, count); promote(key); },
  setCopy: async (key, status) => { const c = find(copies, key); if (c.status === 'issued') fail('This copy is issued. Take it back first.'); c.status = status; promote(c.book_id); note(`${c.code}: ${status}`); },
  members: async (q) => people.filter((p) => has(`${p.name} ${p.adm} ${p.cls}`, q))
    .map((p) => ({ ...p, books: open(p.id).length, fines: dues(p.id), blocked: !!blocks[p.id] })).sort((a, b) => b.books - a.books),
  member: async (key) => ({ ...find(people, key), blocked: blocks[key] ?? null, loans: loans.filter((l) => l.member_id === key).map(row) }),
  block: async (key, reason) => { if (reason) blocks[key] = reason; else delete blocks[key]; note(`${reason ? 'Blocked' : 'Unblocked'} ${find(people, key).name}`); },
  loans: async ({ filter = 'open', q = '' }) => loans.map(row).filter((l) => ({
    open: !l.returned_on, overdue: !l.returned_on && l.due_on < day(), fines: l.fine_status === 'due', history: !!l.returned_on,
  })[filter] && has(`${l.title} ${l.code} ${l.name} ${l.cls}`, q)),
  issue: async ({ member_id, code, book_id }) => {
    const p = find(people, member_id);
    const wanted = code?.trim().toUpperCase();
    const book = wanted ? (copies.find((c) => c.code === wanted) ?? fail('No book has this code')).book_id : book_id;
    const mine = open(member_id);
    if (blocks[member_id]) fail('This member is blocked');
    if (mine.length >= (p.role === 'student' ? settings.max_student : settings.max_staff)) fail('This member already has the most books allowed');
    if (mine.some((l) => l.due_on < day())) fail('Return the overdue book first');
    if (dues(member_id) > settings.fine_limit) fail('Collect the unpaid fine first');
    if (mine.some((l) => find(copies, l.copy_id).book_id === book)) fail('This member already has this book');
    const own = active().find((h) => h.book_id === book && h.member_id === member_id);
    if (own?.status !== 'ready' && freeOf(book) < 1) fail('No free copy. It is issued or reserved for someone else.');
    const c = copies.find((x) => x.book_id === book && x.status === 'available' && (!wanted || x.code === wanted)) ?? fail('This copy is not on the shelf');
    c.status = 'issued';
    loans.push({ id: id('n'), copy_id: c.id, member_id, issued_on: day(), due_on: day(settings.loan_days), returned_on: null, renewals: 0, fine: 0, fine_status: 'none', note: '' });
    if (own) own.status = 'done';
    note(`Issued ${c.code} to ${p.name}`);
  },
  giveBack: async (key, condition) => {
    const l = find(loans, key);
    if (l.returned_on) fail('Already returned');
    const c = find(copies, l.copy_id);
    let { fine } = row(l);
    if (condition === 'lost') fine += find(books, c.book_id).price + settings.lost_extra;
    Object.assign(l, { returned_on: day(), fine, fine_status: fine ? 'due' : 'none', note: condition === 'good' ? '' : condition === 'lost' ? 'Book lost' : 'Returned damaged' });
    c.status = condition === 'good' ? 'available' : condition;
    promote(c.book_id); note(`Returned ${c.code} (${condition})`);
    return { fine };
  },
  renew: async (key) => renewLoan(key, false),
  settle: async (key, action, why) => { if (action === 'waived' && !why?.trim()) fail('Write why the fine is waived'); const l = find(loans, key); l.fine_status = action; if (why) l.note = why; note(`Fine Rs ${l.fine} ${action}`); },
  cancelHold: async (key) => cancel(key),
  answer: async (key, status) => { find(suggestions, key).status = status; },
  addResource: async (r) => { if (!r.url.startsWith('https://')) fail('The link must start with https://'); resources.unshift({ ...r, id: id('e') }); },
  removeResource: async (key) => { resources = resources.filter((r) => r.id !== key); },
  saveSettings: async (s) => { Object.assign(settings, s); note('Changed the library rules'); },
  announce: async (title) => { note(`Announced: ${title}`); },
  remind: async () => ({ sent: open().filter((l) => l.due_on <= day(1)).length }),
  mine: async (s) => ({
    settings: { ...settings }, blocked: blocks.me ?? null, categories: categories(),
    loans: loans.filter((l) => l.member_id === 'me').map(row),
    holds: active().filter((h) => h.member_id === 'me').map((h) => ({ ...shown(find(books, h.book_id)), ...holdRow(h) })),
    suggestions: suggestions.filter((x) => x.member_id === 'me'),
    resources: resources.filter((r) => !r.cls || r.cls === 'Class 8 B'),
    books: catalogue(s),
  }),
  reserve: async (book_id) => {
    if (blocks.me) fail('Please see the librarian');
    if (open('me').some((l) => find(copies, l.copy_id).book_id === book_id) || active().some((h) => h.book_id === book_id && h.member_id === 'me')) fail('You already have or reserved this book');
    if (active().filter((h) => h.member_id === 'me').length >= settings.max_student) fail('You have the most reservations allowed');
    holds.push({ id: id('h'), n, book_id, member_id: 'me', status: 'waiting' });
    promote(book_id);
  },
  myCancel: async (key) => cancel(key),
  myRenew: async (key) => renewLoan(key, true),
  suggest: async (x) => { suggestions.unshift({ ...x, id: id('g'), member_id: 'me', status: 'new' }); },
};

const server = {
  overview: api.library, books: api.libBooks, book: api.libBook, saveBook: api.libSaveBook, importBooks: api.libImport, removeBook: api.libRemoveBook,
  addCopies: api.libAddCopies, setCopy: api.libSetCopy, members: api.libMembers, member: api.libMember, block: api.libBlock, loans: api.libLoans,
  issue: api.libIssue, giveBack: api.libReturn, renew: api.libRenew, settle: api.libFine, cancelHold: api.libCancelHold, answer: api.libAnswer,
  addResource: api.libAddResource, removeResource: api.libRemoveResource, saveSettings: api.libSettings, announce: api.libAnnounce, remind: api.libRemind,
  mine: api.myLibrary, reserve: api.libReserve, myCancel: api.libMyCancel, myRenew: api.libMyRenew, suggest: api.libSuggest,
};
export const library = live ? server : demo;
