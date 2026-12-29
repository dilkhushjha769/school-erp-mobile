import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Section, st } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import Ring from '../../ui/Ring';
import { live } from '../../api';
import { staff, today } from '../../staff';
import { dayIso, MONTHS } from '../../ui/dates';
import { useStore } from '../../store';

export default function TeacherHome() {
  const { profile, role, logout, setDemoRole } = useStore();
  const [classes, setClasses] = useState(null);
  const [error, setError] = useState(null);
  const date = today();

  const load = useCallback(() => {
    setError(null);
    staff.classes(dayIso(today())).then(setClasses).catch((e) => setError(e.message));
  }, []);
  useFocusEffect(load);

  // Requests waiting for an answer. A failure only hides the count.
  const [waiting, setWaiting] = useState(0);
  useFocusEffect(useCallback(() => {
    staff.inbox().then((i) => setWaiting(i.leaves.filter((x) => x.status === 'Waiting').length + i.submissions.filter((x) => !x.grade).length
      + i.tickets.filter((x) => x.status === 'Sent').length + (i.receipts?.length ?? 0))).catch(() => setWaiting(0));
  }, []));
  const actions = [
    ['Requests', 'file-tray-full-outline', '/teacher/requests', waiting],
    ['Class work', 'book-outline', '/teacher/work'],
    ['Send notice', 'megaphone-outline', '/teacher/notice'],
  ];

  // Only the in-charge class has attendance. (A server without the flag only sends in-charge classes.)
  const mine = (classes ?? []).filter((c) => c.incharge !== false);
  const others = (classes ?? []).filter((c) => c.incharge === false);
  const subjects = (c) => (c.subjects ?? []).map((id) => SUBJECTS[id].name).join(', ');
  const total = (key) => mine.reduce((n, c) => n + c[key], 0);
  const pending = mine.filter((c) => c.students > 0 && c.marked < c.students).length;

  return (
    <Screen>
      <View>
        <T s={13} c={C.mute}>{`${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`}</T>
        <T s={24} w="b">{live ? `Hi, ${profile.name}` : 'Hi, Teacher'}</T>
      </View>

      {mine.length > 0 && (
        <Card style={[st.row, { backgroundColor: C.ink }]}>
          <View style={{ flex: 1 }}>
            <T s={22} w="b" c="#fff">{pending ? `${pending} to mark` : 'All marked'}</T>
            <T s={13} c="#C5CAE8">{`${total('present')} present of ${total('marked')} marked today`}</T>
          </View>
          <Ionicons name={pending ? 'time-outline' : 'checkmark-circle'} size={40} color={C.bus} />
        </Card>
      )}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {actions.map(([label, icon, path, count]) => (
          <Pressable key={label} accessibilityRole="button" accessibilityLabel={count ? `${label}, ${count} waiting` : label}
            onPress={() => router.push(path)} style={({ pressed }) => [st.tile, { minHeight: 88 }, pressed && { opacity: 0.7 }]}>
            <Ionicons name={icon} size={26} color={C.primary} />
            <T s={12} w="m">{label}</T>
            {!!count && (
              <View style={{ position: 'absolute', top: 8, right: 8, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center' }}>
                <T s={11} w="b" c="#fff">{count > 99 ? '99+' : count}</T>
              </View>
            )}
          </Pressable>
        ))}
      </View>

      {role === 'admin' && (
        <Card style={st.row} onPress={() => router.push('/teacher/cameras')}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="videocam" size={22} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="b" s={16}>Cameras &amp; Classes</T>
            <T s={12} c={C.mute}>Add, remove &amp; assign class cameras</T>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.mute} />
        </Card>
      )}

      <Section title="My class (in charge)" />
      {error && (
        <Card style={{ gap: 12 }}>
          <T c={C.bad}>{error}</T>
          <Button title="Try again" onPress={load} />
        </Card>
      )}
      {!classes && !error && <ActivityIndicator color={C.primary} />}
      {mine.map((c) => {
        const done = c.students > 0 && c.marked >= c.students;
        return (
          <Card key={c.cls} style={st.row} onPress={() => router.push({ pathname: '/teacher/attendance', params: { cls: c.cls } })}>
            <Ring value={c.students ? c.marked / c.students : 0} size={52} width={5} color={done ? C.good : C.primary} label={`${c.marked} of ${c.students} marked`}>
              <Ionicons name={done ? 'checkmark' : 'people'} size={20} color={done ? C.good : C.primary} />
            </Ring>
            <View style={{ flex: 1 }}>
              <T w="b" s={17}>{c.cls}</T>
              {!!subjects(c) && <T s={12} c={C.primary}>{subjects(c)}</T>}
              <T s={12} c={C.mute}>{[done ? `${c.present} of ${c.students} present` : c.marked ? `${c.students - c.marked} to check` : `${c.students} students, not marked`, c.auto && `auto ${c.auto}`].filter(Boolean).join(' · ')}</T>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.mute} />
          </Card>
        );
      })}
      {classes && !mine.length && <Card><T c={C.mute}>You are not in charge of a class, so there is no attendance to take.</T></Card>}

      {others.length > 0 && <Section title="Classes I teach" />}
      {others.map((c) => (
        <Card key={c.cls} style={st.row}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="book-outline" size={22} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="b" s={17}>{c.cls}</T>
            <T s={12} c={C.mute}>{[subjects(c), `${c.students} students`].filter(Boolean).join(' · ')}</T>
          </View>
        </Card>
      ))}

      {live
        ? <Button icon="log-out-outline" title="Sign out" onPress={logout} />
        : <Button icon="swap-horizontal" title="Back to student (demo)" onPress={() => setDemoRole('student')} />}
    </Screen>
  );
}
