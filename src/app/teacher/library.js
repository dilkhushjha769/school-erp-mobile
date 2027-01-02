// The librarian's panel: desk, books, members, loans and settings. Also open to an admin.
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips, Section, st } from '../../ui/kit';
import { LibIcon, Cover, Shelf, Nothing, Bounce, Count, Face, Dots } from '../../ui/libraryArt';
import TabIcon from '../../ui/TabIcon';
import { Appear } from '../../ui/motion';
import { Loading, Soft, useLoad, niceDay } from '../../ui/teacher';
import { Search, Field, Tag, Small, Choice, useSettled } from '../../ui/libraryKit';
import { BookSheet, ImportSheet, IssueSheet, BookDetail, DeskLoan, ReturnSheet, TextSheet, MemberSheet, RulesSheet, ResourceSheet } from '../../ui/librarySheets';
import { booksPdf, loansPdf } from '../../ui/libraryReport';
import { library } from '../../ui/libraryData';
import { ask, say } from '../../ui/pick';
import { useStore } from '../../store';
import { live } from '../../api';
import { C } from '../../ui/theme';

const TABS = [['desk', 'Desk', 'grid'], ['books', 'Books', 'library'], ['members', 'Members', 'people'], ['loans', 'Loans', 'swap-horizontal'], ['more', 'More', 'settings']];
const LISTS = { Issued: 'open', Overdue: 'overdue', Fines: 'fines', History: 'history' };

const Stat = ({ icon, n, prefix, label, delay, onPress }) => (
  <Bounce label={`${label}: ${n}`} onPress={onPress} delay={delay} style={s.stat}>
    <View style={s.statBox}>
      <LibIcon name={icon} size={38} />
      <Count value={n} prefix={prefix} s={20} w="b" />
      <T s={11} c={C.mute}>{label}</T>
    </View>
  </Bounce>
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
      <View style={s.covers}>
        {data?.rows.map((b, i) => (
          <Bounce key={b.id} label={b.title} delay={Math.min(i, 9) * 40} style={s.coverCell} onPress={() => open({ type: 'detail', book: b })}>
            <View style={s.coverCard}>
              <Cover title={b.title} url={b.cover_url} width={64} />
              <T s={12} w="m" numberOfLines={2} style={{ textAlign: 'center', minHeight: 34 }}>{b.title}</T>
              <Dots free={b.free} total={b.copies} />
            </View>
          </Bounce>
        ))}
      </View>
      {data && !data.rows.length && <Nothing text="No books found" icon="books" />}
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
      {data?.map((m, i) => (
        <Appear key={m.id} delay={Math.min(i, 8) * 40}>
          <Card style={[st.row, { padding: 12 }]} onPress={() => open({ type: 'member', id: m.id })}>
            <Face name={m.name} />
            <View style={{ flex: 1, gap: 2 }}>
              <T s={14} w="m">{m.name}</T>
              <T s={12} c={C.mute}>{m.cls || m.role}</T>
            </View>
            {m.blocked && <Tag text="Blocked" color={C.bad} />}
            {m.fines > 0 && <Tag text={`₹${m.fines}`} color={C.warn} />}
            {m.books > 0 && <View style={st.row}><LibIcon name="books" size={26} /><T w="b">{m.books}</T></View>}
          </Card>
        </Appear>
      ))}
      {data && !data.length && <Nothing text="No one found" />}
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
      {data && !data.length && <Nothing text="All clear" icon="good" />}
      {data?.length > 0 && <Soft title="Save as PDF" onPress={() => loansPdf(`Library: ${list.toLowerCase()}`, data)} />}
    </>
  );
}

