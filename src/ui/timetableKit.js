// The look of a school day, shared by the student, teacher and office timetables:
// a week strip, then one timeline with a coloured tile for each subject.
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T } from './kit';
import { C, SUBJECTS } from './theme';
import SubjectArt from './SubjectArt';
import { Appear } from './motion';
import { DAYS } from '../academics';

const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
// 13:10 is read as 1:10 in school.
export const short = (t) => `${Number(t.slice(0, 2)) % 12 || 12}:${t.slice(3)}`;

// Monday to Saturday in one row. `value` and `today` are 1 to 6; today carries a dot.
export const DayTabs = ({ value, today, onChange }) => (
  <View style={s.days}>
    {DAYS.map((d, i) => {
      const on = value === i + 1;
      return (
        <Pressable key={d} accessibilityRole="button" accessibilityLabel={d} accessibilityState={{ selected: on }} onPress={() => onChange(i + 1)} style={[s.day, on && { backgroundColor: C.primary }]}>
          <T s={13} w="b" c={on ? '#fff' : C.mute}>{d}</T>
          <View style={[s.dot, today === i + 1 && { backgroundColor: C.bus }]} />
        </Pressable>
      );
    })}
  </View>
);

// The time on the left and the line that joins the day. `color` fills the node.
export const Rail = ({ start, color, first, last, children }) => (
  <View style={s.row}>
    <View style={s.time}>
      <T s={14} w="b">{short(start)}</T>
      <T s={10} c={C.mute}>{Number(start.slice(0, 2)) < 12 ? 'AM' : 'PM'}</T>
    </View>
    <View style={s.track}>
      <View style={[s.line, { top: 0, height: 22, opacity: first ? 0 : 1 }]} />
      <View style={[s.line, { top: 22, bottom: -10, opacity: last ? 0 : 1 }]} />
      <View style={[s.node, { borderColor: color }]} />
    </View>
    <View style={{ flex: 1 }}>{children}</View>
  </View>
);

// One period. The running one is outlined in its subject colour and fills up.
export function PeriodCard({ period, title, note, running, next, minutes, index, first, last, onPress }) {
  const subject = SUBJECTS[period.subject];
  const rest = period.subject === 'brk';
  const length = mins(period.end) - mins(period.start);
  const passed = running ? Math.min(1, Math.max(0, (minutes - mins(period.start)) / length)) : 0;
  return (
    <Appear delay={index * 35}>
      <Rail start={period.start} color={rest ? C.line : subject.color} first={first} last={last}>
        {rest ? (
          <View style={s.rest}>
            <Ionicons name="cafe" size={16} color={C.warn} />
            <T s={13} w="m" c={C.warn} style={{ flex: 1 }}>{title}</T>
            <T s={11} c={C.warn}>{running ? `${mins(period.end) - minutes} min left` : `${length} min`}</T>
          </View>
        ) : (
          <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress}
            style={({ pressed }) => [s.card, running && { borderColor: subject.color }, pressed && { transform: [{ scale: 0.97 }] }]}>
            <View style={s.body}>
              <View style={[s.art, { backgroundColor: subject.tint }]}><SubjectArt subject={period.subject} size={40} /></View>
              <View style={{ flex: 1, gap: 1 }}>
                <T s={16} w="b" numberOfLines={1}>{title}</T>
                {!!note && <T s={12} c={C.mute} numberOfLines={1}>{note}</T>}
                <T s={11} c={C.mute}>{`till ${short(period.end)}`}</T>
              </View>
              {(running || next) && (
                <View style={[s.pill, { backgroundColor: running ? subject.color : subject.tint }]}>
                  <T s={10} w="b" c={running ? '#fff' : subject.color}>{running ? `${mins(period.end) - minutes} min left` : 'Next'}</T>
                </View>
              )}
            </View>
            {running && <View style={[s.bar, { backgroundColor: subject.tint }]}><View style={{ width: `${passed * 100}%`, height: '100%', backgroundColor: subject.color }} /></View>}
          </Pressable>
        )}
      </Rail>
    </Appear>
  );
}

const s = StyleSheet.create({
  days: { flexDirection: 'row', gap: 4, padding: 5, borderRadius: 20, backgroundColor: C.card },
  day: { flex: 1, minHeight: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  row: { flexDirection: 'row', gap: 8 },
  time: { width: 40, paddingTop: 12 },
  track: { width: 14, alignItems: 'center' },
  line: { position: 'absolute', width: 2, backgroundColor: C.line },
  node: { marginTop: 16, width: 12, height: 12, borderRadius: 6, borderWidth: 3, backgroundColor: C.card },
  card: { borderRadius: 20, borderWidth: 2, borderColor: C.card, backgroundColor: C.card, overflow: 'hidden' },
  body: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 },
  art: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pill: { borderRadius: 9, paddingHorizontal: 8, paddingVertical: 4 },
  bar: { height: 4 },
  rest: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 16, backgroundColor: '#FFF0D6' },
});
