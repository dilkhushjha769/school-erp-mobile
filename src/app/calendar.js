import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, Section, st } from '../ui/kit';
import { C } from '../ui/theme';
import { events, NOW } from '../data';
import Month from '../ui/Month';

const look = { Event: [C.primary, C.soft], Meeting: [C.warn, '#FFF0D6'], Holiday: [C.bad, '#FCE5E3'] };

export default function Calendar() {
  const { focus } = useLocalSearchParams();
  const [picked, setPicked] = useState(focus ? Number(focus) : null);
  const list = picked ? events.filter((e) => e.date === picked) : events;
  return (
    <Screen title="Academic calendar" back>
      <Month selected={picked ?? NOW.date} onSelect={(d) => setPicked(d === picked ? null : d)}
        cell={(d) => { const e = events.find((x) => x.date === d); return e && { fg: look[e.type][0], bg: look[e.type][1], label: e.title }; }} />
      <Section title={picked ? `${picked} December` : 'Coming up'} action={picked ? 'Show all' : null} onAction={() => setPicked(null)} />
      {list.map((e) => (
        <Card key={e.date} style={st.row}>
          <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: look[e.type][1], alignItems: 'center', justifyContent: 'center' }}>
            <T w="b" c={look[e.type][0]}>{e.date}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T w="m">{e.title}</T>
            <T s={12} c={C.mute}>{e.type}</T>
          </View>
        </Card>
      ))}
      {!list.length && <Card><T c={C.mute}>No events on this day.</T></Card>}
    </Screen>
  );
}
