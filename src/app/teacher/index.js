import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Section, Badge, st } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import Ring from '../../ui/Ring';
import Avatar from '../../ui/Avatar';
import { live } from '../../api';
import { staff, today } from '../../staff';
import { dayIso, MONTHS } from '../../ui/dates';
import { NOW } from '../../data';
import { getCurrentAndNext, toMins } from '../../ui/teacherSchedule';
import { useStore } from '../../store';

export default function TeacherHome() {
  const { profile, role, logout, setDemoRole } = useStore();
  const [classes, setClasses] = useState(null);
  const [error, setError] = useState(null);
  const [waiting, setWaiting] = useState(0);
  const [leaveCount, setLeaveCount] = useState(0);
  const date = today();

  const load = useCallback(() => {
    setError(null);
    staff.classes(dayIso(today())).then(setClasses).catch((e) => setError(e.message));
  }, []);
  useFocusEffect(load);

  useFocusEffect(useCallback(() => {
    staff.inbox()
      .then((i) => {
        const leaves = i.leaves.filter((x) => x.status === 'Waiting').length;
        setLeaveCount(leaves);
        setWaiting(
          leaves
          + i.submissions.filter((x) => !x.grade).length
          + i.tickets.filter((x) => x.status === 'Sent').length
          + (i.receipts?.length ?? 0),
        );
      })
      .catch(() => {
        setLeaveCount(0);
        setWaiting(0);
      });
  }, []));

  const mine = (classes ?? []).filter((c) => c.incharge !== false);
  const others = (classes ?? []).filter((c) => c.incharge === false);
  const primaryBatch = mine[0]?.cls;
  const total = (key) => mine.reduce((n, c) => n + c[key], 0);
  const marked = total('marked');
  const studentsTotal = total('students');
  const { list: dayPeriods, current, next, upcoming } = getCurrentAndNext();
  const hero = current ?? next;

  const displayName = live ? (profile?.name?.split(' ')[0] || 'Teacher') : 'Teacher';

  // 4-column modern icon grid matching Student Panel Home
  const gridLinks = [
    ['Attendance', 'checkmark-done-outline', primaryBatch ? `/teacher/attendance?cls=${encodeURIComponent(primaryBatch)}` : '/teacher/students', 0, C.primary],
    ['Timetable', 'time-outline', '/teacher/timetable', 0, '#0E7C99'],
    ['Calendar', 'calendar-outline', '/teacher/calendar', 0, '#7A45C4'],
    ['Students', 'people-outline', '/teacher/students', 0, C.good],
    ['Leaves', 'document-text-outline', '/teacher/requests?tab=leaves', leaveCount, C.warn],
    ['Work &\ngrades', 'book-outline', '/teacher/work', 0, '#C23A78'],
    ['Announce', 'megaphone-outline', '/teacher/notice', 0, C.primary],
    ['Salary', 'wallet-outline', '/teacher/salary', 0, C.good],
  ];

  const subjects = (c) => (c.subjects ?? []).map((id) => SUBJECTS[id]?.name).filter(Boolean).join(', ');

  return (
    <Screen>
      {/* Header matching Student Panel */}
      <View style={st.row}>
        <View style={{ flex: 1 }}>
          <T s={13} c={C.mute}>{`${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`}</T>
          <T s={24} w="b">{`Hi, ${displayName}`}</T>
        </View>
        <Pressable
          accessibilityLabel={`Requests, ${waiting} waiting`}
          onPress={() => router.push('/teacher/requests')}
          style={[s.circle, { backgroundColor: C.card }]}
        >
          <Ionicons name="notifications-outline" size={22} color={C.ink} />
          {waiting > 0 && (
            <View style={s.dotCount}>
              <T s={10} w="b" c="#fff">{waiting > 9 ? '9+' : waiting}</T>
            </View>
          )}
        </Pressable>
        <Pressable
          accessibilityLabel="Open profile"
          onPress={() => router.push('/teacher/profile')}
          style={s.circle}
        >
          <Avatar profile={{ ...profile, name: displayName }} size={44} />
        </Pressable>
      </View>

      {/* Hero Now / Upcoming class card with day rail */}
      {hero && (
        <Card style={{ backgroundColor: C.ink }} onPress={() => router.push('/teacher/timetable')}>
          <View style={st.row}>
            <Badge subject={hero.subject} size={50} />
            <View style={{ flex: 1 }}>
              <T s={20} w="b" c="#fff">
                {hero.subject === 'brk' ? 'Break' : `${SUBJECTS[hero.subject].name} · ${hero.cls}`}
              </T>
              <T s={13} c="#C5CAE8">{`${hero.room} · ${hero.start} – ${hero.end}`}</T>
            </View>
            <View style={s.pill}>
              <T s={11} w="b" c={C.ink}>
                {current ? `${toMins(current.end) - NOW.minutes}m left` : 'Up next'}
              </T>
            </View>
          </View>
          <View style={s.rail}>
            {dayPeriods.map((p) => (
              <View
                key={p.start}
                style={{
                  flex: Math.max(10, toMins(p.end) - toMins(p.start)),
                  height: p === current ? 10 : 6,
                  borderRadius: 5,
                  backgroundColor: p === current ? C.bus : toMins(p.end) <= NOW.minutes ? '#8C95D6' : '#343E73',
                }}
              />
            ))}
          </View>
          {current && next && (
            <T s={12} c="#C5CAE8">{`Next: ${SUBJECTS[next.subject].name} · ${next.cls} at ${next.start}`}</T>
          )}
        </Card>
      )}

      {/* Compact 2-column quick metrics like Student Panel */}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card
          style={{ flex: 1, paddingVertical: 14 }}
          onPress={() => primaryBatch && router.push({ pathname: '/teacher/attendance', params: { cls: primaryBatch } })}
        >
          <T s={26} w="b" c={C.good}>
            {studentsTotal ? `${marked}/${studentsTotal}` : '-'}
          </T>
          <T s={12} c={C.mute}>Marked today</T>
        </Card>
        <Card
          style={{ flex: 1, paddingVertical: 14 }}
          onPress={() => router.push('/teacher/requests')}
        >
          <T s={26} w="b" c={waiting ? C.warn : C.primary}>{waiting}</T>
          <T s={12} c={C.mute}>Pending tasks</T>
        </Card>
      </View>

      {/* Clean 4-column modern icon grid */}
      <View style={s.grid}>
        {gridLinks.map(([label, icon, href, badge, color]) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            onPress={() => router.push(href)}
            style={({ pressed }) => [s.tile, pressed && { opacity: 0.55 }]}
          >
            <View style={s.iconWrap}>
              <Ionicons name={icon} size={24} color={color} />
              {badge > 0 && (
                <View style={s.tileBadge}>
                  <T s={10} w="b" c="#fff">{badge > 9 ? '9+' : badge}</T>
                </View>
              )}
            </View>
            <T s={12} style={{ textAlign: 'center', lineHeight: 16 }}>{label}</T>
          </Pressable>
        ))}
      </View>

      {role === 'admin' && (
        <Card style={st.row} onPress={() => router.push('/teacher/cameras')}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="videocam" size={22} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="b" s={15}>Cameras &amp; Classes</T>
            <T s={12} c={C.mute}>Manage classroom CCTV</T>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.mute} />
        </Card>
      )}

      {/* Upcoming classes preview */}
      {upcoming.length > 0 && (
        <>
          <Section title="Upcoming" action="Timetable" onAction={() => router.push('/teacher/timetable')} />
          {upcoming.slice(0, 2).map((p) => (
            <Card
              key={p.start}
              style={st.row}
              onPress={() => router.push({ pathname: '/teacher/attendance', params: { cls: p.cls } })}
            >
              <Badge subject={p.subject} size={42} />
              <View style={{ flex: 1 }}>
                <T w="m" s={15}>{`${SUBJECTS[p.subject].name} · ${p.cls}`}</T>
                <T s={12} c={C.mute}>{`${p.start} · ${p.room}`}</T>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.mute} />
            </Card>
          ))}
        </>
      )}

      {/* In-charge batch */}
      <Section title="My batch" />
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
            <Ring value={c.students ? c.marked / c.students : 0} size={48} width={5} color={done ? C.good : C.primary} label={`${c.marked} of ${c.students} marked`}>
              <Ionicons name={done ? 'checkmark' : 'people'} size={18} color={done ? C.good : C.primary} />
            </Ring>
            <View style={{ flex: 1 }}>
              <T w="b" s={16}>{c.cls}</T>
              <T s={12} c={C.mute}>
                {[subjects(c), `${c.present}/${c.students} present`].filter(Boolean).join(' · ')}
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.mute} />
          </Card>
        );
      })}
      {others.length > 0 && others.map((c) => (
        <Card key={c.cls} style={st.row} onPress={() => router.push('/teacher/timetable')}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="book-outline" size={20} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="b" s={16}>{c.cls}</T>
            <T s={12} c={C.mute}>{[subjects(c), `${c.students} students`].filter(Boolean).join(' · ')}</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.mute} />
        </Card>
      ))}
      {classes && !mine.length && !others.length && (
        <Card><T c={C.mute}>No classes assigned yet.</T></Card>
      )}

      {live
        ? <Button icon="log-out-outline" title="Sign out" onPress={logout} />
        : <Button icon="swap-horizontal" title="Switch to student (demo)" onPress={() => setDemoRole('student')} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotCount: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: C.bad,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    backgroundColor: C.bus,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  rail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 14,
    marginBottom: 8,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
    paddingVertical: 4,
  },
  tile: {
    alignItems: 'center',
    gap: 7,
    width: '24%',
    minHeight: 80,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: C.bad,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
