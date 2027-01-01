// The librarian's panel: desk, books, members, loans and settings. Also open to an admin.
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips, Section, st } from '../../ui/kit';
import { Loading, Soft, Empty, useLoad, niceDay } from '../../ui/teacher';
import { Search, Field, Tag, Small, useSettled } from '../../ui/libraryKit';
import { BookSheet, ImportSheet, IssueSheet, BookDetail, DeskLoan, ReturnSheet, TextSheet, MemberSheet, RulesSheet, ResourceSheet } from '../../ui/librarySheets';
import { booksPdf, loansPdf } from '../../ui/libraryReport';
import { library } from '../../ui/libraryData';
import { ask, say } from '../../ui/pick';
import { useStore } from '../../store';
import { live } from '../../api';
import { C } from '../../ui/theme';

const TABS = [['desk', 'Desk', 'grid'], ['books', 'Books', 'library'], ['members', 'Members', 'people'], ['loans', 'Loans', 'swap-horizontal'], ['more', 'More', 'settings']];
const LISTS = { Issued: 'open', Overdue: 'overdue', Fines: 'fines', History: 'history' };

const Stat = ({ n, label, color = C.ink, onPress }) => (
  <Card style={s.stat} onPress={onPress}><T s={22} w="b" c={color}>{n}</T><T s={11} c={C.mute}>{label}</T></Card>
);
const Quick = ({ icon, label, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.quick, pressed && { opacity: 0.5 }]}>
    <View style={s.quickIcon}><Ionicons name={icon} size={24} color={C.primary} /></View>
    <T s={11} w="m" style={{ textAlign: 'center' }}>{label}</T>
  </Pressable>
);

function Books({ categories, stamp, open }) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('All');
  const [page, setPage] = useState(0);
  const settled = useSettled(q);
  const job = useCallback(() => library.books({ q: settled, category: category === 'All' ? '' : category, page, stamp }), [settled, category, page, stamp]);
  const { data, error, load } = useLoad(job);
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button icon="add" title="Add book" style={{ flex: 1 }} onPress={() => open({ type: 'book' })} />
        <Soft title="Add many" onPress={() => open({ type: 'import' })} />
      </View>
      <Search value={q} onChange={(v) => { setQ(v); setPage(0); }} label="Title, author, ISBN or code" />
      <Chips items={['All', ...categories]} value={category} onChange={(v) => { setCategory(v); setPage(0); }} />
      <Loading data={data} error={error} onRetry={load} />
      {data?.rows.map((b) => (
        <Card key={b.id} style={[st.row, { padding: 14 }]} onPress={() => open({ type: 'detail', book: b })}>
          <View style={{ flex: 1, gap: 2 }}>
            <T s={14} w="m">{b.title}</T>
            <T s={12} c={C.mute}>{[b.author, b.category, b.shelf && `Shelf ${b.shelf}`].filter(Boolean).join(' · ')}</T>
          </View>
          <Tag text={`${b.free}/${b.copies} free`} color={b.free ? C.good : C.bad} />
        </Card>
      ))}
      {data && !data.rows.length && <Empty text="No books found." />}
      {data && data.total > 30 && (
        <View style={[st.row, { justifyContent: 'space-between' }]}>
          <Soft title="Previous" disabled={!page} onPress={() => setPage(page - 1)} />
          <T s={12} c={C.mute}>{`${page * 30 + 1} to ${Math.min(data.total, page * 30 + 30)} of ${data.total}`}</T>
          <Soft title="Next" disabled={page * 30 + 30 >= data.total} onPress={() => setPage(page + 1)} />
        </View>
      )}
    </>
  );
}

