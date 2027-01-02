// The bottom sheets of the librarian panel. `act` runs one change and answers true when it worked.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { T, Button, Card, Chips, st } from './kit';
import { Loading, Soft, niceDay } from './teacher';
import { LibIcon, Cover, Face, Dots, Nothing } from './libraryArt';
import { Sheet } from './financeSheets';
import { Field, Search, Tag, Small, Loan, Choice, useSettled } from './libraryKit';
import { labelsPdf } from './libraryReport';
import { library } from './libraryData';
import BookSuggest from './BookSuggest';
import { matches, bookKey } from './bookSearch';
import { ask, say } from './pick';
import { C } from './theme';

const digits = (v) => v.replace(/\D/g, '').slice(0, 6);

// Data a sheet needs for itself, read again after every change (`stamp`).
function useFetch(job, stamp) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(() => job().then((d) => { setData(d); setError(null); }).catch((e) => setError(e.message)), [job]);
  useEffect(() => { load(); }, [load, stamp]);
  return { data, error, load };
}

export function BookSheet({ book, wish, categories, onClose, act, busy }) {
  const [f, setF] = useState(() => ({ title: '', author: '', isbn: '', category: '', publisher: '', shelf: '', price: '', copies: '1', cover_url: '', ...(wish && { title: wish.title, author: wish.author ?? '' }), ...book, ...(book && { price: String(book.price) }) }));
  const put = (key) => (v) => setF((o) => ({ ...o, [key]: v }));
  const [searching, setSearching] = useState(!!wish); // suggestions show only while the title is being typed
  const [listed, setListed] = useState(null); // the same book, if the library already has it
  // A picked book replaces the details of any earlier pick; shelf and copies stay as typed.
  const pick = async (b) => {
    setSearching(false); setListed(null);
    setF((o) => ({ ...o, title: b.title, author: b.author, publisher: b.publisher, isbn: b.isbn, cover_url: b.cover_url,
      category: b.category || o.category, price: b.price ? String(b.price) : '' }));
    if (book) return;
    const found = await library.books({ q: b.title, category: '', page: 0 }).catch(() => null);
    setListed(found?.rows.find((x) => x.title.toLowerCase() === b.title.toLowerCase() && matches(x.author, b.author.split(',')[0])) ?? null);
  };
  const save = async () => {
    if (!await act(() => library.saveBook({ ...f, id: book?.id, price: Number(f.price) || 0, copies: Number(f.copies) || 1 }))) return;
    if (wish) await act(() => library.answer(wish.id, 'bought'));
    onClose();
  };
  return (
    <Sheet title={book ? 'Edit book' : 'Add book'} onClose={onClose}>
      <Field label="Title (type to search)" value={f.title} onChangeText={(v) => { put('title')(v); setSearching(true); setListed(null); }} maxLength={150} autoCorrect={false} />
      {searching && <BookSuggest query={f.title} onPick={pick} />}
      {!!f.cover_url && (
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Cover title={f.title} url={f.cover_url} width={80} />
          <Small title="Remove picture" color={C.mute} onPress={() => put('cover_url')('')} />
        </View>
      )}
      {listed && <T s={12} c={C.warn}>Already in the library. To add more, open the book and use Add copies.</T>}
      <Field label="Author" value={f.author} onChangeText={put('author')} maxLength={100} />
      <Field label="Category (Stories, Science…)" value={f.category} onChangeText={put('category')} maxLength={40} />
      {categories.length > 0 && <Chips items={categories} value={f.category} onChange={put('category')} />}
      <Field label="ISBN" value={f.isbn} onChangeText={put('isbn')} maxLength={20} />
      <Field label="Publisher" value={f.publisher} onChangeText={put('publisher')} maxLength={100} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field label="Shelf" value={f.shelf} onChangeText={put('shelf')} maxLength={30} style={{ flex: 1, minWidth: 0 }} />
        <Field label="Price ₹" value={f.price} onChangeText={(v) => put('price')(digits(v))} keyboardType="number-pad" style={{ flex: 1, minWidth: 0 }} />
        {!book && <Field label="Copies" value={f.copies} onChangeText={(v) => put('copies')(digits(v))} keyboardType="number-pad" style={{ flex: 1, minWidth: 0 }} />}
      </View>
      <Button title="Save" icon="checkmark" disabled={busy || !f.title.trim()} onPress={save} />
    </Sheet>
  );
}

