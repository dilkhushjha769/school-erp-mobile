// The look of a school day, shared by the student, teacher and office timetables.
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T } from './kit';
import { C, SUBJECTS } from './theme';
import SubjectArt from './SubjectArt';
import { Appear } from './motion';
import { DAYS } from '../academics';

const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

// Monday to Saturday in one row. `value` and `today` are 1 to 6; today carries a dot.
export const DayTabs = ({ value, today, onChange }) => (
  <View style={s.days}>
    {DAYS.map((d, i) => {
      const on = value === i + 1;
      return (
        <Pressable key={d} accessibilityRole="button" accessibilityLabel={d} accessibilityState={{ selected: on }} onPress={() => onChange(i + 1)} style={[s.day, on && { backgroundColor: C.ink }]}>
          <T s={12} w="b" c={on ? '#fff' : C.mute}>{d}</T>
          <View style={[s.dot, today === i + 1 && { backgroundColor: C.bus }]} />
        </Pressable>
      );
    })}
  </View>
);

// One period. The running one turns dark and fills up; `minutes` is the time now.
export function PeriodCard({ period, title, note, running, next, minutes, index, onPress }) {
  const subject = SUBJECTS[period.subject];
  const rest = period.subject === 'brk';
  const passed = running ? Math.min(1, Math.max(0, (minutes - mins(period.start)) / (mins(period.end) - mins(period.start)))) : 0;
  if (rest && !running) {
    return (
      <Appear delay={index * 35} style={s.rest}>
        <View style={s.line} />
        <Ionicons name="cafe" size={14} color={C.mute} />
        <T s={12} w="m" c={C.mute}>{`${title} · ${period.start} – ${period.end}`}</T>
        <View style={s.line} />
      </Appear>
    );
  }
  return (
    <Appear delay={index * 35}>
      <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress}
        style={({ pressed }) => [s.card, { backgroundColor: running ? C.ink : subject.tint }, pressed && { transform: [{ scale: 0.97 }] }]}>
        <View style={[s.stripe, { backgroundColor: running ? C.bus : subject.color }]} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={s.timeRow}>
            <T s={11} w="b" c={running ? C.bus : subject.color}>{`${period.start} – ${period.end}`}</T>
            {(running || next) && (
              <View style={[s.pill, { backgroundColor: running ? C.bus : C.card }]}><T s={10} w="b">{running ? `${mins(period.end) - minutes} min left` : 'Next'}</T></View>
            )}
          </View>
          <T s={18} w="b" c={running ? '#fff' : C.ink} numberOfLines={1}>{title}</T>
          {!!note && <T s={12} c={running ? '#BFD8D2' : C.mute} numberOfLines={1}>{note}</T>}
          {running && <View style={s.rail}><View style={{ width: `${passed * 100}%`, height: '100%', backgroundColor: C.bus }} /></View>}
        </View>
        <View style={s.art}><SubjectArt subject={period.subject} size={44} /></View>
      </Pressable>
    </Appear>
  );
}

const s = StyleSheet.create({
  days: { flexDirection: 'row', gap: 4, padding: 5, borderRadius: 20, backgroundColor: C.card },
  day: { flex: 1, minHeight: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, padding: 14, overflow: 'hidden' },
  stripe: { width: 5, alignSelf: 'stretch', borderRadius: 3 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  rail: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: '#2A4A45', marginTop: 6 },
  art: { width: 60, height: 60, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  rest: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  line: { flex: 1, height: 1, backgroundColor: C.line },
});
