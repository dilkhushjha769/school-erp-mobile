import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, T, Chips, Badge, st } from '../../../ui/kit';
import { C, SUBJECTS } from '../../../ui/theme';
import { Loading, Empty, useLoad } from '../../../ui/teacher';
import { WEEK, clock, toMins } from '../../../ui/teacherSchedule';
import { staff } from '../../../staff';

const Pill = ({ label, bg, fg }) => (
  <View style={{ backgroundColor: bg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 }}>
    <T s={11} w="b" c={fg}>{label}</T>
  </View>
);

export default function TeacherTimetable() {
  const now = clock();
  const [day, setDay] = useState(now.day <= 6 ? now.day : 1);
  const { data, error, load } = useLoad(staff.timetable);
  const periods = (data ?? []).filter((p) => p.day === day);
  const next = day === now.day ? periods.find((p) => p.subject !== 'brk' && toMins(p.start) > now.minutes) : null;

  return (
    <Screen title="Timetable">
      <Chips items={WEEK} value={WEEK[day - 1]} onChange={(d) => setDay(WEEK.indexOf(d) + 1)} />
      <Loading data={data} error={error} onRetry={load} />
      {periods.map((p) => {
        const running = day === now.day && now.minutes >= toMins(p.start) && now.minutes < toMins(p.end);
        const isBreak = p.subject === 'brk';
        return (
          <View key={p.start} style={st.row}>
            <View style={{ width: 48 }}>
              <T s={13} w="m">{p.start}</T>
              <T s={11} c={C.mute}>{p.end}</T>
            </View>
            <Card
              style={[st.row, { flex: 1, padding: 12, borderWidth: 2, borderColor: running ? C.bus : p === next ? C.primary : C.card }]}
              onPress={isBreak ? undefined : () => router.push({ pathname: '/teacher/attendance', params: { cls: p.cls } })}
            >
              <Badge subject={p.subject} size={42} />
              <View style={{ flex: 1 }}>
                <T w="m" s={15}>{isBreak ? 'Break' : p.cls}</T>
                <T s={12} c={C.mute}>{[!isBreak && SUBJECTS[p.subject].name, p.room].filter(Boolean).join(' · ')}</T>
              </View>
              {running && <Pill label="Now" bg={C.bus} fg={C.ink} />}
              {p === next && <Pill label="Next" bg={C.soft} fg={C.primary} />}
            </Card>
          </View>
        );
      })}
      {data && !periods.length && <Empty text="No classes on this day." />}
    </Screen>
  );
}
