// The student and teacher lists. Removed people are kept behind the "Removed" chip.
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Chips, st } from './kit';
import { C } from './theme';
import { Loading, Soft, useLoad } from './teacher';
import { Add, Search } from './adminKit';
import { Scene } from './adminArt';
import { ask } from './pick';
import Avatar from './Avatar';
import { office } from '../adminData';

const STEP = 50;

export default function PeopleList({ kind }) {
  const { cls: asked } = useLocalSearchParams();
  const job = useCallback(async () => {
    const [list, gone] = await Promise.all([office.people(kind), office.people('left')]);
    return { list, gone: gone.filter((p) => p.kind === kind) };
  }, [kind]);
  const { data, error, load, run, busy } = useLoad(job);
  const [find, setFind] = useState('');
  const [chosen, setChosen] = useState(null);
  const [shown, setShown] = useState(STEP);
  const student = kind === 'student';
  const title = student ? 'Students' : 'Teachers';

  const classes = student ? [...new Set(data?.list.map((p) => p.cls).filter(Boolean))] : [];
  const filter = chosen ?? asked ?? 'All';
  const q = find.trim().toLowerCase();
  const source = filter === 'Removed' ? data?.gone : data?.list;
  const list = (source ?? []).filter((p) => (filter === 'All' || filter === 'Removed' || p.cls === filter)
    && (!q || `${p.name} ${p.adm} ${p.emp_id}`.toLowerCase().includes(q)));

  const erase = async (p) => {
    if (await ask('Delete for ever?', `${p.name} and their records will be gone. This cannot be undone.`, 'Delete')) run(() => office.erase(p.id));
  };

  return (
    <Screen title={title} right={<Add label={`Add ${kind}`} onPress={() => router.push({ pathname: '/admin/person', params: { kind, cls: classes.includes(filter) ? filter : '' } })} />}>
      <Search value={find} onChange={setFind} />
      {student && <Soft title="Import many students" onPress={() => router.push('/admin/import')} />}
      {(classes.length > 0 || data?.gone.length > 0) && (
        <Chips items={['All', ...classes, ...(data?.gone.length ? ['Removed'] : [])]} value={filter} onChange={(v) => { setChosen(v); setShown(STEP); }} />
      )}
      <Loading data={data} error={error} onRetry={load} />
      {list.slice(0, shown).map((p) => (filter === 'Removed' ? (
        <Card key={p.id} style={st.row}>
          <View style={{ flex: 1 }}>
            <T w="m" s={14} numberOfLines={1}>{p.name}</T>
            <T s={11} c={C.mute}>{p.adm || p.emp_id}</T>
          </View>
          <Soft title="Restore" disabled={busy} onPress={() => run(() => office.restore(p.id))} />
          <Pressable accessibilityLabel={`Delete ${p.name} for ever`} disabled={busy} hitSlop={10} onPress={() => erase(p)}>
            <Ionicons name="trash-outline" size={22} color={C.bad} />
          </Pressable>
        </Card>
      ) : (
        <Card key={p.id} style={st.row} onPress={() => router.push({ pathname: '/admin/person', params: { kind, id: p.id } })}>
          <Avatar profile={p} size={44} color={C.soft} textColor={C.primary} />
          <View style={{ flex: 1 }}>
            <T w="m" s={14} numberOfLines={1}>{p.name}</T>
            <T s={11} c={C.mute} numberOfLines={1}>{student ? [p.adm, p.cls, p.roll && `Roll ${p.roll}`].filter(Boolean).join(' · ') : [p.emp_id, p.incharge.join(', ')].filter(Boolean).join(' · ')}</T>
          </View>
          {p.route ? <Ionicons name="bus" size={16} color={C.warn} /> : null}
          {p.must_change && <Ionicons name="key-outline" size={16} color={C.mute} accessibilityLabel="Not signed in yet" />}
          <Ionicons name="chevron-forward" size={18} color={C.mute} />
        </Card>
      )))}
      {list.length > shown && <Soft title={`Show more (${list.length - shown})`} onPress={() => setShown(shown + STEP)} />}
      {data && !list.length && (
        <View style={{ alignItems: 'center', gap: 8, paddingTop: 24 }}>
          <Scene name={student ? 'students' : 'teachers'} width={190} />
          <T c={C.mute}>{q ? 'Nobody found' : 'Tap + to add'}</T>
        </View>
      )}
    </Screen>
  );
}