function Members({ stamp, open }) {
  const [q, setQ] = useState('');
  const settled = useSettled(q);
  const job = useCallback(() => library.members(settled, stamp), [settled, stamp]);
  const { data, error, load } = useLoad(job);
  return (
    <>
      <Search value={q} onChange={setQ} label="Name, class or admission no." />
      <Loading data={data} error={error} onRetry={load} />
      {data?.map((m) => (
        <Card key={m.id} style={[st.row, { padding: 14 }]} onPress={() => open({ type: 'member', id: m.id })}>
          <View style={{ flex: 1, gap: 2 }}>
            <T s={14} w="m">{m.name}</T>
            <T s={12} c={C.mute}>{[m.cls || m.role, m.adm].filter(Boolean).join(' · ')}</T>
          </View>
          {m.blocked && <Tag text="Blocked" color={C.bad} />}
          {m.fines > 0 && <Tag text={`₹${m.fines}`} color={C.warn} />}
          <Tag text={`${m.books} book${m.books === 1 ? '' : 's'}`} color={m.books ? C.primary : C.mute} />
        </Card>
      ))}
      {data && !data.length && <Empty text="No one found." />}
    </>
  );
}

function Loans({ list, setList, stamp, act, open }) {
  const [q, setQ] = useState('');
  const settled = useSettled(q);
  const job = useCallback(() => library.loans({ filter: LISTS[list], q: settled, stamp }), [list, settled, stamp]);
  const { data, error, load } = useLoad(job);
  return (
    <>
      <Chips items={Object.keys(LISTS)} value={list} onChange={setList} />
      <Search value={q} onChange={setQ} label="Book, code, name or class" />
      <Loading data={data} error={error} onRetry={load} />
      {data?.map((l) => <DeskLoan key={l.id} loan={l} act={act} open={open} />)}
      {data && !data.length && <Empty text="Nothing here." />}
      {data?.length > 0 && <Soft title="Save as PDF" onPress={() => loansPdf(`Library: ${list.toLowerCase()}`, data)} />}
    </>
  );
}

