import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import AutoTime from '../../ui/AutoTime';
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
const WAYS = [['camera', 'Camera', 'videocam'], ['photo', 'Photo', 'camera'], ['register', 'Register', 'document-text']];

// Today and the six days before it: the days a teacher may still change.
const days = () => Array.from({ length: 7 }, (_, i) => {
  const d = today();
  d.setDate(d.getDate() - i);
  return [dayIso(d), i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`];
});

export default function MarkAttendance() {
  const { cls, scan } = useLocalSearchParams();
  const { role, celebrate, demoMark } = useStore();
  const [date, setDate] = useState(() => dayIso(today()));
  const [method, setMethod] = useState('manual');
  const [open, setOpen] = useState(null); // 'photo', 'register' or 'time'
  const [students, setStudents] = useState(null);
  const [marks, setMarks] = useState({});
  const [flags, setFlags] = useState({}); // id -> why the teacher should look
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // text shown while reading or saving
  const [saved, setSaved] = useState(false);
  const [auto, setAuto] = useState(null); // fixed time for this class, or null
  // Bumped when the screen closes or the day changes, so late answers are dropped.
  const turn = useRef(0);
  useEffect(() => () => { turn.current += 1; }, []);

  const load = useCallback(async () => {
    const mine = (turn.current += 1);
    setStudents(null); setError(null); setBusy(null); setOpen(null); setFlags({}); setMarks({});
    try {
      const { students: list, auto: time } = await staff.roster(cls, date);
      if (mine !== turn.current) return;
      setAuto(time ?? null);
      // The fixed-time reading marks only who it saw; point at the others.
      if (list.some((s) => s.method === 'camera') && list.some((s) => !s.status)) {
        setMethod('camera');
        setFlags(Object.fromEntries(list.filter((s) => !s.status).map((s) => [s.id, 'Not seen'])));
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

  const setTime = (time) => run('Saving the time…', async (alive) => {
    await staff.schedule(cls, time);
    if (alive()) setAuto(time);
  });

  const save = () => run('Saving…', async (alive) => {
    await staff.save({ cls, date, method, marks: students.map((s) => ({ student_id: s.id, status: marks[s.id] })) });
    // In the demo, the sample student sees the mark in the student panel.
    if (cls === 'Class 8 B' && marks['14']) demoMark(date, marks['14']);
    if (!alive()) return;
    setSaved(true);
    celebrate('Attendance saved', live ? cls : 'Saved on this phone (demo)');
  });

  const count = (v) => (students ?? []).filter((s) => marks[s.id] === v).length;
  const left = (students ?? []).filter((s) => !marks[s.id]);
  const noPhoto = (students ?? []).filter((s) => flags[s.id] === 'No photo');
  const way = (key) => {
    if (busy) return;
    if (key === 'camera') fromCamera();
    else setOpen(open === key ? null : key);
  };

  return (
    <Screen title={cls} back footer={students?.length ? (
      <View style={{ flexDirection: 'row', gap: 10, padding: 16, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line }}>
        {left.length > 0 && left.length < students.length && (
          <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => fill('A', left)}
            style={{ paddingHorizontal: 16, borderRadius: 14, justifyContent: 'center', backgroundColor: LOOK.A.soft }}>
            <T s={14} w="b" c={C.bad}>Rest absent</T>
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          <Button icon="checkmark" title={left.length ? `${left.length} left` : saved ? 'Saved' : 'Save'} disabled={!!left.length || saved || !!busy} onPress={save} />
        </View>
      </View>
    ) : null}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days().map(([value, label]) => (
          <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: value === date }} disabled={!!busy}
            onPress={() => setDate(value)} style={[st.chip, value === date && { backgroundColor: C.ink }]}>
            <T s={13} w="m" c={value === date ? '#fff' : C.mute}>{label}</T>
          </Pressable>
        ))}
      </ScrollView>

      {error && (
        <Card style={{ gap: 12 }}>
          <T c={C.bad}>{error}</T>
          <Button title="Try again" onPress={load} />
        </Card>
      )}
      {!students && !error && <ActivityIndicator color={C.primary} />}

      {!!students?.length && (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {Object.entries(LOOK).map(([k, l]) => (
              <View key={k} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 18, backgroundColor: l.soft }}>
                <T s={26} w="b" c={l.color}>{count(k)}</T>
                <T s={12} w="m" c={l.color}>{l.label}</T>
              </View>
            ))}
          </View>

          {busy ? (
            <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
              <ActivityIndicator size="large" color={C.primary} />
              <T w="m">{busy}</T>
            </Card>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {WAYS.map(([key, label, icon]) => {
                const on = open === key || key === 'camera';
                return (
                  <Pressable key={key} accessibilityRole="button" onPress={() => way(key)}
                    style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: 18, backgroundColor: on ? C.primary : C.card, opacity: pressed ? 0.7 : 1 })}>
                    <Ionicons name={icon} size={26} color={on ? '#fff' : C.primary} />
                    <T s={13} w="m" c={on ? '#fff' : C.ink}>{label}</T>
                  </Pressable>
                );
              })}
            </View>
          )}
          {!busy && (open === 'photo' || open === 'register') && (
            <Card style={{ gap: 10 }}>
              <T s={13} c={C.mute}>{open === 'photo' ? 'Photo of the class, faces clear' : 'Photo of today’s register page'}</T>
              <Attach onFile={open === 'photo' ? fromPhoto : fromRegister} />
            </Card>
          )}

          <View style={[st.row, { justifyContent: 'space-between' }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={auto ? `Automatic at ${auto}` : 'Automatic off'} disabled={role !== 'admin' || !!busy}
              onPress={() => setOpen(open === 'time' ? null : 'time')} style={[st.chip, st.row, { gap: 6 }]}>
              <Ionicons name="alarm-outline" size={16} color={C.mute} />
              <T s={13} w="m" c={C.mute}>{auto ? `Auto ${auto}` : 'Auto off'}</T>
              {role === 'admin' && <Ionicons name="pencil" size={13} color={C.primary} />}
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/teacher/live', params: { cls } })} style={[st.chip, st.row, { gap: 6 }]}>
              <Ionicons name="eye-outline" size={16} color={C.primary} />
              <T s={13} w="m" c={C.primary}>Live</T>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!!busy} onPress={() => { fill('P', students); setFlags({}); setMethod('manual'); }} style={[st.chip, st.row, { gap: 6 }]}>
              <Ionicons name="checkmark-done" size={16} color={C.good} />
              <T s={13} w="m" c={C.good}>All present</T>
            </Pressable>
          </View>
          {open === 'time' && role === 'admin' && <AutoTime value={auto} onChange={setTime} />}

          {noPhoto.length > 0 && (
            <Card style={{ gap: 10, backgroundColor: C.soft }}>
              <T s={13} w="m">Add a face photo, so the camera knows them</T>
              <View style={st.chips}>
                {noPhoto.map((s) => (
                  <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`Add photo of ${s.name}`} disabled={!!busy || s.has_photo}
                    onPress={() => addPhoto(s)} style={[st.chip, st.row, { gap: 6, backgroundColor: C.card }]}>
                    <Ionicons name="camera-outline" size={15} color={C.primary} />
                    <T s={13} w="m">{s.name.split(' ')[0]}</T>
                  </Pressable>
                ))}
              </View>
            </Card>
          )}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: '3.5%', rowGap: 10 }}>
            {students.map((s) => {
              const look = LOOK[marks[s.id]];
              const flag = flags[s.id] ?? (s.on_leave ? 'On leave' : null);
              const note = flag ?? look?.label ?? 'Tap';
              return (
                <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`${s.name}, roll ${s.roll}, ${look?.label ?? 'not marked'}`}
                  disabled={!!busy} onPress={() => tap(s.id)}
                  style={({ pressed }) => ({ width: '31%', alignItems: 'center', gap: 4, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 18, backgroundColor: look?.soft ?? C.card, borderWidth: 2, borderColor: flag ? C.bus : look?.soft ?? C.card, opacity: pressed ? 0.7 : 1 })}>
                  <View>
                    <View style={{ padding: 2, borderRadius: 34, borderWidth: 3, borderColor: look?.color ?? C.line }}>
                      <Avatar profile={s} size={52} color={look?.color ?? C.mute} />
                    </View>
                    {look && (
                      <View style={{ position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: look.color, borderWidth: 2, borderColor: '#fff' }}>
                        <Ionicons name={look.icon} size={12} color="#fff" />
                      </View>
                    )}
                  </View>
                  <T s={13} w="m" numberOfLines={1}>{s.name.split(' ')[0]}</T>
                  <T s={11} w={flag ? 'b' : 'r'} c={flag ? C.warn : look?.color ?? C.mute} numberOfLines={1}>{`${s.roll} · ${note}`}</T>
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
