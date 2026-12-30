import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Section, Badge, st } from '../../../ui/kit';
import { C, SUBJECTS } from '../../../ui/theme';
import Ring from '../../../ui/Ring';
import Avatar from '../../../ui/Avatar';
import { live } from '../../../api';
import { staff, today } from '../../../staff';
import { dayIso, MONTHS } from '../../../ui/dates';
import { dayPlan, toMins } from '../../../ui/teacherSchedule';
import Icon from '../../../ui/Icon';
import { Wallet } from '../../../ui/financeArt';
import { useStore } from '../../../store';

export default function TeacherHome() {
  const { profile, role } = useStore();
  const [classes, setClasses] = useState(null);
  const [error, setError] = useState(null);
  const [waiting, setWaiting] = useState(0);
  const [leaveCount, setLeaveCount] = useState(0);
  const [ungraded, setUngraded] = useState(0);
  const [rows, setRows] = useState([]);
  const date = today();

  const load = useCallback(() => {
    setError(null);
    staff.classes(dayIso(today())).then(setClasses).catch((e) => setError(e.message));
  }, []);
  useFocusEffect(load);
  useFocusEffect(useCallback(() => { staff.timetable().then(setRows).catch(() => {}); }, []));

  useFocusEffect(useCallback(() => {
    staff.inbox()
      .then((i) => {
        const leaves = i.leaves.filter((x) => x.status === 'Waiting').length;
        setLeaveCount(leaves);
        setUngraded(i.submissions.filter((x) => !x.grade).length);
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
  const { list: dayPeriods, current, upcoming, minutes } = dayPlan(rows);
  const hero = current ?? upcoming[0];
  const after = current ? upcoming[0] : upcoming[1];
  const title = (p) => (p.subject === 'brk' ? 'Break' : `${SUBJECTS[p.subject].name} · ${p.cls}`);

  const displayName = live ? (profile?.name?.split(' ')[0] || 'Teacher') : 'Teacher';

  // Same icon grid as the student home.
  const gridLinks = [
    ['Attendance', 'attendance', primaryBatch ? { pathname: '/teacher/attendance', params: { cls: primaryBatch } } : '/teacher/students', 0],
    ['Leaves', 'leave', '/teacher/requests?tab=leaves', leaveCount],
    ['Grade\nwork', 'marks', '/teacher/requests?tab=submissions', ungraded],
    ['Homework', 'work', '/teacher/work', 0],
    ['Announce', 'announce', '/teacher/notice', 0],
    ['Students', 'students', '/teacher/students', 0],
    ['Calendar', 'calendar', '/teacher/calendar', 0],
    ['Salary', 'salary', '/teacher/salary', 0],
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
                {title(hero)}
              </T>
              <T s={13} c="#C5CAE8">{`${hero.room} · ${hero.start} – ${hero.end}`}</T>
            </View>
            <View style={s.pill}>
              <T s={11} w="b" c={C.ink}>
                {current ? `${toMins(current.end) - minutes}m left` : 'Up next'}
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
                  backgroundColor: p === current ? C.bus : toMins(p.end) <= minutes ? '#8C95D6' : '#343E73',
                }}
              />
            ))}
          </View>
          {after && <T s={12} c="#C5CAE8">{`Next: ${title(after)} at ${after.start}`}</T>}
        </Card>
      )}

      <View style={s.grid}>
        {gridLinks.map(([label, icon, href, badge]) => (
          <Pressable key={label} accessibilityRole="button" onPress={() => router.push(href)}
            style={({ pressed }) => [s.tile, pressed && { opacity: 0.55 }]}>
            <View>
              <Icon name={icon} size={34} />
              {badge > 0 && (
                <View style={s.tileBadge}>
                  <T s={10} w="b" c="#fff">{badge > 9 ? '9+' : badge}</T>
                </View>
              )}
            </View>
            <T s={12} style={{ textAlign: 'center', lineHeight: 17 }}>{label}</T>
          </Pressable>
        ))}
      </View>

      {role === 'admin' && (
        <Card style={[st.row, { backgroundColor: C.ink }]} onPress={() => router.push('/teacher/finance')}>
          <Wallet width={76} />
          <T w="b" s={17} c="#fff" style={{ flex: 1 }}>Finance</T>
          <Ionicons name="arrow-forward-circle" size={30} color={C.bus} />
        </Card>
      )}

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
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14, paddingVertical: 6 },
  tile: { alignItems: 'center', gap: 8, width: '24%', minHeight: 80 },
  tileBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: C.bad,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
