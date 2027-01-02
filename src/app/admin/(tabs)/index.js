// The office home: the school in numbers, then every control as a picture.
import { useCallback } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Section, st } from '../../../ui/kit';
import { C } from '../../../ui/theme';
import { Loading, useLoad } from '../../../ui/teacher';
import { Appear } from '../../../ui/motion';
import { Campus, Count, Bar } from '../../../ui/adminArt';
import Avatar from '../../../ui/Avatar';
import AdminIcon from '../../../ui/adminIcons';
import Ring from '../../../ui/Ring';
import { office } from '../../../adminData';
import { GRADES, gradeOf } from '../../../academics';
import { useStore } from '../../../store';
import { Mini } from '../../../ui/examScenes';

const COLORS = ['#3546D0', '#13875F', '#C23A78', '#B86E00', '#0E7C99', '#7A45C4'];

export default function AdminHome() {
  const { profile } = useStore();
  const job = useCallback(() => office.overview(), []);
  const { data, error, load } = useLoad(job);
  const width = Math.min(useWindowDimensions().width, 640) - 40;
  // Strength of each class, all its sections together. Empty classes are left out.
  const strength = GRADES.map((g) => [g, (data?.classes ?? []).filter((c) => gradeOf(c.cls) === g).reduce((n, c) => n + c.students, 0)]).filter(([, n]) => n);
  const most = Math.max(1, ...strength.map(([, n]) => n));
  const name = profile?.name || 'Admin';

  const stats = data ? [
    ['Students', data.students, 'students', '/admin/students'],
    ['Teachers', data.teachers, 'teachers', '/admin/teachers'],
    ['Sections', data.classes.length, 'classes', '/admin/classes'],
  ] : [];
  const controls = data ? [
    ['School', 'school', '/admin/school'],
    ['Import', 'import', '/admin/import'],
    ['Finance', 'finance', '/teacher/finance'],
    ['Cameras', 'cameras', '/teacher/cameras'],
    ['Bus', 'bus', '/admin/bus'],
    ['Complaints', 'complaints', '/admin/issues', data.complaints],
    ['Notify', 'notify', '/admin/notify'],
    ['Leaves', 'leaves', '/teacher/requests?tab=leaves', data.leaves],
    ['Inventory', 'inventory', '/teacher/inventory'],
    ['Calendar', 'calendar', '/teacher/calendar'],
    ['Library', 'library', '/teacher/library'],
  ] : [];
  const here = data?.marked ? data.present / data.marked : 0;
  const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen>
      <View style={st.row}>
        <View style={{ flex: 1 }}>
          <T s={12} c={C.mute}>{date}</T>
          <T s={22} w="b" numberOfLines={1}>{name}</T>
        </View>
        <Pressable accessibilityLabel="Open account" onPress={() => router.push('/admin/account')}>
          <Avatar profile={{ ...profile, name }} size={44} />
        </Pressable>
      </View>

      <View style={s.hero}><Campus width={width} /></View>
      <Loading data={data} error={error} onRetry={load} />

      {/* The three counts sit over the foot of the school picture. */}
      {data && (
        <Appear style={s.counts}>
          {stats.map(([label, value, icon, href], i) => (
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${value} ${label}`} onPress={() => router.push(href)}
              style={({ pressed }) => [s.count, i > 0 && s.split, pressed && { opacity: 0.5 }]}>
              <AdminIcon name={icon} size={34} />
              <Count value={value} s={24} w="b" />
              <T s={11} c={C.mute}>{label}</T>
            </Pressable>
          ))}
        </Appear>
      )}

      {data && (
        <Card style={[st.row, { gap: 16 }]} onPress={() => router.push('/teacher/rollcall')}>
          <Ring value={here} size={72} width={8} color={C.good} label={data.marked ? `${data.present} of ${data.marked} present` : 'Attendance not marked'}>
            <T s={15} w="b">{data.marked ? `${Math.round(here * 100)}%` : '-'}</T>
          </Ring>
          <View style={{ flex: 1 }}>
            <T s={15} w="b">Today’s attendance</T>
            <T s={12} c={C.mute}>{data.marked ? `${data.present} present · ${data.marked - data.present} absent` : 'Not marked yet'}</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.mute} />
        </Card>
      )}

      <View style={s.grid}>
        {controls.map(([label, icon, href, badge], i) => (
          <Appear key={label} delay={i * 40} style={s.cell}>
            <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} waiting` : label} onPress={() => router.push(href)}
              style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.92 }] }]}>
              <View style={s.icon}><AdminIcon name={icon} /></View>
              <T s={11} w="m" numberOfLines={1}>{label}</T>
              {badge > 0 && <View style={s.badge}><T s={10} w="b" c="#fff">{badge > 9 ? '9+' : badge}</T></View>}
            </Pressable>
          </Appear>
        ))}
      </View>

      {data && [
        ['cover', 'Teacher on leave?', 'Find a substitute teacher for the free class'],
        ['sheet', 'Exams coming?', 'Add exam dates and make the seating plan'],
      ].map(([tab, title, note]) => (
        <Card key={tab} style={[st.row, { gap: 12, padding: 12 }]} onPress={() => router.push({ pathname: '/admin/academics', params: { tab } })}>
          <Mini name={tab} />
          <View style={{ flex: 1 }}>
            <T s={15} w="b">{title}</T>
            <T s={12} c={C.mute}>{note}</T>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.primary} />
        </Card>
      ))}
      {strength.length > 0 && (
        <>
          <Section title="Class strength" action="Manage" onAction={() => router.push('/admin/classes')} />
          <Card style={{ gap: 12 }}>
            {strength.map(([g, n], i) => (
              <Pressable key={g} accessibilityRole="button" accessibilityLabel={`Class ${g}, ${n} students`} style={{ gap: 6 }}
                onPress={() => router.push({ pathname: '/admin/grade', params: { n: String(g) } })}>
                <View style={st.row}>
                  <T s={13} w="m" style={{ flex: 1 }}>{`Class ${g}`}</T>
                  <T s={13} w="b">{n}</T>
                </View>
                <Bar part={n / most} color={COLORS[i % COLORS.length]} />
              </Pressable>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: C.ink, borderRadius: 24, overflow: 'hidden', paddingBottom: 36 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  counts: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 22, paddingVertical: 14, marginTop: -34, marginHorizontal: 12, boxShadow: '0 8px 20px rgba(21,29,69,0.10)' },
  count: { flex: 1, alignItems: 'center', gap: 2 },
  split: { borderLeftWidth: 1, borderLeftColor: C.line },
  cell: { width: '25%' },
  tile: { alignItems: 'center', gap: 6 },
  icon: { width: 66, height: 66, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: 6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: C.bad, borderWidth: 2, borderColor: C.bg, alignItems: 'center', justifyContent: 'center' },
});
