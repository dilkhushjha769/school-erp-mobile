import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../../ui/kit';
import { C, SUBJECTS } from '../../../ui/theme';
import Ring from '../../../ui/Ring';
import Avatar from '../../../ui/Avatar';
import { Appear } from '../../../ui/motion';
import { Board, Picture } from '../../../ui/teacherArt';
import { Wallet } from '../../../ui/financeArt';
import { Soft, useLoad, niceDay } from '../../../ui/teacher';
import { ask } from '../../../ui/pick';
import { live } from '../../../api';
import { busData } from '../../../busData';
import { staff, today } from '../../../staff';
import { dayIso } from '../../../ui/dates';
import { money, net, monthName } from '../../../ui/salary';
import { dayPlan, toMins } from '../../../ui/teacherSchedule';
import { useStore } from '../../../store';

const name = (p) => (p.subject === 'brk' ? 'Break' : SUBJECTS[p.subject].name);

export default function TeacherHome() {
  const { profile, role } = useStore();
  const iso = dayIso(today());
  const loadClasses = useCallback(() => staff.classes(dayIso(today())), []);
  const { data: classes, error, load } = useLoad(loadClasses);
  const { data: inbox, busy, run } = useLoad(staff.inbox);
  const { data: rows } = useLoad(staff.timetable);
  const { data: skips } = useLoad(busData.all);
  const { data: slips } = useLoad(staff.salary);
  const { data: upi } = useLoad(staff.upi);
  const slip = slips?.[0];
  // Redraw each half minute, so the running class and its time left stay right.
  const [, setTick] = useState(0);
  useFocusEffect(useCallback(() => {
    const id = setInterval(() => setTick((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []));

  const mine = (classes ?? []).filter((c) => c.incharge !== false);
  const others = (classes ?? []).filter((c) => c.incharge === false);
  const { list: periods, current, upcoming, minutes } = dayPlan(rows ?? []);
  const hero = current ?? upcoming[0];
  const lessons = periods.filter((p) => p.subject !== 'brk');
  const passed = current ? (minutes - toMins(current.start)) / (toMins(current.end) - toMins(current.start)) : 0;

  const leaves = inbox?.leaves.filter((x) => x.status === 'Waiting') ?? [];
  const ungraded = inbox?.submissions.filter((x) => !x.grade).length ?? 0;
  const messages = inbox?.tickets.filter((x) => x.status === 'Sent').length ?? 0;
  const riders = new Set((skips ?? []).filter((x) => x.on_date === iso).map((x) => x.student_id)).size;
  const waiting = leaves.length + ungraded + messages + (inbox?.receipts?.length ?? 0);

  const displayName = live ? (profile?.name?.split(' ')[0] || 'Teacher') : 'Teacher';
  const hour = live ? new Date().getHours() : Math.floor(minutes / 60);
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const attendance = (cls) => router.push({ pathname: '/teacher/attendance', params: { cls } });

  const actions = [
    ['Attendance', 'attendance', () => router.push('/teacher/rollcall'), 0],
    ['Homework', 'homework', () => router.push('/teacher/work'), 0],
    ['Grade', 'grade', () => router.push('/teacher/requests?tab=submissions'), ungraded],
    ['Leaves', 'leave', () => router.push('/teacher/requests?tab=leaves'), leaves.length],
    ['Announce', 'announce', () => router.push('/teacher/notice'), 0],
    ['Classes', 'students', () => router.push('/teacher/classes'), 0],
    ['Calendar', 'calendar', () => router.push('/teacher/calendar'), 0],
    ['Salary', 'salary', () => router.push('/teacher/salary'), 0],
  ];
  const inboxLinks = [
    ['Work to grade', ungraded, 'ribbon', C.warn, 'submissions'],
    ['Messages', messages, 'chatbubble-ellipses', C.primary, 'tickets'],
    ['Not on bus', riders, 'bus', '#C23A78', 'bus'],
  ].filter(([, n]) => n > 0);

  const reject = async (l) => {
    if (await ask('Reject leave?', `${l.student} will be told.`, 'Reject')) run(() => staff.decideLeave(l.id, 'Rejected'));
  };

  return (
    <Screen>
      <View style={st.row}>
        <Pressable accessibilityLabel="Open profile" onPress={() => router.push('/teacher/profile')}>
          <Avatar profile={{ ...profile, name: displayName }} size={48} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <T s={12} c={C.mute}>{greet}</T>
          <T s={22} w="b" numberOfLines={1}>{displayName}</T>
        </View>
        <Pressable accessibilityLabel={`Requests, ${waiting} waiting`} onPress={() => router.push('/teacher/requests')} style={s.bell}>
          <Ionicons name="notifications-outline" size={22} color={C.ink} />
          {waiting > 0 && <View style={s.count}><T s={10} w="b" c="#fff">{waiting > 9 ? '9+' : waiting}</T></View>}
        </Pressable>
      </View>

      {/* The class running now, the next one, or the end of the day */}
      <Card style={s.hero} onPress={() => router.push('/teacher/timetable')}>
        <View style={st.row}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={s.pill}><T s={11} w="b">{current ? `Now · ${toMins(current.end) - minutes}m left` : hero ? `Next · ${hero.start}` : lessons.length ? 'All done' : 'Free day'}</T></View>
            <T s={24} w="b" c="#fff">{hero ? name(hero) : lessons.length ? 'Nice work today' : 'No classes'}</T>
            {hero && <T s={13} c="#C5CAE8">{[hero.cls, hero.room].filter(Boolean).join(' · ')}</T>}
          </View>
          <Board done={!hero} />
        </View>
        {current && <View style={s.track}><View style={[s.fill, { width: `${Math.round(passed * 100)}%` }]} /></View>}
      </Card>

      {lessons.length > 0 && (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {lessons.map((p) => {
              const sub = SUBJECTS[p.subject];
              const past = toMins(p.end) <= minutes;
              const on = p === current;
              return (
                <Pressable key={p.start} accessibilityRole="button" accessibilityLabel={`${sub.name}, ${p.cls}, ${p.start}`}
                  onPress={() => (mine.some((c) => c.cls === p.cls) ? attendance(p.cls) : router.push('/teacher/timetable'))}
                  style={[s.period, { backgroundColor: on ? sub.color : sub.tint, opacity: past ? 0.45 : 1 }]}>
                  <Ionicons name={past ? 'checkmark-circle' : sub.icon} size={22} color={on ? '#fff' : sub.color} />
                  <T s={15} w="b" c={on ? '#fff' : C.ink}>{p.start}</T>
                  <T s={11} c={on ? '#fff' : C.mute} numberOfLines={1}>{p.cls}</T>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}

      {error && <Card style={{ gap: 12 }}><T c={C.bad}>{error}</T><Button title="Try again" onPress={load} /></Card>}
      {!classes && !error && <ActivityIndicator color={C.primary} />}

      <Card style={st.row} onPress={() => router.push('/teacher/duties')}>
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="swap-horizontal" size={22} color={C.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="b" s={15}>Leave and duties</T>
          <T s={12} c={C.mute}>Extra lectures and exam room</T>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.mute} />
      </Card>

      {mine.map((c, n) => {
        const marked = c.students > 0 && c.marked >= c.students;
        return (
          <Appear key={c.cls} delay={n * 60}>
            <Card>
              <View style={[st.row, { gap: 14 }]}>
                <Ring value={marked ? c.present / c.students : 0} size={72} width={8} color={C.good} label={marked ? `${c.present} of ${c.students} present` : 'Attendance not marked'}>
                  <T s={15} w="b">{marked ? `${c.present}/${c.students}` : c.students}</T>
                </Ring>
                <T s={17} w="b" style={{ flex: 1 }}>{c.cls}</T>
                {marked ? <Soft title="Edit" onPress={() => attendance(c.cls)} />
                  : <Button icon="checkmark-done" title="Mark" onPress={() => attendance(c.cls)} style={{ paddingHorizontal: 20 }} />}
              </View>
            </Card>
          </Appear>
        );
      })}

      {role !== 'admin' && slips && (
        <Card style={{ gap: 10 }} onPress={() => router.push('/teacher/salary')}>
          <View style={[st.row, { gap: 14 }]}>
            <Picture name="salary" size={28} color={C.primary} />
            <View style={{ flex: 1 }}>
              <T s={12} c={C.mute}>{slip ? `Salary · ${monthName(slip.month)}` : 'Salary'}</T>
              <T s={22} w="b">{slip ? money(net(slip)) : 'No slip yet'}</T>
            </View>
            {slip && <T s={13} w="b" c={slip.paid_on ? C.good : C.warn}>{slip.paid_on ? 'Paid' : 'Not paid'}</T>}
            <Ionicons name="chevron-forward" size={18} color={C.mute} />
          </View>
          {upi && !upi.upi_id && (
            <View style={{ backgroundColor: C.soft, borderRadius: 12, padding: 10, alignItems: 'center' }}>
              <T s={13} w="m" c={C.primary}>Add your UPI ID to get paid online</T>
            </View>
          )}
        </Card>
      )}

      {leaves.slice(0, 2).map((l) => (
        <Card key={l.id} style={st.row}>
          <Avatar profile={{ name: l.student }} size={42} color={C.soft} textColor={C.primary} />
          <View style={{ flex: 1 }}>
            <T s={14} w="m" numberOfLines={1}>{l.student}</T>
            <T s={11} c={C.mute} numberOfLines={1}>{`${l.reason} · ${niceDay(l.from_date)}${l.to_date === l.from_date ? '' : ` to ${niceDay(l.to_date)}`}`}</T>
          </View>
          <Pressable disabled={busy} accessibilityLabel={`Reject leave of ${l.student}`} onPress={() => reject(l)} style={[s.decide, { backgroundColor: '#FCE5E3' }]}>
            <Ionicons name="close" size={22} color={C.bad} />
          </Pressable>
          <Pressable disabled={busy} accessibilityLabel={`Approve leave of ${l.student}`} onPress={() => run(() => staff.decideLeave(l.id, 'Approved'))} style={[s.decide, { backgroundColor: '#DFF4EC' }]}>
            <Ionicons name="checkmark" size={22} color={C.good} />
          </Pressable>
        </Card>
      ))}
      {inboxLinks.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {inboxLinks.map(([label, n, icon, color, tab]) => (
            <Card key={tab} style={s.stat} accessibilityLabel={`${n} ${label}`} onPress={() => router.push(`/teacher/requests?tab=${tab}`)}>
              <Ionicons name={icon} size={24} color={color} />
              <T s={20} w="b">{n}</T>
            </Card>
          ))}
        </View>
      )}
      <View style={s.grid}>
        {actions.map(([label, art, open, badge], n) => (
          <Appear key={label} delay={n * 40} style={s.cell}>
            <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.93 }] }]}>
              <Picture name={art} />
              <T s={11} w="m" numberOfLines={1}>{label}</T>
              {badge > 0 && <View style={s.count}><T s={10} w="b" c="#fff">{badge > 9 ? '9+' : badge}</T></View>}
            </Pressable>
          </Appear>
        ))}
      </View>

      {others.map((c) => (
        <Card key={c.cls} style={st.row} onPress={() => router.push('/teacher/classes')}>
          <Picture name="students" size={26} color={C.primary} />
          <View style={{ flex: 1 }}>
            <T w="b" s={15}>{c.cls}</T>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.mute} />
        </Card>
      ))}
      {classes && !classes.length && <Card><T c={C.mute}>No classes assigned yet.</T></Card>}

      {role === 'admin' && (
        <Card style={[st.row, { backgroundColor: C.ink }]} onPress={() => router.push('/teacher/finance')}>
          <Wallet width={76} />
          <T w="b" s={17} c="#fff" style={{ flex: 1 }}>Finance</T>
          <Ionicons name="arrow-forward-circle" size={30} color={C.bus} />
        </Card>
      )}

      {role === 'admin' && (
        <Card style={st.row} onPress={() => router.push('/teacher/library')}>
          <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="library" size={22} color={C.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="b" s={15}>Library</T>
            <T s={12} c={C.mute}>Books, issue and fines</T>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.mute} />
        </Card>
      )}

      <Card style={st.row} onPress={() => router.push('/teacher/inventory')}>
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="cube" size={22} color={C.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="b" s={15}>Inventory</T>
          <T s={12} c={C.mute}>{role === 'admin' ? 'Rooms, items and repairs' : 'Report something broken'}</T>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.mute} />
      </Card>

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

    </Screen>
  );
}

const s = StyleSheet.create({
  bell: { width: 44, height: 44, borderRadius: 16, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: C.ink, gap: 12, padding: 18 },
  pill: { alignSelf: 'flex-start', backgroundColor: C.bus, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  track: { height: 6, borderRadius: 3, backgroundColor: '#343E73', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: C.bus },
  period: { width: 92, borderRadius: 20, padding: 12, gap: 4 },
  decide: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  cell: { width: '23.5%' },
  tile: { alignItems: 'center', paddingVertical: 10, gap: 8 },
});
