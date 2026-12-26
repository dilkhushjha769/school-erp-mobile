import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Screen, Card, T, Chips, Badge, st } from '../ui/kit';
import { C, SUBJECTS } from '../ui/theme';
import { useStore } from '../store';

export default function Assignments() {
  const { assignments, toggleAssignment } = useStore();
  const [tab, setTab] = useState('Pending');
  const list = assignments.filter((a) => a.done === (tab === 'Submitted'));
  return (
    <Screen title="Assignments" back>
      <Chips items={['Pending', 'Submitted']} value={tab} onChange={setTab} />
      {list.map((a) => (
        <Card key={a.id} style={{ gap: 12 }}>
          <View style={st.row}>
            <Badge subject={a.subject} />
            <View style={{ flex: 1 }}>
              <T w="m">{a.title}</T>
              <T s={12} c={C.mute}>{SUBJECTS[a.subject].name}</T>
            </View>
            {a.grade ? <T s={20} w="b" c={C.good}>{a.grade}</T> : <T s={12} w="m" c={a.due === 'Today' ? C.bad : C.mute}>{a.due}</T>}
          </View>
          {!a.grade && (
            <Pressable onPress={() => toggleAssignment(a.id)} style={{ minHeight: 44, borderRadius: 14, backgroundColor: a.done ? C.soft : C.primary, alignItems: 'center', justifyContent: 'center' }}>
              <T w="m" s={14} c={a.done ? C.primary : '#fff'}>{a.done ? 'Undo submit' : 'Mark as submitted'}</T>
            </Pressable>
          )}
        </Card>
      ))}
      {!list.length && <Card><T c={C.mute}>{tab === 'Pending' ? 'All work is submitted.' : 'Nothing submitted yet.'}</T></Card>}
    </Screen>
  );
}
