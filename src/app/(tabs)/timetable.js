import { useState } from 'react';
import { View } from 'react-native';
import { Screen, Card, T, Chips, Badge, Button, st } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import { Appear } from '../../ui/motion';
import { clock } from '../../ui/teacherSchedule';
import { useStore } from '../../store';
import { DAYS, useMyTimetable } from '../../academics';
import { savePdf } from '../../ui/pdf';
import { timetableHtml } from '../../ui/documentsHtml';

export default function Timetable() {
  const { profile } = useStore();
  const rows = useMyTimetable();
  const now = clock();
  const [day, setDay] = useState(now.day <= 6 ? now.day : 1);
  const time = `${String(Math.floor(now.minutes / 60)).padStart(2, '0')}:${String(now.minutes % 60).padStart(2, '0')}`;
  const periods = rows.filter((p) => p.day === day);
  return (
    <Screen title="Timetable">
      <Chips items={DAYS} value={DAYS[day - 1]} onChange={(d) => setDay(DAYS.indexOf(d) + 1)} />
      {periods.map((p, i) => {
        const running = day === now.day && time >= p.start && time < p.end;
        return (
          <Appear key={`${day}-${p.start}`} delay={i * 30} style={st.row}>
            <View style={{ width: 46 }}>
              <T s={13} w="m">{p.start}</T>
              <T s={11} c={C.mute}>{p.end}</T>
            </View>
            <Card style={[st.row, { flex: 1, padding: 12, borderWidth: 2, borderColor: running ? C.bus : C.card }]}>
              <Badge subject={p.subject} size={40} />
              <View style={{ flex: 1 }}>
                <T w="m">{p.subject === 'brk' ? 'Break' : SUBJECTS[p.subject].name}</T>
                <T s={12} c={C.mute} numberOfLines={1}>{[p.teacher, /^\d/.test(p.room) ? `Room ${p.room}` : p.room].filter(Boolean).join(' · ')}</T>
              </View>
              {running && <T s={12} w="b" c={C.warn}>Now</T>}
            </Card>
          </Appear>
        );
      })}
      {!periods.length && <Card><T c={C.mute}>No classes on this day.</T></Card>}
      {rows.length > 0 && <Button icon="download-outline" title="Download PDF" onPress={() => savePdf(timetableHtml(profile.cls, rows), 'Class timetable', true)} />}
    </Screen>
  );
}
