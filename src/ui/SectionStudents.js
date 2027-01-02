// Strength of a section, adding students to it and moving students in.
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, T, Button, Check, st } from './kit';
import { C } from './theme';
import { Soft } from './teacher';
import { Search } from './adminKit';
import { Appear } from './motion';
import Avatar from './Avatar';
import { office } from '../adminData';

export default function SectionStudents({ cls, data, run, busy }) {
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState([]);
  const [find, setFind] = useState('');
  const mine = data.students.filter((p) => p.cls === cls);
  const q = find.trim().toLowerCase();
  const others = data.students.filter((p) => p.cls !== cls && (!q || `${p.name} ${p.adm} ${p.cls}`.toLowerCase().includes(q)));
  const toggle = (id) => setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const close = () => { setPicking(false); setPicked([]); setFind(''); };
  const move = async () => { if (await run(() => office.moveStudents(cls, picked))) close(); };

  if (picking) {
    return (
      <Appear style={{ gap: 10 }}>
        <Search value={find} onChange={setFind} />
        {others.slice(0, 40).map((p) => (
          <Card key={p.id} style={[st.row, { padding: 10 }]} onPress={() => toggle(p.id)}>
            <Avatar profile={p} size={38} color={C.soft} textColor={C.primary} />
            <View style={{ flex: 1 }}>
              <T s={14} w="m" numberOfLines={1}>{p.name}</T>
              <T s={11} c={C.mute}>{[p.adm, p.cls].filter(Boolean).join(' · ')}</T>
            </View>
            <Check on={picked.includes(p.id)} label={p.name} onPress={() => toggle(p.id)} />
          </Card>
        ))}
        {!others.length && <Card><T c={C.mute}>Nobody else found.</T></Card>}
        {others.length > 40 && <T s={12} c={C.mute} style={{ textAlign: 'center' }}>Search to see more</T>}
        <Button title={picked.length ? `Move ${picked.length} to ${cls}` : 'Choose students'} disabled={!picked.length || busy} onPress={move} />
        <Soft title="Cancel" onPress={close} />
      </Appear>
    );
  }
  return (
    <Appear style={{ gap: 10 }}>
      <Card style={{ alignItems: 'center', gap: 2 }}>
        <T s={40} w="b" c={C.primary}>{mine.length}</T>
        <T s={12} c={C.mute}>Class strength</T>
      </Card>
      <T s={15} w="b">{`Add students to ${cls}`}</T>
      {[
        ['person-add', 'New admission', 'Fill the form for one new student', () => router.push({ pathname: '/admin/person', params: { kind: 'student', cls } })],
        ['swap-horizontal', 'Shift from another class', `Student is already in school, move to ${cls}`, () => setPicking(true)],
        ['document-attach', 'Add a whole list', 'From an Excel, CSV file or photo', () => router.push({ pathname: '/admin/import', params: { cls } })],
      ].map(([icon, title, note, open]) => (
        <Card key={title} style={[st.row, { padding: 12, gap: 12 }]} onPress={open}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={icon} size={22} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T s={14} w="b">{title}</T>
            <T s={11} c={C.mute}>{note}</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.mute} />
        </Card>
      ))}
      {mine.length > 0 && <T s={15} w="b">{`Students in ${cls}`}</T>}
      {mine.map((p) => (
        <Card key={p.id} style={[st.row, { padding: 10 }]} onPress={() => router.push({ pathname: '/admin/person', params: { kind: 'student', id: p.id } })}>
          <Avatar profile={p} size={38} color={C.soft} textColor={C.primary} />
          <View style={{ flex: 1 }}>
            <T s={14} w="m" numberOfLines={1}>{p.name}</T>
            <T s={11} c={C.mute}>{[p.roll && `Roll ${p.roll}`, p.adm].filter(Boolean).join(' · ')}</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.mute} />
        </Card>
      ))}
    </Appear>
  );
}
