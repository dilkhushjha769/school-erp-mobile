import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Section, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import Ring from '../../ui/Ring';
import { live } from '../../api';
import { staff, today } from '../../staff';
import { dayIso, MONTHS } from '../../ui/dates';
import { useStore } from '../../store';

export default function TeacherHome() {
  const { profile, logout, setDemoRole } = useStore();
  const [classes, setClasses] = useState(null);
  const [error, setError] = useState(null);
  const date = today();

  const load = useCallback(() => {
    setError(null);
    staff.classes(dayIso(today())).then(setClasses).catch((e) => setError(e.message));
  }, []);
  useFocusEffect(load);

  const total = (key) => (classes ?? []).reduce((n, c) => n + c[key], 0);
  const pending = (classes ?? []).filter((c) => c.students > 0 && c.marked < c.students).length;

  return (
    <Screen>
      <View>
        <T s={13} c={C.mute}>{`${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`}</T>
        <T s={24} w="b">{live ? `Hi, ${profile.name}` : 'Hi, Teacher'}</T>
      </View>

      {classes && (
        <Card style={[st.row, { backgroundColor: C.ink }]}>
          <View style={{ flex: 1 }}>
            <T s={22} w="b" c="#fff">{pending ? `${pending} to mark` : 'All marked'}</T>
            <T s={13} c="#C5CAE8">{`${total('present')} present of ${total('marked')} marked today`}</T>
          </View>
          <Ionicons name={pending ? 'time-outline' : 'checkmark-circle'} size={40} color={C.bus} />
        </Card>
      )}

      <Section title="My batches" />
      {error && (
        <Card style={{ gap: 12 }}>
          <T c={C.bad}>{error}</T>
          <Button title="Try again" onPress={load} />
        </Card>
      )}
      {!classes && !error && <ActivityIndicator color={C.primary} />}
      {classes?.map((c) => {
        const done = c.students > 0 && c.marked >= c.students;
        return (
          <Card key={c.cls} style={st.row} onPress={() => router.push({ pathname: '/teacher/attendance', params: { cls: c.cls } })}>
            <Ring value={c.students ? c.marked / c.students : 0} size={52} width={5} color={done ? C.good : C.primary} label={`${c.marked} of ${c.students} marked`}>
              <Ionicons name={done ? 'checkmark' : 'people'} size={20} color={done ? C.good : C.primary} />
            </Ring>
            <View style={{ flex: 1 }}>
              <T w="b" s={17}>{c.cls}</T>
              <T s={12} c={C.mute}>{[done ? `${c.present} of ${c.students} present` : c.marked ? `${c.students - c.marked} to check` : `${c.students} students, not marked`, c.auto && `auto ${c.auto}`].filter(Boolean).join(' · ')}</T>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.mute} />
          </Card>
        );
      })}
      {classes && !classes.length && <Card><T c={C.mute}>No class is assigned to you. Ask the school office.</T></Card>}

      {live
        ? <Button icon="log-out-outline" title="Sign out" onPress={logout} />
        : <Button icon="swap-horizontal" title="Back to student (demo)" onPress={() => setDemoRole('student')} />}
    </Screen>
  );
}
