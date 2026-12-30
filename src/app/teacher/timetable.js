import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, T, Chips, Badge, Section, st } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import { NOW } from '../../data';
import { TEACHER_DAYS, TEACHER_TIMETABLE, toMins } from '../../ui/teacherSchedule';

export default function TeacherTimetable() {
  const initialDay = TEACHER_TIMETABLE[NOW.day] ? NOW.day : 'Mon';
  const [day, setDay] = useState(initialDay);
  const periods = TEACHER_TIMETABLE[day] ?? [];
  const nextIndex = day === initialDay
    ? periods.findIndex((p) => p.subject !== 'brk' && toMins(p.start) > NOW.minutes)
    : -1;

  return (
    <Screen title="Timetable" back>
      <Chips items={TEACHER_DAYS} value={day} onChange={setDay} />

      <Section title={`${day} schedule`} />
      {periods.map((p, idx) => {
        const isLive = day === initialDay && NOW.minutes >= toMins(p.start) && NOW.minutes < toMins(p.end);
        const isNext = !isLive && idx === nextIndex;
        const isBreak = p.subject === 'brk';
        return (
          <View key={p.start} style={st.row}>
            <View style={{ width: 48 }}>
              <T s={13} w="m">{p.start}</T>
              <T s={11} c={C.mute}>{p.end}</T>
            </View>
            <Card
              style={[
                st.row,
                {
                  flex: 1,
                  padding: 12,
                  borderWidth: 2,
                  borderColor: isLive ? C.bus : isNext ? C.primary : C.card,
                },
              ]}
              onPress={!isBreak ? () => router.push({ pathname: '/teacher/attendance', params: { cls: p.cls } }) : undefined}
            >
              <Badge subject={p.subject} size={42} />
              <View style={{ flex: 1 }}>
                <T w="m" s={15}>{isBreak ? 'Break' : `${SUBJECTS[p.subject].name} · ${p.cls}`}</T>
                <T s={12} c={C.mute}>{p.room}</T>
              </View>
              {isLive && (
                <View style={{ backgroundColor: C.bus, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 }}>
                  <T s={11} w="b" c={C.ink}>Now</T>
                </View>
              )}
              {isNext && (
                <View style={{ backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 }}>
                  <T s={11} w="b" c={C.primary}>Next</T>
                </View>
              )}
            </Card>
          </View>
        );
      })}
    </Screen>
  );
}