export default function Library() {
  const { role, logout, setDemoRole, celebrate } = useStore();
  const [tab, setTab] = useState('desk');
  const [list, setList] = useState('Issued');
  const [sheet, setSheet] = useState(null);
  const [code, setCode] = useState('');
  const [stamp, setStamp] = useState(0); // goes up after a change, so every list reads again
  const [working, setWorking] = useState(false);
  const allowed = role === 'librarian' || role === 'admin';
  const job = useCallback(() => (allowed ? library.overview(stamp) : Promise.resolve(null)), [allowed, stamp]);
  const { data, error, load } = useLoad(job);

  if (!allowed) return <Redirect href="/teacher" />;

  const close = () => setSheet(null);
  const act = async (action, done) => {
    if (working) return false;
    setWorking(true);
    try { await action(); setStamp((n) => n + 1); if (done) celebrate(done, 'Library updated'); return true; }
    catch (e) { say('Not done', e.message); return false; }
    finally { setWorking(false); }
  };
  const props = { act, busy: working, onClose: close, open: setSheet, stamp };
  const show = (name) => { setList(name); setTab('loans'); };

  // A code typed or scanned at the desk: an issued book opens for return, a shelf book for issue.
  const lookUp = async () => {
    const c = code.trim().toUpperCase();
    if (!c) return;
    try {
      const loan = (await library.loans({ filter: 'open', q: c })).find((l) => l.code === c);
      if (loan) { setSheet({ type: 'return', loan }); return setCode(''); }
      const book = (await library.books({ q: c, category: '', page: 0 })).rows[0];
      if (!book) return say('Not found', 'No book has this code.');
      setSheet({ type: 'detail', book }); setCode('');
    } catch (e) { say('Not found', e.message); }
  };

  const remind = async () => {
    let sent = 0;
    if (await act(async () => { sent = (await library.remind()).sent; })) say('Reminders', sent ? `${sent} sent.` : 'No one to remind now.');
  };
  const leave = async () => {
    if (live) return logout();
    setDemoRole('student'); router.replace('/');
  };
  const ready = data?.holds.filter((h) => h.status === 'ready') ?? [];
  const waiting = data?.holds.filter((h) => h.status === 'waiting') ?? [];
  const fresh = data?.suggestions.filter((x) => x.status === 'new') ?? [];

  return (
    <Screen title="Library" back={role === 'admin'}
      footer={(
        <View style={s.bar}>
          {TABS.map(([id, label, icon]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)} style={s.tab}>
              <Ionicons name={tab === id ? icon : `${icon}-outline`} size={22} color={tab === id ? C.primary : C.mute} />
              <T s={11} w="m" c={tab === id ? C.primary : C.mute}>{label}</T>
            </Pressable>
          ))}
        </View>
      )}>
      <Loading data={data} error={error} onRetry={load} />
      {data && tab === 'desk' && (
        <>
          <View style={s.stats}>
            <Stat n={data.stats.titles} label="Titles" onPress={() => setTab('books')} />
            <Stat n={data.stats.copies} label="Copies" onPress={() => setTab('books')} />
            <Stat n={data.stats.issued} label="Issued" color={C.primary} onPress={() => show('Issued')} />
            <Stat n={data.stats.overdue} label="Overdue" color={C.bad} onPress={() => show('Overdue')} />
            <Stat n={`₹${data.stats.fines}`} label="Fines due" color={C.warn} onPress={() => show('Fines')} />
            <Stat n={`₹${data.stats.collected}`} label="Got this month" color={C.good} onPress={() => show('History')} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Field label="Scan or type a book code" value={code} onChangeText={setCode} onSubmitEditing={lookUp} autoCapitalize="characters" autoCorrect={false}
              style={{ flex: 1, minWidth: 0, backgroundColor: C.card }} />
            <Soft title="Find" disabled={!code.trim()} onPress={lookUp} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Quick icon="arrow-forward-circle" label="Issue book" onPress={() => setSheet({ type: 'issue' })} />
            <Quick icon="add-circle" label="Add book" onPress={() => setSheet({ type: 'book' })} />
            <Quick icon="megaphone" label="Send notice" onPress={() => setSheet({ type: 'notice' })} />
            <Quick icon="alarm" label="Send reminders" onPress={remind} />
          </View>
          {ready.length > 0 && <Section title="Reserved and ready" />}
          {ready.map((h) => (
            <Card key={h.id} style={{ padding: 14, gap: 8 }}>
              <T s={14} w="m">{h.title}</T>
              <T s={12} c={C.mute}>{`${h.name} · ${h.cls} · keep until ${niceDay(h.ready_until)}`}</T>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Small title="Issue now" color={C.good} onPress={() => act(() => library.issue({ member_id: h.member_id, book_id: h.book_id }), 'Book issued')} />
                <Small title="Cancel" color={C.bad} onPress={async () => { if (await ask('Cancel reservation?', `${h.name}: ${h.title}`, 'Cancel it')) act(() => library.cancelHold(h.id)); }} />
              </View>
            </Card>
          ))}
          {waiting.length > 0 && <Section title="Waiting for a copy" />}
          {waiting.map((h) => (
            <Card key={h.id} style={[st.row, { padding: 14 }]}>
              <View style={{ flex: 1 }}><T s={14} w="m">{h.title}</T><T s={12} c={C.mute}>{`${h.name} · ${h.cls}`}</T></View>
              <Small title="Cancel" color={C.bad} onPress={async () => { if (await ask('Cancel reservation?', `${h.name}: ${h.title}`, 'Cancel it')) act(() => library.cancelHold(h.id)); }} />
            </Card>
          ))}
          {data.popular.length > 0 && (
            <>
              <Section title="Most borrowed" />
              <Card style={{ gap: 8 }}>
                {data.popular.map((p) => <View key={p.title} style={st.row}><T s={13} style={{ flex: 1 }}>{p.title}</T><Tag text={`${p.times}×`} /></View>)}
              </Card>
            </>
          )}
        </>
      )}
      {data && tab === 'books' && <Books categories={data.categories} stamp={stamp} open={setSheet} />}
      {data && tab === 'members' && <Members stamp={stamp} open={setSheet} />}
      {data && tab === 'loans' && <Loans list={list} setList={setList} stamp={stamp} act={act} open={setSheet} />}
      {data && tab === 'more' && (
        <>
          <Button icon="options" title="Library rules and fines" onPress={() => setSheet({ type: 'rules' })} />
          <Section title={`Book requests${fresh.length ? ` (${fresh.length} new)` : ''}`} />
          {data.suggestions.map((x) => (
            <Card key={x.id} style={{ padding: 14, gap: 8 }}>
              <View style={st.row}>
                <View style={{ flex: 1 }}>
                  <T s={14} w="m">{x.title}</T>
                  <T s={12} c={C.mute}>{[x.author, x.name, x.cls].filter(Boolean).join(' · ')}</T>
                </View>
                <Tag text={x.status} color={x.status === 'rejected' ? C.bad : x.status === 'new' ? C.warn : C.good} />
              </View>
              {(x.status === 'new' || x.status === 'approved') && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {x.status === 'new' && <Small title="Approve" color={C.good} onPress={() => act(() => library.answer(x.id, 'approved'))} />}
                  <Small title="Bought" onPress={() => act(() => library.answer(x.id, 'bought'))} />
                  <Small title="Reject" color={C.bad} onPress={() => act(() => library.answer(x.id, 'rejected'))} />
                </View>
              )}
            </Card>
          ))}
          {!data.suggestions.length && <Empty text="No requests from students yet." />}
          <Section title="E-library" action="Add link" onAction={() => setSheet({ type: 'resource' })} />
          {data.resources.map((r) => (
            <Card key={r.id} style={[st.row, { padding: 14 }]}>
              <View style={{ flex: 1 }}><T s={14} w="m">{r.title}</T><T s={11} c={C.mute} numberOfLines={1}>{`${r.cls || 'Everyone'} · ${r.url}`}</T></View>
              <Small title="Remove" color={C.bad} onPress={async () => { if (await ask('Remove this link?', r.title, 'Remove')) act(() => library.removeResource(r.id)); }} />
            </Card>
          ))}
          <Section title="Reports" />
          <Soft title="Catalogue as PDF" onPress={async () => {
            try {
              const all = [];
              for (let page = 0; page < 200; page++) {
                const next = await library.books({ q: '', category: '', page });
                all.push(...next.rows);
                if (all.length >= next.total || !next.rows.length) break;
              }
              await booksPdf(all);
            } catch (e) { say('Report not made', e.message); }
          }} />
          <Section title="Activity" />
          <Card style={{ gap: 10 }}>
            {data.log.slice(0, 30).map((l) => <View key={l.id}><T s={13}>{l.what}</T><T s={11} c={C.mute}>{`${l.who} · ${niceDay(l.on_date)}`}</T></View>)}
            {!data.log.length && <T c={C.mute}>Nothing yet.</T>}
          </Card>
          <Button icon="log-out-outline" title={live ? 'Sign out' : 'Leave librarian panel (demo)'} onPress={leave} />
        </>
      )}

      {sheet?.type === 'book' && <BookSheet {...props} book={sheet.book} categories={data?.categories ?? []} />}
      {sheet?.type === 'import' && <ImportSheet {...props} />}
      {sheet?.type === 'issue' && <IssueSheet {...props} member={sheet.member} book={sheet.book} />}
      {sheet?.type === 'detail' && <BookDetail {...props} book={sheet.book} />}
      {sheet?.type === 'member' && <MemberSheet {...props} id={sheet.id} />}
      {sheet?.type === 'return' && <ReturnSheet {...props} loan={sheet.loan} />}
      {sheet?.type === 'waive' && <TextSheet {...props} title="Waive fine" label="Reason" action={`Waive ₹${sheet.loan.fine}`} save={(text) => library.settle(sheet.loan.id, 'waived', text)} />}
      {sheet?.type === 'block' && <TextSheet {...props} title={`Block ${sheet.member.name}`} label="Reason" action="Block" save={(text) => library.block(sheet.member.id, text)} />}
      {sheet?.type === 'notice' && <TextSheet {...props} title="Send a notice" label="Message to students" action="Send" chips={['All classes', ...(data?.classes ?? [])]}
        save={(text, cls) => library.announce(text, cls === 'All classes' ? null : cls)} />}
      {sheet?.type === 'rules' && <RulesSheet {...props} settings={data.settings} />}
      {sheet?.type === 'resource' && <ResourceSheet {...props} classes={data?.classes ?? []} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: { width: '31%', flexGrow: 1, padding: 12 },
  quick: { flex: 1, alignItems: 'center', gap: 6 },
  quickIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line, paddingVertical: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 44, justifyContent: 'center' },
});
