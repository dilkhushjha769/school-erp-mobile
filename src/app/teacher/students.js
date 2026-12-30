import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Chips, Button, Section, st } from '../../ui/kit';
import { C, F } from '../../ui/theme';
import Avatar from '../../ui/Avatar';
import { Loading, Empty, ClassPicker, useClassChoice, useLoad } from '../../ui/teacher';
import { staff, today } from '../../staff';
import { dayIso } from '../../ui/dates';

const FILTERS = ['All', 'Present', 'Absent', 'Leave'];

const STATUS_STYLE = {
  P: { label: 'Present', fg: C.good, bg: '#DFF4EC' },
  L: { label: 'Late', fg: C.warn, bg: '#FFF0D6' },
  A: { label: 'Absent', fg: C.bad, bg: '#FDECEC' },
};

export default function BatchStudents() {
  const choice = useClassChoice();
  const { cls } = choice;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [selected, setSelected] = useState(null);

  const job = useCallback(async () => (cls ? staff.roster(cls, dayIso(today())) : null), [cls]);
  const { data, error, load } = useLoad(job);
  const students = useMemo(() => data?.students ?? [], [data]);

  const counts = useMemo(() => ({
    total: students.length,
    present: students.filter((s) => s.status === 'P' || s.status === 'L').length,
    absent: students.filter((s) => s.status === 'A').length,
    leave: students.filter((s) => s.on_leave).length,
  }), [students]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !String(s.roll).toLowerCase().includes(q)) return false;
      if (filter === 'Present') return s.status === 'P' || s.status === 'L';
      if (filter === 'Absent') return s.status === 'A';
      if (filter === 'Leave') return s.on_leave;
      return true;
    });
  }, [students, query, filter]);

  if (cls === '') {
    return (
      <Screen title="Students" back>
        <Empty text="No class assigned yet. Ask the school office." />
      </Screen>
    );
  }

  return (
    <Screen title={cls ? `${cls} students` : 'Students'} back>
      <ClassPicker {...choice} />

      <View style={s.statsRow}>
        <Card style={s.stat}>
          <T s={22} w="b" c={C.ink}>{counts.total}</T>
          <T s={11} c={C.mute}>Total</T>
        </Card>
        <Card style={s.stat}>
          <T s={22} w="b" c={C.good}>{counts.present}</T>
          <T s={11} c={C.mute}>Present</T>
        </Card>
        <Card style={s.stat}>
          <T s={22} w="b" c={C.bad}>{counts.absent}</T>
          <T s={11} c={C.mute}>Absent</T>
        </Card>
        <Card style={s.stat}>
          <T s={22} w="b" c={C.warn}>{counts.leave}</T>
          <T s={11} c={C.mute}>Leave</T>
        </Card>
      </View>

      <View style={s.searchBox}>
        <Ionicons name="search-outline" size={18} color={C.mute} />
        <TextInput
          style={s.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search name or roll"
          placeholderTextColor={C.mute}
          accessibilityLabel="Search students"
        />
        {!!query && (
          <Pressable hitSlop={10} onPress={() => setQuery('')}>
            <Ionicons name="close-circle" size={18} color={C.mute} />
          </Pressable>
        )}
      </View>

      <Chips items={FILTERS} value={filter} onChange={setFilter} />

      <Section
        title={`Batch list (${filtered.length})`}
        action="Mark today"
        onAction={() => router.push({ pathname: '/teacher/attendance', params: { cls } })}
      />

      <Loading data={data} error={error} onRetry={load} />

      {filtered.map((student) => {
        const stInfo = STATUS_STYLE[student.status];
        const open = selected === student.id;
        return (
          <Card key={student.id} style={{ gap: 10 }} onPress={() => setSelected(open ? null : student.id)}>
            <View style={st.row}>
              <Avatar profile={student} size={42} />
              <View style={{ flex: 1 }}>
                <T w="m" s={15} numberOfLines={1}>{student.name}</T>
                <T s={12} c={C.mute}>{`Roll ${student.roll}`}</T>
              </View>
              {student.on_leave ? (
                <View style={[s.pill, { backgroundColor: '#FFF0D6' }]}>
                  <T s={11} w="b" c={C.warn}>Leave</T>
                </View>
              ) : stInfo ? (
                <View style={[s.pill, { backgroundColor: stInfo.bg }]}>
                  <T s={11} w="b" c={stInfo.fg}>{stInfo.label}</T>
                </View>
              ) : (
                <View style={[s.pill, { backgroundColor: C.bg }]}>
                  <T s={11} w="m" c={C.mute}>—</T>
                </View>
              )}
            </View>
            {open && (
              <View style={s.quickRow}>
                <Button
                  icon="checkmark-circle-outline"
                  title="Update attendance"
                  onPress={() => router.push({ pathname: '/teacher/attendance', params: { cls } })}
                  style={{ flex: 1 }}
                />
                <Pressable
                  style={s.iconBtn}
                  accessibilityLabel="View student leaves"
                  onPress={() => router.push({ pathname: '/teacher/requests', params: { tab: 'leaves' } })}
                >
                  <Ionicons name="calendar-outline" size={20} color={C.primary} />
                </Pressable>
              </View>
            )}
          </Card>
        );
      })}

      {data && !filtered.length && <Empty text="No matching students." />}
    </Screen>
  );
}

const s = StyleSheet.create({
  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, gap: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  searchInput: {
    flex: 1,
    fontFamily: F.r,
    fontSize: 14,
    color: C.ink,
  },
  pill: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderColor: C.line,
  },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: C.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
