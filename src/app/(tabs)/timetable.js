import { useState } from 'react';
import { View } from 'react-native';
import { Screen, Card, T, Chips, Badge, Button, st } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import { NOW, timetable } from '../../data';
import { useStore } from '../../store';
import { savePdf } from '../../ui/pdf';
import { timetableHtml } from '../../ui/documentsHtml';

export default function Timetable() {
  const { profile } = useStore();
  const [day, setDay] = useState(NOW.day);
  const time = `${String(Math.floor(NOW.minutes / 60)).padStart(2, '0')}:${String(NOW.minutes % 60).padStart(2, '0')}`;
  return (
    <Screen title="Timetable">
      <Chips items={Object.keys(timetable)} value={day} onChange={setDay} />
      {timetable[day].map((p) => {
        const live = day === NOW.day && time >= p.start && time < p.end;
        return (
          <View key={p.start} style={st.row}>
            <View style={{ width: 46 }}>
              <T s={13} w="m">{p.start}</T>
              <T s={11} c={C.mute}>{p.end}</T>
            </View>
            <Card style={[st.row, { flex: 1, padding: 12, borderWidth: 2, borderColor: live ? C.bus : C.card }]}>
              <Badge subject={p.subject} size={40} />
              <View style={{ flex: 1 }}>
                <T w="m">{SUBJECTS[p.subject].name}</T>
                <T s={12} c={C.mute}>{/^\d/.test(p.room) ? `Room ${p.room}` : p.room}</T>
              </View>
              {live && <T s={12} w="b" c={C.warn}>Now</T>}
            </Card>
          </View>
        );
      })}
      <Button icon="download-outline" title="Download PDF" onPress={() => savePdf(timetableHtml(profile.cls), 'Class timetable', true)} />
    </Screen>
  );
}
