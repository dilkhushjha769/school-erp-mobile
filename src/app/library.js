// The student's library: my books, find and reserve, e-library and rules.
import { useCallback, useState } from 'react';
import { Linking, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips, Section, st } from '../ui/kit';
import { Loading, Soft, Empty, useLoad, niceDay } from '../ui/teacher';
import { Search, Field, Tag, Small, Loan, useSettled } from '../ui/libraryKit';
import { library } from '../ui/libraryData';
import { ask, say } from '../ui/pick';
import { useStore } from '../store';
import { C } from '../ui/theme';

const TABS = ['My books', 'Search', 'E-library', 'Info'];

export default function StudentLibrary() {
  const { role, celebrate } = useStore();
  const [tab, setTab] = useState(TABS[0]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('All');
  const [page, setPage] = useState(0);
  const [wish, setWish] = useState('');
  const [author, setAuthor] = useState('');
  const settled = useSettled(q);
  const job = useCallback(() => (role === 'student'
    ? library.mine({ q: settled, category: category === 'All' ? '' : category, page })
    : Promise.resolve(null)), [role, settled, category, page]);
  const { data, error, busy, load, run } = useLoad(job);

  if (role !== 'student') return <Redirect href="/teacher" />;

  const act = async (action, done) => {
    if (busy) return false;
    const ok = await run(action);
    if (ok && done) celebrate(done, 'Library updated');
    return ok;
  };
  const now = data?.loans.filter((l) => !l.returned_on) ?? [];
  const past = data?.loans.filter((l) => l.returned_on) ?? [];
  const fines = data?.loans.filter((l) => l.fine_status === 'due').reduce((a, l) => a + l.fine, 0) ?? 0;

  return (
    <Screen title="Library" back>
      <Chips items={TABS} value={tab} onChange={setTab} />
      <Loading data={data} error={error} onRetry={load} />
      {data?.blocked && <Card style={{ backgroundColor: '#FCE5E3' }}><T s={13} c={C.bad}>{`Your library account is stopped: ${data.blocked}. Please see the librarian.`}</T></Card>}

      {data && tab === 'My books' && (
        <>
          {fines > 0 && (
            <Card style={[st.row, { backgroundColor: '#FFF0D6' }]}>
              <Ionicons name="alert-circle" size={26} color={C.warn} />
              <View style={{ flex: 1 }}><T w="b">{`Fine to pay: ₹${fines}`}</T><T s={12} c={C.mute}>Pay it at the library desk.</T></View>
            </Card>
          )}
          {now.map((l) => (
            <Loan key={l.id} loan={l}>
              {l.late === 0 && l.renewals < data.settings.max_renewals && <Small title="Renew" onPress={() => act(() => library.myRenew(l.id), 'Renewed')} />}
            </Loan>
          ))}
          {!now.length && (
            <Card style={{ gap: 12 }}>
              <T c={C.mute}>You have no library books now.</T>
              <Button icon="search" title="Find a book" onPress={() => setTab('Search')} />
            </Card>
          )}
          {data.holds.length > 0 && <Section title="Reserved" />}
          {data.holds.map((h) => (
            <Card key={h.id} style={[st.row, { padding: 14 }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <T s={14} w="m">{h.title}</T>
                <T s={12} c={h.status === 'ready' ? C.good : C.mute}>{h.status === 'ready' ? `Ready. Collect by ${niceDay(h.ready_until)}` : `Waiting, number ${h.place} in line`}</T>
              </View>
              <Small title="Cancel" color={C.bad} onPress={async () => { if (await ask('Cancel reservation?', h.title, 'Cancel it')) act(() => library.myCancel(h.id)); }} />
            </Card>
          ))}
          {past.length > 0 && <Section title="History" />}
          {past.map((l) => <Loan key={l.id} loan={l} />)}
        </>
      )}

      {data && tab === 'Search' && (
        <>
          <Search value={q} onChange={(v) => { setQ(v); setPage(0); }} label="Title or author" />
          <Chips items={['All', ...data.categories]} value={category} onChange={(v) => { setCategory(v); setPage(0); }} />
          {data.books.rows.map((b) => {
            const mine = now.some((l) => l.book_id === b.id) ? 'With you' : data.holds.some((h) => h.book_id === b.id) ? 'Reserved' : null;
            return (
              <Card key={b.id} style={[st.row, { padding: 14 }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <T s={14} w="m">{b.title}</T>
                  <T s={12} c={C.mute}>{[b.author, b.shelf && `Shelf ${b.shelf}`].filter(Boolean).join(' · ')}</T>
                  <View style={{ alignSelf: 'flex-start' }}><Tag text={b.free ? `${b.free} available` : 'All out'} color={b.free ? C.good : C.bad} /></View>
                </View>
                {mine ? <Tag text={mine} /> : !data.blocked && <Small title="Reserve" onPress={() => act(() => library.reserve(b.id), 'Reserved')} />}
              </Card>
            );
          })}
          {!data.books.rows.length && <Empty text="No books found. You can ask for it under Info." />}
          {data.books.total > 30 && (
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <Soft title="Previous" disabled={!page} onPress={() => setPage(page - 1)} />
              <Soft title="Next" disabled={page * 30 + 30 >= data.books.total} onPress={() => setPage(page + 1)} />
            </View>
          )}
        </>
      )}

      {data && tab === 'E-library' && (
        <>
          {data.resources.map((r) => (
            <Card key={r.id} style={st.row} onPress={() => Linking.openURL(r.url).catch(() => say('Cannot open', r.url))}>
              <Ionicons name="globe-outline" size={26} color={C.primary} />
              <View style={{ flex: 1 }}><T s={14} w="m">{r.title}</T><T s={11} c={C.mute} numberOfLines={1}>{r.url}</T></View>
              <Ionicons name="open-outline" size={18} color={C.mute} />
            </Card>
          ))}
          {!data.resources.length && <Empty text="No links yet." />}
        </>
      )}

      {data && tab === 'Info' && (
        <>
          <Card style={{ gap: 6 }}>
            <T w="b">Open</T>
            <T s={13}>{data.settings.hours}</T>
            <T w="b" style={{ marginTop: 8 }}>Rules</T>
            <T s={13}>{data.settings.rules}</T>
            <T s={12} c={C.mute} style={{ marginTop: 8 }}>
              {`${data.settings.max_student} books for ${data.settings.loan_days} days. Late fine ₹${data.settings.fine_per_day} a day.`}
            </T>
          </Card>
          <Section title="Ask for a new book" />
          <Field label="Book name" value={wish} onChangeText={setWish} maxLength={150} style={{ backgroundColor: C.card }} />
          <Field label="Author (if you know)" value={author} onChangeText={setAuthor} maxLength={100} style={{ backgroundColor: C.card }} />
          <Button icon="paper-plane" title="Send request" disabled={busy || !wish.trim()} onPress={async () => {
            if (await act(() => library.suggest({ title: wish.trim(), author: author.trim() }), 'Request sent')) { setWish(''); setAuthor(''); }
          }} />
          {data.suggestions.map((x) => (
            <Card key={x.id} style={[st.row, { padding: 14 }]}>
              <T s={14} style={{ flex: 1 }}>{x.title}</T>
              <Tag text={x.status === 'new' ? 'Sent' : x.status} color={x.status === 'rejected' ? C.bad : x.status === 'new' ? C.warn : C.good} />
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
