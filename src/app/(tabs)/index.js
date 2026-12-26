import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Screen, Card, T, Section, Badge, st } from '../../ui/kit';
import { C, SUBJECTS, FEATURES } from '../../ui/theme';
import { NOW, timetable, attendance } from '../../data';
import { useStore } from '../../store';

const initials = (name) => name.split(' ').map((w) => w[0]).join('').slice(0, 2);
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
// [label, screen title in FEATURES, route]
const links = [
  ['Attendance', 'Attendance', '/attendance'], ['Assignments', 'Assignments', '/assignments'],
  ['Marks', 'Marks', '/marks'], ['Calendar', 'Academic calendar', '/calendar'],
  ['Fees', 'Fees', '/fees'], ['Documents', 'Documents', '/documents'],
  ['Leave', 'Leave', '/leave'], ['Help', 'Help', '/help'],
];

export default function Home() {
  const { assignments, notices, profile: student } = useStore();
  const unread = notices.filter((n) => !n.read).length;
  const today = timetable[NOW.day];
  const now = today.find((p) => NOW.minutes >= mins(p.start) && NOW.minutes < mins(p.end));
  const next = today[today.indexOf(now) + 1];
  const days = Object.values(attendance);
  const percent = Math.round((days.filter((d) => d !== 'A').length / days.length) * 100);
  const due = assignments.filter((a) => !a.done);

  return (
    <Screen>
      <View style={st.row}>
        <View style={{ flex: 1 }}>
          <T s={13} c={C.mute}>{`${NOW.day}, ${NOW.date} ${NOW.month}`}</T>
          <T s={24} w="b">Hi, {student.name.split(' ')[0]}</T>
        </View>
        <Pressable accessibilityLabel={`Notifications, ${unread} new`} onPress={() => router.push('/notifications')} style={[s.avatar, { backgroundColor: C.card }]}>
          <Ionicons name="notifications-outline" size={22} color={C.ink} />
          {unread > 0 && <View style={s.count}><T s={10} w="b" c="#fff">{unread}</T></View>}
        </Pressable>
        <Pressable accessibilityLabel="Open profile" onPress={() => router.push('/profile')} style={s.avatar}>
          <T w="b" c="#fff">{initials(student.name)}</T>
        </Pressable>
      </View>

      {now && (
        <Card style={{ backgroundColor: C.ink }} onPress={() => router.push('/timetable')}>
          <View style={st.row}>
            <Badge subject={now.subject} size={52} />
            <View style={{ flex: 1 }}>
              <T s={22} w="b" c="#fff">{SUBJECTS[now.subject].name}</T>
              <T s={13} c="#C5CAE8">{`${now.room}, till ${now.end}`}</T>
            </View>
            <View style={s.pill}><T s={12} w="b">{`${mins(now.end) - NOW.minutes} min left`}</T></View>
          </View>
          {/* Day rail: the whole school day at a glance */}
          <View style={s.rail}>
            {today.map((p) => (
              <View key={p.start} style={{ flex: mins(p.end) - mins(p.start), height: p === now ? 10 : 6, borderRadius: 5,
                backgroundColor: p === now ? C.bus : mins(p.end) <= NOW.minutes ? '#8C95D6' : '#343E73' }} />
            ))}
          </View>
          {next && <T s={12} c="#C5CAE8">{`Next: ${SUBJECTS[next.subject].name} at ${next.start}`}</T>}
        </Card>
      )}

      <Card style={[st.row, { backgroundColor: C.bus }]} onPress={() => router.push('/bus')}>
        <Ionicons name="bus" size={28} color={C.ink} />
        <View style={{ flex: 1 }}>
          <T w="b">Track school bus</T>
          <T s={12}>{`${student.route}, drop at 14:20`}</T>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.ink} />
      </Card>

      <View style={s.grid}>
        {links.map(([label, feature, href]) => {
          const f = FEATURES[feature];
          return (
            <Pressable key={label} accessibilityRole="button" style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.92 }] }]} onPress={() => router.push(href)}>
              <View style={[s.tileIcon, { backgroundColor: f.tint }]}><Ionicons name={f.icon} size={26} color={f.color} /></View>
              <T s={11} w="m" c={f.color}>{label}</T>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card style={{ flex: 1 }} onPress={() => router.push('/attendance')}>
          <T s={28} w="b" c={C.good}>{percent}%</T>
          <T s={12} c={C.mute}>Attendance</T>
        </Card>
        <Card style={{ flex: 1 }} onPress={() => router.push('/assignments')}>
          <T s={28} w="b" c={C.warn}>{due.length}</T>
          <T s={12} c={C.mute}>Work due</T>
        </Card>
      </View>

      <Section title="Due soon" action="See all" onAction={() => router.push('/assignments')} />
      {due.slice(0, 2).map((a) => (
        <Card key={a.id} style={st.row}>
          <Badge subject={a.subject} />
          <View style={{ flex: 1 }}>
            <T w="m">{a.title}</T>
            <T s={12} c={a.due === 'Today' ? C.bad : C.mute}>{a.due}</T>
          </View>
          <Pressable accessibilityLabel={`Upload ${a.title}`} hitSlop={10} onPress={() => router.push(`/assignments?focus=${a.id}`)}>
            <Ionicons name="cloud-upload-outline" size={26} color={C.primary} />
          </Pressable>
        </Card>
      ))}
      {!due.length && <Card><T c={C.mute}>All work is submitted.</T></Card>}
    </Screen>
  );
}

const s = StyleSheet.create({
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: 4, right: 4, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center' },
  pill: { backgroundColor: C.bus, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  rail: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 16, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  tile: { alignItems: 'center', gap: 6, width: '24%' },
  tileIcon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
