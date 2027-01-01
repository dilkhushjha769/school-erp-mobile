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
import { office } from '../../../adminData';
import { useStore } from '../../../store';

const COLORS = ['#3546D0', '#13875F', '#C23A78', '#B86E00', '#0E7C99', '#7A45C4'];

export default function AdminHome() {
  const { profile } = useStore();
  const job = useCallback(() => office.overview(), []);
  const { data, error, load } = useLoad(job);
  const width = Math.min(useWindowDimensions().width, 640) - 40;
  const most = Math.max(1, ...(data?.classes.map((c) => c.students) ?? []));
  const name = profile?.name || 'Admin';

  const stats = data ? [
    ['Students', data.students, 'school', '#3546D0', '/admin/students'],
    ['Teachers', data.teachers, 'people', '#7A45C4', '/admin/teachers'],
    ['Classes', data.classes.length, 'grid', '#0E7C99', '/admin/classes'],
    ['Present', data.marked ? data.present : null, 'checkmark-done', '#13875F', '/teacher/rollcall'],
  ] : [];
  const controls = data ? [
    ['Finance', 'wallet', '#13875F', '/teacher/finance'],
    ['Cameras', 'videocam', '#3546D0', '/teacher/cameras'],
    ['Bus', 'bus', '#B86E00', '/admin/bus'],
    ['Complaints', 'chatbubble-ellipses', '#D63F35', '/admin/issues', data.complaints],
    ['Notify', 'megaphone', '#C23A78', '/admin/notify'],
    ['Leaves', 'calendar', '#0E7C99', '/teacher/requests?tab=leaves', data.leaves],
    ['Inventory', 'cube', '#7A45C4', '/teacher/inventory'],
    ['Calendar', 'today', '#151D45', '/teacher/calendar'],
  ] : [];

  return (
    <Screen>
      <View style={st.row}>
        <View style={{ flex: 1 }}>
          <T s={12} c={C.mute}>School office</T>
          <T s={22} w="b" numberOfLines={1}>{name}</T>
        </View>
        <Pressable accessibilityLabel="Open account" onPress={() => router.push('/admin/account')}>
          <Avatar profile={{ ...profile, name }} size={44} />
        </Pressable>
      </View>

      <View style={s.hero}><Campus width={width} /></View>
      <Loading data={data} error={error} onRetry={load} />

      <View style={s.grid}>
        {stats.map(([label, value, icon, color, href], i) => (
          <Appear key={label} delay={i * 60} style={s.half}>
            <Card style={[st.row, { padding: 14 }]} onPress={() => router.push(href)}>
              <View style={[s.dot, { backgroundColor: `${color}1A` }]}><Ionicons name={icon} size={22} color={color} /></View>
              <View>
                <Count value={value} s={24} w="b" />
                <T s={11} c={C.mute}>{label}</T>
              </View>
            </Card>
          </Appear>
        ))}
      </View>

      <View style={s.grid}>
        {controls.map(([label, icon, color, href, badge], i) => (
          <Appear key={label} delay={i * 40} style={s.cell}>
            <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} waiting` : label} onPress={() => router.push(href)}
              style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.92 }] }]}>
              <View style={[s.icon, { backgroundColor: color }]}><Ionicons name={icon} size={26} color="#fff" /></View>
              <T s={11} w="m" numberOfLines={1}>{label}</T>
              {badge > 0 && <View style={s.badge}><T s={10} w="b" c="#fff">{badge > 9 ? '9+' : badge}</T></View>}
            </Pressable>
          </Appear>
        ))}
      </View>

      {data?.classes.length > 0 && (
        <>
          <Section title="Class strength" action="Manage" onAction={() => router.push('/admin/classes')} />
          <Card style={{ gap: 12 }}>
            {data.classes.map((c, i) => (
              <Pressable key={c.cls} accessibilityRole="button" accessibilityLabel={`${c.cls}, ${c.students} students`} style={{ gap: 6 }}
                onPress={() => router.push({ pathname: '/admin/students', params: { cls: c.cls } })}>
                <View style={st.row}>
                  <T s={13} w="m" style={{ flex: 1 }}>{c.cls}</T>
                  <T s={13} w="b">{c.students}</T>
                </View>
                <Bar part={c.students / most} color={COLORS[i % COLORS.length]} />
              </Pressable>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  hero: { backgroundColor: C.ink, borderRadius: 24, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  half: { width: '48.5%' },
  dot: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cell: { width: '24%' },
  tile: { alignItems: 'center', gap: 6 },
  icon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -4, right: 6, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: C.bad, borderWidth: 2, borderColor: C.bg, alignItems: 'center', justifyContent: 'center' },
});
