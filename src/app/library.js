// The student's library: my books, find and reserve, e-library and rules.
import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips, Section, st } from '../ui/kit';
import { Loading, Soft, useLoad, niceDay } from '../ui/teacher';
import { Search, Field, Tag, Small, Loan, useSettled } from '../ui/libraryKit';
import { LibIcon, Cover, Shelf, Nothing, Bounce, Count, Dots } from '../ui/libraryArt';
import { Sheet } from '../ui/financeSheets';
import { Appear } from '../ui/motion';
import { dayIso } from '../ui/dates';
import { today } from '../staff';
import { library } from '../ui/libraryData';
import BookSuggest from '../ui/BookSuggest';
import { ask, say } from '../ui/pick';
import { useStore } from '../store';
import { C } from '../ui/theme';

const TABS = [['My books', 'books'], ['Search', 'pages'], ['E-library', 'web'], ['Info', 'rules']];

export default function StudentLibrary() {
  const { role, celebrate } = useStore();
  const [tab, setTab] = useState(TABS[0][0]);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('All');
  const [page, setPage] = useState(0);
  const [wish, setWish] = useState('');
  const [author, setAuthor] = useState('');
  const [picked, setPicked] = useState(null); // the book whose card is open
  const [searching, setSearching] = useState(false); // suggestions for the book being asked for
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
      {data && (
        <Appear>
          <Card style={x.hero}>
            <View style={{ flex: 1, gap: 2 }}>
              <Count value={now.length} s={40} w="b" c="#fff" />
              <T s={13} c="#C5CAE8">{now.length === 1 ? 'book with you' : 'books with you'}</T>
              {fines > 0 && <View style={x.fine}><T s={12} w="b">{`Fine ₹${fines}`}</T></View>}
            </View>
            <Shelf width={150} />
          </Card>
        </Appear>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {TABS.map(([name, icon], i) => (
          <Bounce key={name} label={name} delay={i * 50} style={{ flex: 1 }} onPress={() => setTab(name)}>
            <View style={[x.tab, tab === name && x.tabOn]}>
              <LibIcon name={icon} size={38} />
              <T s={11} w="m" c={tab === name ? C.primary : C.ink}>{name}</T>
            </View>
          </Bounce>
        ))}
      </View>
      <Loading data={data} error={error} onRetry={load} />
      {data?.blocked && <Card style={{ backgroundColor: '#FCE5E3' }}><T s={13} c={C.bad}>{`Your library account is stopped: ${data.blocked}. Please see the librarian.`}</T></Card>}

      {data && tab === 'My books' && (
        <>
          {now.map((l) => (
            <Appear key={l.id}>
              <Loan loan={l} today={dayIso(today())}>
                {l.late === 0 && l.renewals < data.settings.max_renewals && <Small title="Renew" onPress={() => act(() => library.myRenew(l.id), 'Renewed')} />}
              </Loan>
            </Appear>
          ))}
          {!now.length && (
            <>
              <Nothing text="No books with you" />
              <Button icon="search" title="Find a book" onPress={() => setTab('Search')} />
            </>
          )}
          {data.holds.length > 0 && <Section title="Reserved" />}
          {data.holds.map((h) => (
            <Card key={h.id} style={[st.row, { padding: 12 }]}>
              <Cover title={h.title} url={h.cover_url} width={42} />
              <View style={{ flex: 1, gap: 4 }}>
                <T s={14} w="m" numberOfLines={1}>{h.title}</T>
                <View style={{ alignSelf: 'flex-start' }}>
                  <Tag text={h.status === 'ready' ? `Collect by ${niceDay(h.ready_until)}` : `Number ${h.place} in line`} color={h.status === 'ready' ? C.good : C.warn} />
                </View>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Cancel ${h.title}`} hitSlop={10}
                onPress={async () => { if (await ask('Cancel reservation?', h.title, 'Cancel it')) act(() => library.myCancel(h.id)); }}>
                <Ionicons name="close-circle" size={28} color={C.line} />
              </Pressable>
            </Card>
          ))}
          {past.length > 0 && <Section title="Read before" />}
          {past.map((l) => <Loan key={l.id} loan={l} />)}
        </>
      )}

      {data && tab === 'Search' && (
        <>
          <Search value={q} onChange={(v) => { setQ(v); setPage(0); }} label="Title or author" />
          <Chips items={['All', ...data.categories]} value={category} onChange={(v) => { setCategory(v); setPage(0); }} />
          <View style={x.covers}>
            {data.books.rows.map((b, i) => (
              <Bounce key={b.id} label={b.title} delay={Math.min(i, 9) * 40} style={x.cell} onPress={() => setPicked(b)}>
                <View style={x.book}>
                  <Cover title={b.title} url={b.cover_url} width={64} />
                  <T s={12} w="m" numberOfLines={2} style={{ textAlign: 'center', minHeight: 34 }}>{b.title}</T>
                  <Dots free={b.free} total={b.copies} />
                </View>
              </Bounce>
            ))}
          </View>
          {!data.books.rows.length && <Nothing text="Not found. Ask for it in Info." icon="books" />}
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
          {data.resources.map((r, i) => (
            <Appear key={r.id} delay={i * 50}>
              <Card style={st.row} onPress={() => Linking.openURL(r.url).catch(() => say('Cannot open', r.url))}>
                <LibIcon name="web" />
                <T s={14} w="m" style={{ flex: 1 }}>{r.title}</T>
                <Ionicons name="arrow-forward-circle" size={30} color={C.primary} />
              </Card>
            </Appear>
          ))}
          {!data.resources.length && <Nothing text="No links yet" icon="web" />}
        </>
      )}

      {data && tab === 'Info' && (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {[['books', data.settings.max_student, 'books'], ['clock', data.settings.loan_days, 'days'], ['coin', `₹${data.settings.fine_per_day}`, 'late a day']].map(([icon, n, label], i) => (
              <Bounce key={label} delay={i * 60} style={{ flex: 1 }}>
                <View style={x.fact}><LibIcon name={icon} size={40} /><T s={20} w="b">{n}</T><T s={11} c={C.mute}>{label}</T></View>
              </Bounce>
            ))}
          </View>
          <Card style={st.row}><LibIcon name="history" /><T s={13} style={{ flex: 1 }}>{data.settings.hours}</T></Card>
          <Card style={st.row}><LibIcon name="rules" /><T s={13} style={{ flex: 1 }}>{data.settings.rules}</T></Card>
          <Section title="Ask for a new book" />
          <Field label="Book name" value={wish} onChangeText={(v) => { setWish(v); setSearching(true); }} maxLength={150} autoCorrect={false} style={{ backgroundColor: C.card }} />
          {searching && <BookSuggest query={wish} onPick={(b) => { setWish(b.title); setAuthor(b.author); setSearching(false); }} />}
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

      {picked && (() => {
        const mine = now.some((l) => l.book_id === picked.id) ? 'With you' : data.holds.some((h) => h.book_id === picked.id) ? 'Reserved' : null;
        return (
          <Sheet title={picked.title} onClose={() => setPicked(null)}>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <Cover title={picked.title} url={picked.cover_url} width={110} />
              <T c={C.mute}>{picked.author}</T>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Tag text={picked.free ? `${picked.free} available` : 'All out'} color={picked.free ? C.good : C.bad} />
                {!!picked.shelf && <Tag text={`Shelf ${picked.shelf}`} color={C.warn} />}
              </View>
            </View>
            {mine ? <Button title={mine} icon="checkmark" disabled /> : !data.blocked && (
              <Button title="Reserve" icon="bookmark" disabled={busy} onPress={async () => { if (await act(() => library.reserve(picked.id), 'Reserved')) setPicked(null); }} />
            )}
          </Sheet>
        );
      })()}
    </Screen>
  );
}

const x = StyleSheet.create({
  hero: { backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingRight: 8 },
  fine: { alignSelf: 'flex-start', backgroundColor: C.bus, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginTop: 4 },
  tab: { alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 20, backgroundColor: C.card, borderWidth: 2, borderColor: C.card },
  tabOn: { borderColor: C.primary, backgroundColor: C.soft },
  covers: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  cell: { width: '31.5%' },
  book: { backgroundColor: C.card, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 6 },
  fact: { backgroundColor: C.card, borderRadius: 20, paddingVertical: 14, alignItems: 'center', gap: 2 },
});
