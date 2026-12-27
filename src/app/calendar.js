import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, Section, Button, st } from '../ui/kit';
import { C } from '../ui/theme';
import { events } from '../data';
import Month from '../ui/Month';
import { MONTHS, EVENT_LOOK, academicMonths, iso } from '../ui/dates';
import { savePdf } from '../ui/pdf';
import { calendarHtml } from '../ui/documentsHtml';

export default function Calendar() {
  const { focus } = useLocalSearchParams(); // a December 2026 day, from a notification
  const [today] = useState(() => new Date());
  const start = focus ? new Date(2026, 11, Number(focus)) : today;
  const months = academicMonths(start);
  const [index, setIndex] = useState(() => months.findIndex((m) => m.month === start.getMonth()));
  const [picked, setPicked] = useState(focus ? Number(focus) : null);
  const { year, month } = months[index];
  const prefix = iso(year, month, 1).slice(0, 8);
  const list = events.filter((e) => e.date.startsWith(prefix) && (!picked || e.date === iso(year, month, picked)));
  const thisMonth = year === today.getFullYear() && month === today.getMonth();
  const go = (step) => { setIndex(index + step); setPicked(null); };

  return (
    <Screen title="Academic calendar" back>
      <Month year={year} month={month} nav onPrev={index > 0 ? () => go(-1) : undefined} onNext={index < 11 ? () => go(1) : undefined}
        selected={picked ?? (thisMonth ? today.getDate() : 0)} onSelect={(d) => setPicked(d === picked ? null : d)}
        cell={(d) => { const e = events.find((x) => x.date === iso(year, month, d)); return e && { fg: EVENT_LOOK[e.type][0], bg: EVENT_LOOK[e.type][1], label: e.title }; }} />
      <Button icon="download-outline" title="Download PDF" onPress={() => savePdf(calendarHtml(start), 'Academic calendar')} />
      <Section title={picked ? `${picked} ${MONTHS[month]}` : MONTHS[month]} action={picked ? 'Show month' : null} onAction={() => setPicked(null)} />
      {list.map((e) => (
        <Card key={e.date + e.title} style={st.row}>
          <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: EVENT_LOOK[e.type][1], alignItems: 'center', justifyContent: 'center' }}>
            <T w="b" c={EVENT_LOOK[e.type][0]}>{Number(e.date.slice(8))}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T w="m">{e.title}</T>
            <T s={12} c={C.mute}>{e.type}</T>
          </View>
        </Card>
      ))}
      {!list.length && <Card><T c={C.mute}>{picked ? 'No events on this day.' : 'No events listed this month.'}</T></Card>}
    </Screen>
  );
}