// One line for each book: title, author, category, copies, shelf, ISBN, price.
const parse = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
  const [title = '', author = '', category = '', copies = '', shelf = '', isbn = '', price = ''] = line.split(line.includes('\t') ? '\t' : ',').map((v) => v.trim());
  return { title, author, category, copies: Number(copies) || 1, shelf, isbn, price: Number(price) || 0 };
});

const MOST = 300; // what the server takes at once
const WAYS = ['Internet', 'Manual', 'Paste'];

// The library's own copy of a book, found by ISBN or by name and author.
async function inLibrary(b) {
  const search = async (q) => (await library.books({ q, category: '', page: 0 }).catch(() => null))?.rows ?? [];
  // By name first, as a book typed in by hand may have no ISBN.
  const named = (await search(b.title)).some((x) => x.title.toLowerCase() === b.title.toLowerCase() && matches(x.author, (b.author ?? '').split(',')[0]));
  return named || (!!b.isbn && (await search(b.isbn)).some((x) => x.isbn === b.isbn));
}

// Collects many books, searched on the internet, typed or pasted, and adds them together.
export function ImportSheet({ onClose, act, busy }) {
  const [way, setWay] = useState(WAYS[0]);
  const [list, setList] = useState([]);
  const [q, setQ] = useState('');
  const [typed, setTyped] = useState({ title: '', author: '', price: '' });
  const [text, setText] = useState('');
  const pasted = parse(text);
  const chosen = new Set(list.map((b) => b.key));
  const put = (key) => (v) => setTyped((o) => ({ ...o, [key]: v }));

  const add = (books) => setList((old) => {
    const next = [...old];
    for (const b of books) {
      const key = bookKey(b);
      if (next.length < MOST && !next.some((x) => x.key === key)) next.push({ copies: 1, ...b, key });
    }
    return next;
  });
  const change = (key, values) => setList((old) => old.map((b) => (b.key === key ? { ...b, ...values } : b)));
  const drop = (key) => setList((old) => old.filter((b) => b.key !== key));
  const toggle = async (b) => {
    const key = bookKey(b);
    if (chosen.has(key)) return drop(key);
    add([b]);
    if (await inLibrary(b)) change(key, { listed: true });
  };
  // A book the library already has is left out, because one repeated ISBN would stop the whole list.
  const fresh = list.filter((b) => !b.listed);
  const save = async () => {
    const books = fresh.map(({ key, listed, ...b }) => ({ ...b, copies: Number(b.copies) || 1 }));
    if (await act(() => library.importBooks(books))) onClose();
  };

  return (
    <Sheet title="Add many books" onClose={onClose}>
      <Chips items={WAYS} value={way} onChange={setWay} />
      {way === 'Internet' && (
        <>
          <Search value={q} onChange={setQ} label="Search a book, then tick it" />
          <BookSuggest query={q} onPick={toggle} chosen={chosen} />
        </>
      )}
      {way === 'Manual' && (
        <>
          <Field label="Title" value={typed.title} onChangeText={put('title')} maxLength={150} />
          <Field label="Author" value={typed.author} onChangeText={put('author')} maxLength={100} />
          <Field label="Price ₹" value={typed.price} onChangeText={(v) => put('price')(digits(v))} keyboardType="number-pad" />
          <Soft title="Add to list" disabled={!typed.title.trim()} onPress={() => {
            add([{ title: typed.title.trim(), author: typed.author.trim(), price: Number(typed.price) || 0 }]);
            setTyped({ title: '', author: '', price: '' });
          }} />
        </>
      )}
      {way === 'Paste' && (
        <>
          <T s={12} c={C.mute}>One book on each line: title, author, category, copies, shelf, ISBN, price. Only the title is needed. You can paste rows from Excel.</T>
          <Field label="Wings of Fire, A. P. J. Abdul Kalam, Biography, 2" value={text} onChangeText={setText} multiline style={{ minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }} />
          <Soft title="Add to list" disabled={!pasted.length} onPress={() => { add(pasted); setText(''); }} />
        </>
      )}
      {list.length > 0 && <T w="m">{`Selected (${list.length})`}</T>}
      {list.map((b) => (
        <Card key={b.key} style={[st.row, { backgroundColor: C.bg, padding: 10, gap: 10 }]}>
          <Cover title={b.title} url={b.cover_url} width={34} />
          <View style={{ flex: 1 }}>
            <T s={14} w="m" numberOfLines={2}>{b.title}</T>
            <T s={12} c={b.listed ? C.warn : C.mute} numberOfLines={1}>{b.listed ? 'Already in library, will be skipped' : b.author}</T>
          </View>
          {!b.listed && <Field label="Copies" value={String(b.copies)} onChangeText={(v) => change(b.key, { copies: digits(v) })} keyboardType="number-pad" style={{ width: 56, textAlign: 'center', paddingHorizontal: 4 }} />}
          <Small title="✕" color={C.bad} onPress={() => drop(b.key)} />
        </Card>
      ))}
      <Button title={`Add ${fresh.length} book${fresh.length === 1 ? '' : 's'}`} icon="checkmark" disabled={busy || !fresh.length} onPress={save} />
    </Sheet>
  );
}

