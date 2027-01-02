import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Screen, Card, T, Section, Badge, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { NOW } from '../../data';
import { useMyTimetable } from '../../academics';
import { clock } from '../../ui/teacherSchedule';
import { live } from '../../api';
import Avatar from '../../ui/Avatar';
import ClassBanner from '../../ui/ClassBanner';
import StudentIcon from '../../ui/studentArt';
import { useStore } from '../../store';

const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
// [two-line label, icon, route]
const links = [
  ['My\nattendance', 'attendance', '/attendance'], ['Submit\nwork', 'homework', '/assignments'],
  ['Exam\nmarks', 'grade', '/marks'], ['School\ncalendar', 'calendar', '/calendar'],
  ['Pay\nfees', 'fees', '/fees'], ['My\ndocuments', 'documents', '/documents'],
  ['Apply\nleave', 'leave', '/leave'], ['Get\nhelp', 'help', '/help'],
];

export default function Home() {
  const { assignments, notices, attendance, profile: student } = useStore();
  const unread = notices.filter((n) => !n.read).length;
  const time = clock();
  const today = useMyTimetable().filter((p) => p.day === time.day);
  const now = today.find((p) => time.minutes >= mins(p.start) && time.minutes < mins(p.end));
  const next = today[today.indexOf(now) + 1];
  const days = Object.values(attendance);
  const percent = days.length ? Math.round((days.filter((d) => d !== 'A').length / days.length) * 100) : null;
  const due = assignments.filter((a) => !a.done);

  return (
    <Screen>
      <View style={st.row}>
        <View style={{ flex: 1 }}>
          <T s={13} c={C.mute}>{live ? new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : `${NOW.day}, ${NOW.date} ${NOW.month}`}</T>
          <T s={24} w="b">Hi, {student.name.split(' ')[0]}</T>
        </View>
        <Pressable accessibilityLabel={`Notifications, ${unread} new`} onPress={() => router.push('/notifications')} style={[s.avatar, { backgroundColor: C.card }]}>
          <Ionicons name="notifications-outline" size={22} color={C.ink} />
          {unread > 0 && <View style={s.count}><T s={10} w="b" c="#fff">{unread}</T></View>}
        </Pressable>
        <Pressable accessibilityLabel="Open profile" onPress={() => router.push('/profile')} style={s.avatar}>
          <Avatar profile={student} />
        </Pressable>
      </View>

      {!student.photo && (
        <Card style={[st.row, { backgroundColor: C.soft }]} onPress={() => router.push('/profile')}>
          <Ionicons name="camera" size={26} color={C.primary} />
          <View style={{ flex: 1 }}>
            <T w="b" s={14}>Add your photo</T>
            <T s={12} c={C.mute}>A clear face, for attendance</T>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.primary} />
        </Card>
      )}

      {now && <ClassBanner now={now} next={next} day={today} minutes={time.minutes} mins={mins} onPress={() => router.push('/timetable')} />}

      <Card style={[st.row, { backgroundColor: C.bus }]} onPress={() => router.push('/bus')}>
        <Ionicons name="bus" size={28} color={C.ink} />
        <View style={{ flex: 1 }}>
          <T w="b">My bus</T>
          <T s={12}>{student.route ? `${student.route}, drop at 14:20` : 'No route yet'}</T>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.ink} />
      </Card>

      <Card style={st.row} onPress={() => router.push('/library')}>
        <StudentIcon name="library" size={40} />
        <View style={{ flex: 1 }}>
          <T w="b">My library</T>
          <T s={12} c={C.mute}>My books, reserve and e-library</T>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.mute} />
      </Card>

      <Card style={st.row} onPress={() => router.push('/exams')}>
        <StudentIcon name="grade" size={40} />
        <View style={{ flex: 1 }}>
          <T w="b">My exams</T>
          <T s={12} c={C.mute}>Datesheet and where I sit</T>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.mute} />
      </Card>

      <View style={s.grid}>
        {links.map(([label, icon, href]) => (
          <Pressable key={href} accessibilityRole="button" style={({ pressed }) => [s.tile, pressed && { opacity: 0.5 }]} onPress={() => router.push(href)}>
            <View style={s.box}><StudentIcon name={icon} size={46} /></View>
            <T s={12} style={{ textAlign: 'center', lineHeight: 17 }}>{label}</T>
          </Pressable>
        ))}
      </View>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card style={{ flex: 1 }} onPress={() => router.push('/attendance')}>
          <T s={28} w="b" c={C.good}>{percent == null ? '-' : `${percent}%`}</T>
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
  box: { width: 68, height: 68, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14, paddingVertical: 6 },
  tile: { alignItems: 'center', gap: 8, width: '24%', minHeight: 80 },
});
