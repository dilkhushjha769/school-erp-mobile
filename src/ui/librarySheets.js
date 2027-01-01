// The bottom sheets of the librarian panel. `act` runs one change and answers true when it worked.
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { T, Button, Card, Chips, st } from './kit';
import { Loading, Soft, Empty, niceDay } from './teacher';
import { Sheet } from './financeSheets';
import { Field, Search, Tag, Small, Loan, useSettled } from './libraryKit';
import { labelsPdf } from './libraryReport';
import { library } from './libraryData';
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

export function BookSheet({ book, categories, onClose, act, busy }) {
  const [f, setF] = useState(() => ({ title: '', author: '', isbn: '', category: '', publisher: '', shelf: '', price: '', copies: '1', ...book, ...(book && { price: String(book.price) }) }));
  const put = (key) => (v) => setF((o) => ({ ...o, [key]: v }));
  const save = async () => {
    if (await act(() => library.saveBook({ ...f, id: book?.id, price: Number(f.price) || 0, copies: Number(f.copies) || 1 }))) onClose();
  };
  return (
    <Sheet title={book ? 'Edit book' : 'Add book'} onClose={onClose}>
      <Field label="Title" value={f.title} onChangeText={put('title')} maxLength={150} />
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

export function ImportSheet({ onClose, act, busy }) {
  const [text, setText] = useState('');
  const list = parse(text);
  return (
    <Sheet title="Add many books" onClose={onClose}>
      <T s={12} c={C.mute}>One book on each line: title, author, category, copies, shelf, ISBN, price. Only the title is needed. You can paste rows from Excel.</T>
      <Field label="Wings of Fire, A. P. J. Abdul Kalam, Biography, 2" value={text} onChangeText={setText} multiline style={{ minHeight: 160, paddingTop: 12, textAlignVertical: 'top' }} />
      <Button title={`Add ${list.length} book${list.length === 1 ? '' : 's'}`} icon="checkmark" disabled={busy || !list.length}
        onPress={async () => { if (await act(() => library.importBooks(list))) onClose(); }} />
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
          <Card style={{ backgroundColor: C.bg }}><T w="m">{what.title}</T><T s={12} c={C.mute}>{what.author}</T></Card>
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
              <View style={{ flex: 1 }}>
                <T s={14} w="m">{who ? r.title : r.name}</T>
                <T s={12} c={C.mute}>{who ? r.author : [r.cls || r.role, r.adm].filter(Boolean).join(' · ')}</T>
              </View>
              {who ? <Tag text={`${r.free} free`} color={r.free ? C.good : C.bad} /> : <Tag text={`${r.books} books`} />}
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
      <T s={12} c={C.mute}>{[book.author, book.category, book.shelf && `Shelf ${book.shelf}`, book.isbn, book.price ? `₹${book.price}` : ''].filter(Boolean).join(' · ')}</T>
      <Button title="Issue this book" icon="arrow-forward" onPress={() => open({ type: 'issue', book })} />
      <Loading data={data} error={error} onRetry={load} />
      {data?.copies.map((c) => (
        <Card key={c.id} style={{ backgroundColor: C.bg, padding: 12, gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Copy ${c.code}`} onPress={() => setChosen(chosen === c.id ? null : c.id)} style={st.row}>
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
      {data && <Soft title="Print code labels" onPress={() => labelsPdf(book, data.copies.filter((c) => c.status !== 'withdrawn'))} />}
      <Soft title="Edit details" onPress={() => open({ type: 'book', book })} />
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
      <T s={13} c={C.mute}>In what condition is it?</T>
      <Button title="Good" icon="checkmark" disabled={busy} onPress={() => back('good')} />
      <Soft title="Damaged" color={C.warn} disabled={busy} onPress={() => back('damaged')} />
      <Soft title="Lost" color={C.bad} disabled={busy} onPress={() => back('lost')} />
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
          <T s={12} c={C.mute}>{[m.cls || m.role, m.adm].filter(Boolean).join(' · ')}</T>
          {m.blocked && <Card style={{ backgroundColor: '#FCE5E3' }}><T s={13} c={C.bad}>{`Blocked: ${m.blocked}`}</T></Card>}
          <Button title="Issue a book" icon="arrow-forward" onPress={() => open({ type: 'issue', member: m })} />
          {current.map((l) => <DeskLoan key={l.id} loan={{ ...l, name: m.name }} act={act} open={open} who={false} />)}
          {!current.length && <Empty text="No books or fines now." />}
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
