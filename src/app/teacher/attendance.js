import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import Attach from '../../ui/Attach';
import Avatar from '../../ui/Avatar';
import { say, pickPhoto } from '../../ui/pick';
import { live } from '../../api';
import { staff, today } from '../../staff';
import { dayIso, MONTHS } from '../../ui/dates';
import { useStore } from '../../store';

// One colour and one icon per mark, used everywhere on this screen.
const LOOK = {
  P: { label: 'Present', icon: 'checkmark', color: C.good, soft: '#E6F5EE' },
  L: { label: 'Late', icon: 'time', color: C.warn, soft: '#FFF3DF' },
  A: { label: 'Absent', icon: 'close', color: C.bad, soft: '#FCEBEA' },
};
// Each tap moves to the next mark.
const NEXT = { undefined: 'P', P: 'A', A: 'L', L: 'P' };

// Today and the six days before it: the days a teacher may still change.
const days = () => Array.from({ length: 7 }, (_, i) => {
  const d = today();
  d.setDate(d.getDate() - i);
  return [dayIso(d), i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`];
});

export default function MarkAttendance() {
  const { cls, scan } = useLocalSearchParams();
  const { celebrate, demoMark } = useStore();
  const [date, setDate] = useState(() => dayIso(today()));
  const [method, setMethod] = useState('manual');
  const [open, setOpen] = useState(null); // 'more', 'photo' or 'register'
  const [students, setStudents] = useState(null);
  const [marks, setMarks] = useState({});
  const [flags, setFlags] = useState({}); // id -> why the teacher should look
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // text shown while reading or saving
  const [saved, setSaved] = useState(false);
  const [scans, setScans] = useState(null); // the automatic pictures of this day
  // Bumped when the screen closes or the day changes, so late answers are dropped.
  const turn = useRef(0);
  useEffect(() => () => { turn.current += 1; }, []);

  const load = useCallback(async () => {
    const mine = (turn.current += 1);
    setStudents(null); setError(null); setBusy(null); setOpen(null); setFlags({}); setMarks({});
    try {
      const { students: list, auto, until, shots, photos } = await staff.roster(cls, date);
      if (mine !== turn.current) return;
      setScans(auto || photos ? { auto, until, shots, photos } : null);
      // The automatic pictures mark only who they saw; say why the others are open.
      if (photos) {
        setMethod('camera');
        setFlags(Object.fromEntries(list.filter((x) => !x.status).map((x) => [x.id, x.seen ? `Seen only ${x.seen} time` : !x.has_photo ? 'No photo' : 'Not seen'])));
      }
      setStudents(list);
      setMarks(Object.fromEntries(list.filter((s) => s.status).map((s) => [s.id, s.status])));
      setSaved(list.length > 0 && list.every((s) => s.status));
    } catch (e) {
      if (mine === turn.current) setError(e.message);
    }
  }, [cls, date]);
  useEffect(() => { load(); }, [load]);

  const set = (next) => { setMarks(next); setSaved(false); };
  const tap = (id) => { set({ ...marks, [id]: NEXT[marks[id]] }); setFlags(({ [id]: _, ...rest }) => rest); };
  const fill = (v, list) => set({ ...marks, ...Object.fromEntries(list.map((s) => [s.id, v])) });

  const run = async (label, job) => {
    const mine = turn.current;
    const alive = () => mine === turn.current;
    setBusy(label); setOpen(null);
    try { await job(alive); }
    catch (e) { if (alive()) say('Not done', e.message); }
    if (alive()) setBusy(null);
  };

  // Faces found are present. Doubtful ones and those without a photo stay open for the teacher.
  const applyFaces = (r) => {
    const seen = new Set(r.present);
    const unsure = new Set(r.unsure);
    const none = new Set(r.no_photo);
    const next = {};
    const why = {};
    for (const s of students) {
      const had = marks[s.id];
      if (seen.has(s.id)) next[s.id] = had === 'L' ? 'L' : 'P';
      else if (had) { next[s.id] = had; if (flags[s.id]) why[s.id] = flags[s.id]; }
      else if (none.has(s.id)) why[s.id] = 'No photo';
      else if (unsure.has(s.id)) why[s.id] = 'Check';
      else { next[s.id] = 'A'; why[s.id] = 'Not seen'; }
    }
    set(next); setFlags(why); setMethod('camera');
    celebrate(`${seen.size} of ${students.length} found`, live ? 'Check, then save' : 'Demo sample, no picture was read');
  };

  const fromCamera = () => run('Looking at the class…', async (alive) => {
    const r = await staff.camera(cls, alive);
    if (alive()) applyFaces(r);
  });
  const fromPhoto = (file) => run('Matching faces…', async (alive) => {
    const r = await staff.classPhoto(cls, date, file);
    if (alive()) applyFaces(r);
  });
  const fromRegister = (file) => run('Reading the register…', async (alive) => {
    const read = await staff.register(cls, date, file);
    if (!alive()) return;
    const found = Object.fromEntries(read.map((m) => [m.student_id, m.status]));
    set(found); setMethod('register');
    setFlags(Object.fromEntries(students.filter((s) => !found[s.id]).map((s) => [s.id, 'Not read'])));
    celebrate(`${read.length} of ${students.length} read`, live ? 'Check, then save' : 'Demo sample, no photo was read');
  });

  // The live view's button comes back here and asks for a reading.
  useEffect(() => {
    if (!scan || !students?.length || busy) return;
    const id = setTimeout(() => { router.setParams({ scan: undefined }); fromCamera(); }, 0);
    return () => clearTimeout(id);
  });

  const addPhoto = async (student) => {
    const file = await pickPhoto();
    if (!file) return;
    run('Adding the photo…', async (alive) => {
      await staff.addPhoto(student.id, file);
      if (!alive()) return;
      setStudents((list) => list.map((s) => (s.id === student.id ? { ...s, photo: file.uri, has_photo: true } : s)));
      setFlags(({ [student.id]: _, ...rest }) => rest);
    });
  };

  const save = () => run('Saving…', async (alive) => {
    await staff.save({ cls, date, method, marks: students.map((s) => ({ student_id: s.id, status: marks[s.id] })) });
    // In the demo, the sample student sees the mark in the student panel.
    if (cls === 'Class 8 B' && marks['14']) demoMark(date, marks['14']);
    if (!alive()) return;
    setSaved(true);
    celebrate('Attendance saved', live ? cls : 'Saved on this phone (demo)');
  });

  const count = (v) => (students ?? []).filter((s) => marks[s.id] === v).length;
  const left = (students ?? []).filter((s) => !marks[s.id]).length;
  const noPhoto = (students ?? []).filter((s) => flags[s.id] === 'No photo' && !s.has_photo);
  const check = (students ?? []).filter((s) => !marks[s.id] || flags[s.id]);
  const done = (students ?? []).filter((s) => marks[s.id] && !flags[s.id]);
  const put = (id, v) => { set({ ...marks, [id]: v }); setFlags(({ [id]: _, ...rest }) => rest); };
  const list = days();
  const at = list.findIndex(([value]) => value === date);
  const allPresent = () => { fill('P', students); setFlags({}); setMethod('manual'); setOpen(null); };
  const more = [
    ['Photo', 'camera-outline', () => setOpen('photo')],
    ['Register', 'document-text-outline', () => setOpen('register')],
    ['All present', 'checkmark-done-outline', allPresent],
    ['Live view', 'eye-outline', () => router.push({ pathname: '/teacher/live', params: { cls } })],
  ];
  const arrow = (step, icon, label) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={!!busy || !list[at + step]} onPress={() => setDate(list[at + step][0])}
      style={[st.chip, { opacity: list[at + step] ? 1 : 0.3 }]}>
      <Ionicons name={icon} size={18} color={C.ink} />
    </Pressable>
  );

  return (
    <Screen title={cls} back footer={students?.length ? (
      <View style={{ flexDirection: 'row', gap: 10, padding: 16, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line }}>
        {left > 0 && left < students.length && (
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => fill('A', students.filter((s) => !marks[s.id]))}
            style={{ paddingHorizontal: 16, borderRadius: 14, justifyContent: 'center', backgroundColor: LOOK.A.soft }}>
            <T s={14} w="b" c={C.bad}>Rest absent</T>
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          <Button icon="checkmark" title={left ? `${left} left` : saved ? 'Saved' : 'Save'} disabled={!!left || saved || !!busy} onPress={save} />
        </View>
      </View>
    ) : null}>
      <View style={[st.row, { justifyContent: 'space-between' }]}>
        {arrow(1, 'chevron-back', 'Day before')}
        <T w="b">{list[at]?.[1]}</T>
        {arrow(-1, 'chevron-forward', 'Day after')}
      </View>

      {error && (
        <Card style={{ gap: 12 }}>
          <T c={C.bad}>{error}</T>
          <Button title="Try again" onPress={load} />
        </Card>
      )}
      {!students && !error && <ActivityIndicator color={C.primary} />}

      {!!students?.length && (
        <>
          <Card style={{ gap: 12, padding: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <T s={40} w="b" c={C.good}>{count('P') + count('L')}</T>
              <T s={16} c={C.mute}>{`of ${students.length} present`}</T>
            </View>
            <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: C.line }}>
              {['P', 'L', 'A'].map((k) => <View key={k} style={{ flex: count(k), backgroundColor: LOOK[k].color }} />)}
              <View style={{ flex: left }} />
            </View>
            {scans && (
              <View style={[st.row, { justifyContent: 'space-between' }]}>
                <T s={12} w="m" c={C.mute}>{`${scans.photos} of ${scans.shots} photos`}</T>
                {scans.auto && <T s={12} c={C.mute}>{`${scans.auto} – ${scans.until}`}</T>}
              </View>
            )}
          </Card>

          {busy ? (
            <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
              <ActivityIndicator size="large" color={C.primary} />
              <T w="m">{busy}</T>
            </Card>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Button icon="scan" title="Scan now" onPress={fromCamera} /></View>
              <Pressable accessibilityRole="button" accessibilityLabel="More ways" onPress={() => setOpen(open ? null : 'more')}
                style={{ width: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.card }}>
                <Ionicons name={open ? 'close' : 'ellipsis-horizontal'} size={24} color={C.primary} />
              </Pressable>
            </View>
          )}
          {!busy && open === 'more' && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {more.map(([label, icon, press]) => (
                <Pressable key={label} accessibilityRole="button" onPress={press} style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 16, backgroundColor: C.card }}>
                  <Ionicons name={icon} size={24} color={C.primary} />
                  <T s={11} w="m" numberOfLines={1}>{label}</T>
                </Pressable>
              ))}
            </View>
          )}
          {!busy && (open === 'photo' || open === 'register') && (
            <Card style={{ gap: 10 }}>
              <T s={13} c={C.mute}>{open === 'photo' ? 'Photo of the class, faces clear' : 'Photo of today’s register page'}</T>
              <Attach onFile={open === 'photo' ? fromPhoto : fromRegister} />
            </Card>
          )}

          {check.length > 0 && <T s={15} w="b">{`Check these · ${check.length}`}</T>}
          {check.map((s) => (
            <Card key={s.id} style={[st.row, { padding: 10, gap: 8 }]}>
              <Avatar profile={s} size={44} />
              <View style={{ flex: 1 }}>
                <T s={14} w="m" numberOfLines={1}>{s.name.split(' ')[0]}</T>
                <T s={11} c={flags[s.id] || s.on_leave ? C.warn : C.mute} numberOfLines={1}>{s.on_leave ? 'On leave' : flags[s.id] ?? `Roll ${s.roll}`}</T>
              </View>
              {noPhoto.includes(s) && (
                <Pressable accessibilityRole="button" accessibilityLabel={`Add photo of ${s.name}`} disabled={!!busy} onPress={() => addPhoto(s)}
                  style={{ width: 32, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="camera-outline" size={20} color={C.primary} />
                </Pressable>
              )}
              {['P', 'L', 'A'].map((k) => {
                const on = marks[s.id] === k;
                return (
                  <Pressable key={k} accessibilityRole="button" accessibilityLabel={`${s.name} ${LOOK[k].label}`} accessibilityState={{ selected: on }}
                    disabled={!!busy} onPress={() => put(s.id, k)}
                    style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? LOOK[k].color : LOOK[k].soft }}>
                    <Ionicons name={LOOK[k].icon} size={22} color={on ? '#fff' : LOOK[k].color} />
                  </Pressable>
                );
              })}
            </Card>
          ))}

          {done.length > 0 && <T s={15} w="b">{`Marked · ${done.length}`}</T>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
            {done.map((s) => {
              const look = LOOK[marks[s.id]];
              return (
                <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`${s.name}, ${look.label}. Tap to change`}
                  disabled={!!busy} onPress={() => tap(s.id)} style={{ width: '25%', alignItems: 'center', gap: 4 }}>
                  <View>
                    <View style={{ padding: 2, borderRadius: 34, borderWidth: 3, borderColor: look.color }}>
                      <Avatar profile={s} size={48} color={look.color} />
                    </View>
                    <View style={{ position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: look.color, borderWidth: 2, borderColor: '#fff' }}>
                      <Ionicons name={look.icon} size={12} color="#fff" />
                    </View>
                  </View>
                  <T s={12} numberOfLines={1}>{s.name.split(' ')[0]}</T>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
      {students && !students.length && <Card><T c={C.mute}>No students in this class yet.</T></Card>}
    </Screen>
  );
}
