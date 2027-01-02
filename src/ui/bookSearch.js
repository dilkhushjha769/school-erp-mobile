// Book suggestions from the internet, and the word-by-word matching used by every book search.
// Google Books gives covers and sometimes an Indian price; Open Library needs no key and matches half-typed words.

const words = (text) => (text ?? '').toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

// Every typed word must be somewhere in the text, in any order.
export const matches = (text, q) => {
  const hay = (text ?? '').toLowerCase();
  return (q ?? '').toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
};

const KEY = process.env.EXPO_PUBLIC_BOOKS_KEY; // optional: raises Google's daily limit
const https = (url) => (url ? url.replace(/^http:/, 'https:') : '');
const cut = (text, max) => (text ?? '').trim().slice(0, max);

async function json(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`Book search failed (${r.status})`);
  return r.json();
}

async function google(q, signal) {
  const data = await json(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=20&printType=books&country=IN${KEY ? `&key=${KEY}` : ''}`, signal);
  return (data.items ?? []).map(({ volumeInfo: v, saleInfo: s }) => {
    const isbns = v.industryIdentifiers ?? [];
    const price = [s?.listPrice, s?.retailPrice].find((p) => p?.currencyCode === 'INR')?.amount;
    return {
      title: cut(v.title, 150),
      author: cut((v.authors ?? []).join(', '), 100),
      publisher: cut(v.publisher, 100),
      category: cut(v.categories?.[0], 40),
      isbn: (isbns.find((i) => i.type === 'ISBN_13') ?? isbns.find((i) => i.type === 'ISBN_10'))?.identifier ?? '',
      price: price ? Math.round(price) : 0,
      cover_url: https(v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail),
      fame: v.ratingsCount ?? 0,
    };
  });
}

// Words that only make a search miss: titles of address and little joining words.
const SKIP = new Set(['dr', 'mr', 'mrs', 'prof', 'shri', 'the', 'of', 'a', 'an', 'by']);

async function openLibrary(q, signal) {
  const typed = words(q);
  const useful = typed.filter((w) => w.length > 1 && !SKIP.has(w));
  const fields = 'title,author_name,publisher,isbn,cover_i,edition_count,readinglog_count';
  // A `*` on every word finds "Wings" from "wing" and works while a word is half typed.
  const ask = (list) => json(`https://openlibrary.org/search.json?q=${encodeURIComponent(list.map((w) => `${w}*`).join(' '))}&limit=20&fields=${fields}`, signal);
  const list = useful.length ? useful : typed;
  let data = await ask(list);
  // A long search such as a title with the author's initials can miss; the first words still find it.
  if (!data.docs?.length && list.length > 2) data = await ask(list.slice(0, 2));
  return (data.docs ?? []).map((d) => ({
    title: cut(d.title, 150),
    author: cut((d.author_name ?? []).slice(0, 2).join(', '), 100),
    publisher: cut(d.publisher?.[0], 100),
    category: '',
    isbn: d.isbn?.find((i) => i.length === 13) ?? d.isbn?.[0] ?? '',
    price: 0,
    cover_url: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
    fame: (d.edition_count ?? 0) + (d.readinglog_count ?? 0),
  }));
}

// How many of the typed words begin a word of the title or author. "A. P. J." counts as "apj".
const hits = (b, q) => {
  const have = words(`${b.title} ${b.author}`);
  have.push(...words(`${b.title} ${b.author}`.replace(/\b(\p{L})\.\s*(?=\p{L}\b)/gu, '$1')));
  const typed = words(q).filter((w) => !SKIP.has(w));
  return typed.filter((w) => have.some((h) => h.startsWith(w))).length / (typed.length || 1);
};
// Best match first; among equal matches the best known book, then one with a picture.
const rank = (q) => (a, b) => hits(b, q) - hits(a, q) || b.fame - a.fame || !!b.cover_url - !!a.cover_url;

// Tells two books apart in a list of chosen ones.
export const bookKey = (b) => `${words(b.title).join(' ')}|${words(b.author).join(' ')}`;

const seen = new Map();

export async function suggestBooks(q, signal) {
  const key = words(q).join(' ');
  if (key.length < 3) return [];
  if (seen.has(key)) return seen.get(key);
  const asked = await Promise.allSettled([google(q, signal), openLibrary(q, signal)]);
  const good = asked.filter((a) => a.status === 'fulfilled');
  if (!good.length) throw new Error('No internet suggestions right now. You can still type the details.');
  const unique = new Map();
  for (const b of good.flatMap((a) => a.value)) {
    if (!b.title) continue;
    const id = `${words(b.title).join(' ')}|${words(b.author).at(-1) ?? ''}`;
    const had = unique.get(id);
    // The same book from both places: keep the first and fill its gaps from the second.
    unique.set(id, had ? { ...Object.fromEntries(Object.entries(had).map(([k, v]) => [k, v || b[k]])), fame: Math.max(had.fame, b.fame) } : b);
  }
  const list = [...unique.values()].sort(rank(q)).slice(0, 8);
  if (good.length === asked.length) seen.set(key, list);
  return list;
}
