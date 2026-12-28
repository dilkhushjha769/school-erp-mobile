import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, Button, Tiles, st } from '../../ui/kit';
import AutoTime from '../../ui/AutoTime';
import { C } from '../../ui/theme';
import Attach from '../../ui/Attach';
import Avatar from '../../ui/Avatar';
import { say } from '../../ui/pick';
import { live } from '../../api';
import { staff, today } from '../../staff';
import { dayIso, MONTHS } from '../../ui/dates';
import { useStore } from '../../store';

const METHODS = [['Manual', 'hand-left-outline'], ['Register photo', 'document-text-outline'], ['Camera', 'videocam-outline']];
const KEYS = { Manual: 'manual', 'Register photo': 'register', Camera: 'camera' };
const MARKS = [['P', 'Present', C.good], ['L', 'Late', C.warn], ['A', 'Absent', C.bad]];

// Today and the six days before it: the days a teacher may still change.
const days = () => Array.from({ length: 7 }, (_, i) => {
  const d = today();
  d.setDate(d.getDate() - i);
  return [dayIso(d), i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`];
});

export default function MarkAttendance() {
  const { cls } = useLocalSearchParams();
  const { celebrate, demoMark } = useStore();
  const [date, setDate] = useState(() => dayIso(today()));
  const [method, setMethod] = useState('Manual');
  const [students, setStudents] = useState(null);
  const [marks, setMarks] = useState({});
  const [flags, setFlags] = useState({}); // id -> why the teacher should look
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // text shown while reading or saving
  const [saved, setSaved] = useState(false);
  const [auto, setAuto] = useState(null); // fixed time for this class, or null
  const [byCamera, setByCamera] = useState(0); // marked by the fixed-time reading
  // Bumped when the screen closes or the day changes, so late answers are dropped.
  const turn = useRef(0);
  useEffect(() => () => { turn.current += 1; }, []);

  const load = useCallback(async () => {
    const mine = (turn.current += 1);
    setStudents(null); setError(null); setBusy(null); setNote(''); setFlags({}); setMarks({}); setByCamera(0);
    try {
      const { students: list, auto: time } = await staff.roster(cls, date);
      if (mine !== turn.current) return;
      setAuto(time ?? null);
      const seen = list.filter((s) => s.method === 'camera' && s.status === 'P').length;
      if (seen && list.some((s) => !s.status)) {
        setByCamera(seen); setMethod('Camera');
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
  const mark = (id, v) => { set({ ...marks, [id]: v }); setFlags(({ [id]: _, ...rest }) => rest); };

  const run = async (label, job) => {
    const mine = turn.current;
    const alive = () => mine === turn.current;
    setBusy(label); setNote('');
    try { await job(alive); }
    catch (e) { if (alive()) say('Not done', e.message); }
    if (alive()) setBusy(null);
  };

  const restAbsent = () => {
    set({ ...marks, ...Object.fromEntries(students.filter((s) => !marks[s.id]).map((s) => [s.id, 'A'])) });
  };

  const setTime = (time) => run('Saving the time', async (alive) => {
    await staff.schedule(cls, time);
    if (alive()) setAuto(time);
  });

  const fromRegister = (file) => run('Reading the register', async (alive) => {
    const read = await staff.register(cls, date, file);
    if (!alive()) return;
    const found = Object.fromEntries(read.map((m) => [m.student_id, m.status]));
    set(found);
    setFlags(Object.fromEntries(students.filter((s) => !found[s.id]).map((s) => [s.id, 'Not read'])));
    setNote(`${live ? '' : 'Demo sample, the photo was not read. '}Filled ${read.length} of ${students.length}. Compare with the register, then save.`);
  });

  const fromCamera = () => run('Looking at the class camera', async (alive) => {
    const r = await staff.camera(cls, alive);
    if (!alive()) return;
    const seen = new Set(r.present);
    set(Object.fromEntries(students.map((s) => [s.id, seen.has(s.id) ? 'P' : 'A'])));
    setFlags(Object.fromEntries(students.filter((s) => !seen.has(s.id)).map((s) => [s.id, 'Not seen'])));
    setNote(`${live ? '' : 'Demo sample, no camera used. '}Recognised ${seen.size} of ${students.length} (${r.faces} faces in view). Check the ones not seen, then save.`);
  });

  const save = () => run('Saving', async (alive) => {
    await staff.save({ cls, date, method: KEYS[method], marks: students.map((s) => ({ student_id: s.id, status: marks[s.id] })) });
    // In the demo, the sample student sees the mark in the student panel.
    if (cls === 'Class 8 B' && marks['14']) demoMark(date, marks['14']);
    if (!alive()) return;
    setSaved(true);
    celebrate('Attendance saved', live ? cls : 'Saved on this phone (demo)');
  });

  const count = (v) => (students ?? []).filter((s) => marks[s.id] === v).length;
  const left = (students ?? []).filter((s) => !marks[s.id]).length;

  return (
    <Screen title={cls} back footer={students?.length ? (
      <View style={{ padding: 16, gap: 10, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
          {MARKS.map(([k, label, color]) => <T key={k} s={13} w="b" c={color}>{`${count(k)} ${label.toLowerCase()}`}</T>)}
        </View>
        <Button icon="checkmark" title={left ? `${left} left to mark` : saved ? 'Saved' : 'Save attendance'} disabled={!!left || saved || !!busy} onPress={save} />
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

      <Tiles items={METHODS} value={method} onChange={(m) => { if (!busy) { setMethod(m); setNote(''); } }} />

      {error && (
        <Card style={{ gap: 12 }}>
          <T c={C.bad}>{error}</T>
          <Button title="Try again" onPress={load} />
        </Card>
      )}
      {!students && !error && <ActivityIndicator color={C.primary} />}

      {!!students?.length && (busy ? (
        <Card style={st.row}>
          <ActivityIndicator color={C.primary} />
          <T w="m">{busy}</T>
        </Card>
      ) : method === 'Manual' ? (
        <Button icon="checkmark-done" title="All present" onPress={() => { set(Object.fromEntries(students.map((s) => [s.id, 'P']))); setFlags({}); }} />
      ) : method === 'Camera' ? (
        <>
          <Button icon="videocam" title="Read class camera now" onPress={fromCamera} />
          <Button icon="eye-outline" title="See live camera" onPress={() => router.push({ pathname: '/teacher/live', params: { cls } })} />
          <AutoTime value={auto} onChange={setTime} />
        </>
      ) : (
        <Card style={{ gap: 10 }}>
          <T s={13} c={C.mute}>Take one straight, clear photo of the register page.</T>
          <Attach onFile={fromRegister} />
        </Card>
      ))}
      {byCamera > 0 && left > 0 && (
        <Card style={{ gap: 10, backgroundColor: C.soft }}>
          <T s={13}>{`The camera marked ${byCamera} present by itself. ${left} not seen. Change anyone who is here, then:`}</T>
          <Button icon="close-circle-outline" title={`Mark the other ${left} absent`} onPress={restAbsent} />
        </Card>
      )}
      {!!note && <Card style={{ backgroundColor: C.soft }}><T s={13}>{note}</T></Card>}

      {students?.map((s) => (
        <Card key={s.id} style={[st.row, { padding: 10, gap: 8, borderWidth: 2, borderColor: flags[s.id] ? C.bus : C.card }]}>
          <Avatar profile={s} size={36} />
          <View style={{ flex: 1 }}>
            <T w="m" s={14} numberOfLines={1}>{s.name}</T>
            <T s={11} c={flags[s.id] || s.on_leave ? C.warn : C.mute}>{[`Roll ${s.roll}`, s.on_leave && 'On leave', flags[s.id]].filter(Boolean).join(' · ')}</T>
          </View>
          {MARKS.map(([k, label, color]) => {
            const on = marks[s.id] === k;
            return (
              <Pressable key={k} accessibilityRole="button" accessibilityLabel={`${s.name} ${label}`} accessibilityState={{ selected: on }}
                disabled={!!busy} onPress={() => mark(s.id, k)}
                style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? color : C.bg }}>
                <T s={14} w="b" c={on ? '#fff' : C.mute}>{k}</T>
              </Pressable>
            );
          })}
        </Card>
      ))}
      {students && !students.length && <Card><T c={C.mute}>No students in this class yet.</T></Card>}
    </Screen>
  );
}