// Choose who borrows and which book. Either side may already be known.
export function IssueSheet({ member, book, onClose, act, busy }) {
  const [who, setWho] = useState(member ?? null);
  const [what, setWhat] = useState(book ?? null);
  const [q, setQ] = useState('');
  const [code, setCode] = useState('');
  const settled = useSettled(q);
  const job = useCallback(() => (who ? library.books({ q: settled, category: '', page: 0 }) : library.members(settled)), [who, settled]);
  const { data, error, load } = useFetch(job);
  const rows = !data ? [] : who ? data.rows ?? [] : Array.isArray(data) ? data : [];
  const issue = async (target) => { if (await act(() => library.issue({ member_id: who.id, ...target }), 'Book issued')) onClose(); };
  return (
    <Sheet title={who ? `Issue to ${who.name}` : 'Who is borrowing?'} onClose={onClose}>
      {who && !member && <Soft title="Change member" onPress={() => { setWho(null); setQ(''); }} />}
      {who && what ? (
        <>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <View style={[st.row, { gap: 16 }]}><Face name={who.name} size={56} /><LibIcon name="issue" size={40} /><Cover title={what.title} url={what.cover_url} width={56} /></View>
            <T w="m" style={{ textAlign: 'center' }}>{what.title}</T>
          </View>
          {!book && <Soft title="Change book" onPress={() => setWhat(null)} />}
          <Button title="Issue book" icon="checkmark" disabled={busy} onPress={() => issue({ book_id: what.id })} />
        </>
      ) : (
        <>
          {who && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Field label="Book code, e.g. L00001" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} style={{ flex: 1, minWidth: 0 }}
                onSubmitEditing={() => code.trim() && issue({ code })} />
              <Soft title="Issue" disabled={busy || !code.trim()} onPress={() => issue({ code })} />
            </View>
          )}
          <Search value={q} onChange={setQ} label={who ? 'Or search a book' : 'Name, class or admission no.'} />
          <Loading data={data} error={error} onRetry={load} />
          {rows.map((r) => (
            <Card key={r.id} style={[st.row, { backgroundColor: C.bg, padding: 12 }]} onPress={() => { if (who) setWhat(r); else setWho(r); setQ(''); }}>
              {who ? <Cover title={r.title} url={r.cover_url} width={34} /> : <Face name={r.name} size={38} />}
              <View style={{ flex: 1 }}>
                <T s={14} w="m">{who ? r.title : r.name}</T>
                <T s={12} c={C.mute}>{who ? r.author : [r.cls || r.role, r.adm].filter(Boolean).join(' · ')}</T>
              </View>
              {who ? <Dots free={r.free} total={r.copies} /> : r.books > 0 && <Tag text={`${r.books}`} />}
            </Card>
          ))}
        </>
      )}
    </Sheet>
  );
}

const STATUS = { available: C.good, issued: C.primary, damaged: C.warn, lost: C.bad, withdrawn: C.mute };