export default function Library() {
  const { role, logout, setDemoRole, celebrate } = useStore();
  const [tab, setTab] = useState('desk');
  const [part, setPart] = useState(null); // which tile is open under More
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
  const catalogue = async () => {
    try {
      const all = [];
      for (let page = 0; page < 200; page++) {
        const next = await library.books({ q: '', category: '', page });
        all.push(...next.rows);
        if (all.length >= next.total || !next.rows.length) break;
      }
      await booksPdf(all);
    } catch (e) { say('Report not made', e.message); }
  };
  const ready = data?.holds.filter((h) => h.status === 'ready') ?? [];
  const waiting = data?.holds.filter((h) => h.status === 'waiting') ?? [];
  const fresh = data?.suggestions.filter((x) => x.status === 'new') ?? [];

  return (
    <Screen title="Library" back={role === 'admin'}
      footer={(
        <View style={s.bar}>
          {TABS.map(([id, label, icon]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: tab === id }} onPress={() => { setTab(id); setPart(null); }} style={s.tab}>
              <TabIcon icon={icon} color={tab === id ? C.primary : C.mute} focused={tab === id} />
              <T s={11} w="m" c={tab === id ? C.primary : C.mute}>{label}</T>
            </Pressable>
          ))}
        </View>
      )}>
      <Loading data={data} error={error} onRetry={load} />
      {data && tab === 'desk' && (
        <>
          <Appear>
            <Card style={s.hero}>
              <View style={{ flex: 1, gap: 2 }}>
                <Count value={data.stats.issued} s={40} w="b" c="#fff" />
                <T s={13} c="#C5CAE8">books out today</T>
              </View>
              <Shelf width={150} />
            </Card>
          </Appear>
          <View style={s.scan}>
            <LibIcon name="scan" size={34} />
            <Field label="Scan or type a book code" value={code} onChangeText={setCode} onSubmitEditing={lookUp} autoCapitalize="characters" autoCorrect={false}
              style={{ flex: 1, minWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, outlineStyle: 'none' }} />
            <Pressable accessibilityRole="button" accessibilityLabel="Find" disabled={!code.trim()} onPress={lookUp} style={[s.go, !code.trim() && { opacity: 0.35 }]}>
              <Ionicons name="arrow-forward" size={20} color="#fff" />
            </Pressable>
          </View>
          <View style={s.choices}>
            <Choice icon="issue" label="Issue" onPress={() => setSheet({ type: 'issue' })} />
            <Choice icon="add" label="Add book" delay={60} onPress={() => setSheet({ type: 'book' })} />
            <Choice icon="notice" label="Notice" delay={120} onPress={() => setSheet({ type: 'notice' })} />
            <Choice icon="remind" label="Remind" delay={180} onPress={remind} />
          </View>
          <View style={s.stats}>
            <Stat icon="clock" n={data.stats.overdue} label="Late" delay={80} onPress={() => show('Overdue')} />
            <Stat icon="coin" n={data.stats.fines} prefix="₹" label="Fines" delay={140} onPress={() => show('Fines')} />
            <Stat icon="bag" n={data.stats.collected} prefix="₹" label="Collected" delay={200} onPress={() => show('History')} />
          </View>
          <View style={s.stats}>
            <Stat icon="books" n={data.stats.titles} label="Titles" delay={240} onPress={() => setTab('books')} />
            <Stat icon="copies" n={data.stats.copies} label="Copies" delay={280} onPress={() => setTab('books')} />
          </View>
          {ready.length + waiting.length > 0 && <Section title="Reservations" />}
          {[...ready, ...waiting].map((h) => (
            <Card key={h.id} style={[st.row, { padding: 12 }]}>
              <Cover title={h.title} url={h.cover_url} width={42} />
              <View style={{ flex: 1, gap: 4 }}>
                <T s={14} w="m" numberOfLines={1}>{h.title}</T>
                <T s={12} c={C.mute} numberOfLines={1}>{h.name}</T>
                <View style={{ alignSelf: 'flex-start' }}><Tag text={h.status === 'ready' ? `Ready till ${niceDay(h.ready_until)}` : 'Waiting'} color={h.status === 'ready' ? C.good : C.warn} /></View>
              </View>
              {h.status === 'ready' && <Small title="Issue now" color={C.good} onPress={() => act(() => library.issue({ member_id: h.member_id, book_id: h.book_id }), 'Book issued')} />}
              <Pressable accessibilityRole="button" accessibilityLabel={`Cancel reservation of ${h.name}`} hitSlop={8}
                onPress={async () => { if (await ask('Cancel reservation?', `${h.name}: ${h.title}`, 'Cancel it')) act(() => library.cancelHold(h.id)); }}>
                <Ionicons name="close-circle" size={26} color={C.line} />
              </Pressable>
            </Card>
          ))}
          {data.popular.length > 0 && (
            <>
              <Section title="Most loved" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
                {data.popular.map((p, i) => (
                  <Bounce key={p.title} delay={i * 60} style={{ width: 82 }}>
                    <View style={{ alignItems: 'center', gap: 6 }}>
                      <Cover title={p.title} url={p.cover_url} width={70} />
                      <T s={11} numberOfLines={2} style={{ textAlign: 'center' }}>{p.title}</T>
                    </View>
                  </Bounce>
                ))}
              </ScrollView>
            </>
          )}
        </>
      )}
      {data && tab === 'books' && <Books categories={data.categories} stamp={stamp} open={setSheet} />}
      {data && tab === 'members' && <Members stamp={stamp} open={setSheet} />}
      {data && tab === 'loans' && <Loans list={list} setList={setList} stamp={stamp} act={act} open={setSheet} />}
      {data && tab === 'more' && !part && (
        <View style={s.tiles}>
          {[
            ['rules', 'Rules & fines', () => setSheet({ type: 'rules' })],
            ['request', 'Book requests', () => setPart('requests'), fresh.length],
            ['web', 'E-library', () => setPart('web')],
            ['report', 'Catalogue PDF', catalogue],
            ['history', 'Activity', () => setPart('activity')],
            ['exit', live ? 'Sign out' : 'Leave demo', leave],
          ].map(([icon, label, onPress, badge], i) => (
            <View key={label} style={s.tile}><Choice icon={icon} label={label} onPress={onPress} badge={badge} delay={i * 50} /></View>
          ))}
        </View>
      )}
      {data && tab === 'more' && part && <Soft title="‹  Back" onPress={() => setPart(null)} style={{ alignSelf: 'flex-start' }} />}
      {data && tab === 'more' && part === 'requests' && (
        <>
          {data.suggestions.map((x) => (
            <Card key={x.id} style={{ padding: 12, gap: 10 }}>
              <View style={st.row}>
                <Cover title={x.title} width={42} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T s={14} w="m">{x.title}</T>
                  <T s={12} c={C.mute}>{x.name}</T>
                </View>
                <Tag text={x.status} color={x.status === 'rejected' ? C.bad : x.status === 'new' ? C.warn : C.good} />
              </View>
              {(x.status === 'new' || x.status === 'approved') && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Small title="Add to library" onPress={() => setSheet({ type: 'book', wish: x })} />
                  {x.status === 'new' && <Small title="Approve" color={C.good} onPress={() => act(() => library.answer(x.id, 'approved'))} />}
                  <Small title="Bought" onPress={() => act(() => library.answer(x.id, 'bought'))} />
                  <Small title="Reject" color={C.bad} onPress={() => act(() => library.answer(x.id, 'rejected'))} />
                </View>
              )}
            </Card>
          ))}
          {!data.suggestions.length && <Nothing text="No requests yet" icon="request" />}
        </>
      )}
      {data && tab === 'more' && part === 'web' && (
        <>
          <Button icon="add" title="Add link" onPress={() => setSheet({ type: 'resource' })} />
          {data.resources.map((r) => (
            <Card key={r.id} style={[st.row, { padding: 12 }]}>
              <LibIcon name="web" />
              <View style={{ flex: 1 }}><T s={14} w="m">{r.title}</T><T s={12} c={C.mute}>{r.cls || 'Everyone'}</T></View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${r.title}`} hitSlop={8}
                onPress={async () => { if (await ask('Remove this link?', r.title, 'Remove')) act(() => library.removeResource(r.id)); }}>
                <Ionicons name="trash-outline" size={20} color={C.bad} />
              </Pressable>
            </Card>
          ))}
          {!data.resources.length && <Nothing text="No links yet" icon="web" />}
        </>
      )}
      {data && tab === 'more' && part === 'activity' && (
        <>
          {data.log.slice(0, 30).map((l) => (
            <Card key={l.id} style={[st.row, { padding: 12 }]}>
              <LibIcon name={l.what.startsWith('Issued') ? 'issue' : l.what.startsWith('Returned') ? 'back' : l.what.startsWith('Fine') ? 'coin' : 'history'} size={34} />
              <View style={{ flex: 1 }}><T s={13}>{l.what}</T><T s={11} c={C.mute}>{`${l.who} · ${niceDay(l.on_date)}`}</T></View>
            </Card>
          ))}
          {!data.log.length && <Nothing text="Nothing yet" icon="history" />}
        </>
      )}

      {sheet?.type === 'book' && <BookSheet {...props} book={sheet.book} wish={sheet.wish} categories={data?.categories ?? []} />}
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
  hero: { backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingRight: 8 },
  scan: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderRadius: 20, padding: 8, paddingLeft: 12 },
  go: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  choices: { flexDirection: 'row', gap: 6, paddingVertical: 4 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1 },
  statBox: { backgroundColor: C.card, borderRadius: 20, paddingVertical: 12, alignItems: 'center', gap: 2 },
  covers: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  coverCell: { width: '31.5%' },
  coverCard: { backgroundColor: C.card, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 6 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, paddingTop: 8 },
  tile: { width: '33.33%', flexDirection: 'row' },
  bar: { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line, paddingVertical: 6 },
  tab: { flex: 1, alignItems: 'center', gap: 2, minHeight: 48, justifyContent: 'center' },
});