export function BookDetail({ book, onClose, act, stamp, open }) {
  const job = useCallback(() => library.book(book.id), [book.id]);
  const { data, error, load } = useFetch(job, stamp);
  const [chosen, setChosen] = useState(null);
  const [more, setMore] = useState('1');
  return (
    <Sheet title={book.title} onClose={onClose}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <Cover title={book.title} url={book.cover_url} width={92} />
        <T s={13} c={C.mute}>{book.author}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
          <Tag text={book.category} />
          {!!book.shelf && <Tag text={`Shelf ${book.shelf}`} color={C.warn} />}
          {book.price > 0 && <Tag text={`₹${book.price}`} color={C.good} />}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Choice icon="issue" label="Issue" onPress={() => open({ type: 'issue', book })} />
        <Choice icon="rules" label="Edit" delay={50} onPress={() => open({ type: 'book', book })} />
        {data && <Choice icon="scan" label="Labels" delay={100} onPress={() => labelsPdf(book, data.copies.filter((c) => c.status !== 'withdrawn'))} />}
      </View>
      <Loading data={data} error={error} onRetry={load} />
      {data?.copies.map((c) => (
        <Card key={c.id} style={{ backgroundColor: C.bg, padding: 12, gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Copy ${c.code}`} onPress={() => setChosen(chosen === c.id ? null : c.id)} style={st.row}>
            <LibIcon name={{ available: 'good', issued: 'issue', damaged: 'damaged', lost: 'lost', withdrawn: 'exit' }[c.status]} size={36} />
            <View style={{ flex: 1 }}>
              <T s={14} w="m">{c.code}</T>
              {c.holder && <T s={12} c={C.mute}>{`${c.holder} · due ${niceDay(c.due_on)}`}</T>}
            </View>
            <Tag text={c.status} color={STATUS[c.status]} />
          </Pressable>
          {chosen === c.id && c.status !== 'issued' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {['available', 'damaged', 'lost', 'withdrawn'].filter((x) => x !== c.status).map((x) => (
                <Small key={x} title={`Mark ${x}`} color={STATUS[x]} onPress={() => act(() => library.setCopy(c.id, x))} />
              ))}
            </View>
          )}
        </Card>
      ))}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field label="Copies" value={more} onChangeText={(v) => setMore(digits(v))} keyboardType="number-pad" style={{ width: 80 }} />
        <Soft title="Add copies" style={{ flex: 1 }} disabled={!Number(more)} onPress={() => act(() => library.addCopies(book.id, Number(more)))} />
      </View>
      <Soft title="Remove book" color={C.bad} onPress={async () => {
        if (await ask('Remove this book?', book.title, 'Remove') && await act(() => library.removeBook(book.id))) onClose();
      }} />
    </Sheet>
  );
}

// Return, renew and fine buttons for one loan, used on the desk and on a member's page.
export function DeskLoan({ loan: l, act, open, who = true }) {
  return (
    <Loan loan={l} who={who}>
      {!l.returned_on ? (
        <>
          <Small title="Return" color={C.good} onPress={() => open({ type: 'return', loan: l })} />
          <Small title="Renew" onPress={() => act(() => library.renew(l.id), 'Renewed')} />
        </>
      ) : l.fine_status === 'due' ? (
        <>
          <Small title={`Collect ₹${l.fine}`} color={C.good} onPress={async () => {
            if (await ask('Fine collected?', `₹${l.fine} from ${l.name ?? 'this member'}`, 'Yes, collected')) act(() => library.settle(l.id, 'paid', ''), 'Fine recorded');
          }} />
          <Small title="Waive" color={C.warn} onPress={() => open({ type: 'waive', loan: l })} />
        </>
      ) : null}
    </Loan>
  );
}

export function ReturnSheet({ loan: l, onClose, act, busy }) {
  const back = async (condition) => {
    if (condition === 'lost' && !(await ask('Mark as lost?', 'The book price and a lost charge are added to the fine.', 'Lost'))) return;
    let fine = 0;
    if (await act(async () => { fine = (await library.giveBack(l.id, condition)).fine; })) {
      onClose();
      say('Returned', fine ? `Fine to collect: ₹${fine}` : 'No fine.');
    }
  };
  return (
    <Sheet title="Take back book" onClose={onClose}>
      <Loan loan={l} who />
      <T w="m" style={{ textAlign: 'center' }}>How is the book?</T>
      <View style={{ flexDirection: 'row', gap: 8, opacity: busy ? 0.5 : 1 }}>
        <Choice icon="good" label="Good" onPress={() => back('good')} />
        <Choice icon="damaged" label="Damaged" delay={60} onPress={() => back('damaged')} />
        <Choice icon="lost" label="Lost" delay={120} onPress={() => back('lost')} />
      </View>
    </Sheet>
  );
}

// A sheet that asks for one line of text.
export function TextSheet({ title, label, action, hint, chips, onClose, act, busy, save }) {
  const [text, setText] = useState('');
  const [chip, setChip] = useState(chips?.[0]);
  return (
    <Sheet title={title} onClose={onClose}>
      {hint && <T s={12} c={C.mute}>{hint}</T>}
      {chips && <Chips items={chips} value={chip} onChange={setChip} />}
      <Field label={label} value={text} onChangeText={setText} maxLength={120} />
      <Button title={action} icon="checkmark" disabled={busy || !text.trim()} onPress={async () => { if (await act(() => save(text, chip))) onClose(); }} />
    </Sheet>
  );
}

export function MemberSheet({ id, onClose, act, stamp, open }) {
  const job = useCallback(() => library.member(id), [id]);
  const { data: m, error, load } = useFetch(job, stamp);
  const current = m?.loans.filter((l) => !l.returned_on || l.fine_status === 'due') ?? [];
  const past = m?.loans.filter((l) => l.returned_on && l.fine_status !== 'due') ?? [];
  return (
    <Sheet title={m?.name ?? 'Member'} onClose={onClose}>
      <Loading data={m} error={error} onRetry={load} />
      {m && (
        <>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Face name={m.name} size={72} />
            <T s={12} c={C.mute}>{[m.cls || m.role, m.adm].filter(Boolean).join(' · ')}</T>
          </View>
          {m.blocked && <Card style={{ backgroundColor: '#FCE5E3' }}><T s={13} c={C.bad}>{`Blocked: ${m.blocked}`}</T></Card>}
          <Button title="Issue a book" icon="arrow-forward" onPress={() => open({ type: 'issue', member: m })} />
          {current.map((l) => <DeskLoan key={l.id} loan={{ ...l, name: m.name }} act={act} open={open} who={false} />)}
          {!current.length && <Nothing text="No books now" />}
          {past.length > 0 && <T w="b">History</T>}
          {past.slice(0, 20).map((l) => <Loan key={l.id} loan={l} />)}
          {m.blocked
            ? <Soft title="Unblock member" color={C.good} onPress={() => act(() => library.block(m.id, null))} />
            : <Soft title="Block member" color={C.bad} onPress={() => open({ type: 'block', member: m })} />}
        </>
      )}
    </Sheet>
  );
}

const RULES = [
  ['loan_days', 'Days a book is lent'], ['max_student', 'Books for a student'], ['max_staff', 'Books for a teacher'],
  ['fine_per_day', 'Fine for each late day (₹)'], ['grace_days', 'Free late days'], ['max_fine', 'Highest late fine (₹)'],
  ['fine_limit', 'Stop lending when unpaid fine is over (₹)'], ['max_renewals', 'Times a student can renew'],
  ['hold_days', 'Days a reserved book is kept'], ['lost_extra', 'Extra charge for a lost book (₹)'],
];

export function RulesSheet({ settings, onClose, act, busy }) {
  const [f, setF] = useState(() => Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, String(v)])));
  const put = (key) => (v) => setF((o) => ({ ...o, [key]: v }));
  const save = async () => {
    const numbers = Object.fromEntries(RULES.map(([k]) => [k, Number(f[k]) || 0]));
    if (await act(() => library.saveSettings({ ...numbers, hours: f.hours, rules: f.rules }))) onClose();
  };
  return (
    <Sheet title="Library rules" onClose={onClose}>
      {RULES.map(([key, label]) => (
        <View key={key} style={st.row}>
          <T s={13} style={{ flex: 1 }}>{label}</T>
          <Field label={label} value={f[key]} onChangeText={(v) => put(key)(digits(v))} keyboardType="number-pad" style={{ width: 90, textAlign: 'center' }} />
        </View>
      ))}
      <Field label="Opening hours" value={f.hours} onChangeText={put('hours')} maxLength={100} />
      <Field label="Rules shown to students" value={f.rules} onChangeText={put('rules')} maxLength={1000} multiline style={{ minHeight: 90, paddingTop: 12, textAlignVertical: 'top' }} />
      <Button title="Save" icon="checkmark" disabled={busy} onPress={save} />
    </Sheet>
  );
}

export function ResourceSheet({ classes, onClose, act, busy }) {
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('https://');
  const [cls, setCls] = useState('Everyone');
  return (
    <Sheet title="Add to e-library" onClose={onClose}>
      <Field label="Title" value={title} onChangeText={setTitle} maxLength={100} />
      <Field label="Link" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={500} />
      <Chips items={['Everyone', ...classes]} value={cls} onChange={setCls} />
      <Button title="Add" icon="checkmark" disabled={busy || !title.trim() || url.length < 12}
        onPress={async () => { if (await act(() => library.addResource({ title, url: url.trim(), cls: cls === 'Everyone' ? '' : cls }))) onClose(); }} />
    </Sheet>
  );
}
