// Exam seating in three steps: datesheet, generate, approve.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips, Section, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, Soft, useLoad, niceDay } from '../../ui/teacher';
import { Appear, Success } from '../../ui/motion';
import { ExamHall, Working, SeatMap, Legend, classColors } from '../../ui/examArt';
import { planPdf } from '../../ui/examPdf';
import AddPapers from '../../ui/datesheet';
import { ask, say } from '../../ui/pick';
import { school } from '../../examData';

const Step = ({ n, title, done, now }) => (
  <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
    <View style={[s.dot, done && { backgroundColor: C.good }, now && { backgroundColor: C.primary }]}>
      {done ? <Ionicons name="checkmark" size={18} color="#fff" /> : <T w="b" s={13} c={now ? '#fff' : C.mute}>{n}</T>}
    </View>
    <T s={11} w="m" c={now ? C.ink : C.mute}>{title}</T>
  </View>
);

const Fact = ({ icon, value, label }) => (
  <Card style={s.fact}>
    <Ionicons name={icon} size={20} color={C.primary} />
    <T s={20} w="b">{value}</T>
    <T s={11} c={C.mute}>{label}</T>
  </Card>
);

export default function Exams() {
  const { data, error, busy, load, run } = useLoad(school.exams);
  const [adding, setAdding] = useState(false);
  const [working, setWorking] = useState(false);
  const [plan, setPlan] = useState(null);
  const [room, setRoom] = useState(null);
  const [done, setDone] = useState(false);

  const dates = [...new Set(data?.papers.map((p) => p.date))];
  const dayOf = (date) => data?.days.find((d) => d.date === date);
  const waiting = data?.days.filter((d) => !d.approved) ?? [];
  const unseated = dates.filter((d) => !dayOf(d));
  const step = !dates.length ? 1 : unseated.length ? 2 : waiting.length ? 3 : 4;
  const benches = data?.rooms.reduce((n, r) => n + r.benches, 0) ?? 0;

  const view = async (date) => {
    if (plan?.date === date) return setPlan(null);
    try { setPlan(await school.examDay(date)); setRoom(null); } catch (e) { say('Not loaded', e.message); }
    return null;
  };
  const generate = async () => {
    setWorking(true);
    setPlan(null);
    await run(school.generate);
    setWorking(false);
  };
  const approve = async () => {
    if (!(await ask('Approve seating?', 'Students and teachers get it one day before each exam.', 'Approve'))) return;
    let result;
    if (!(await run(async () => { result = await school.approve(); }))) return;
    if (result.held) say('Some days are held', 'A day needs a seat for every student and a teacher for every room.');
    else setDone(true);
  };

  const shown = plan?.rooms.find((r) => r.room === room) ?? plan?.rooms[0];
  const colors = plan ? classColors([...new Set(plan.rooms.flatMap((r) => r.seats.map((x) => x.cls)))]) : {};

  return (
    <View style={{ flex: 1 }}>
      <Screen title="Exam seating" back>
        <View style={{ alignItems: 'center' }}><ExamHall /></View>
        <View style={{ flexDirection: 'row' }}>
          <Step n="1" title="Datesheet" done={step > 1} now={step === 1} />
          <Step n="2" title="Generate" done={step > 2} now={step === 2} />
          <Step n="3" title="Approve" done={step > 3} now={step === 3} />
        </View>
        <Loading data={data} error={error} onRetry={load} />
        {data && (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Fact icon="people" value={data.students} label="Students" />
            <Fact icon="business" value={data.rooms.length} label="Rooms" />
            <Fact icon="reorder-two" value={benches} label="Benches" />
          </View>
        )}
        {data && !data.rooms.length && (
          <Card style={{ gap: 10 }} onPress={() => router.push('/teacher/inventory')}>
            <T w="m" c={C.bad}>No benches counted yet</T>
            <T s={12} c={C.mute}>Open Inventory and set the benches in each classroom</T>
          </Card>
        )}

        {working && <Working text="Mixing classes onto benches" />}
        {data && step === 2 && !working && <Button icon="grid" title="Generate exam seating" disabled={busy || !data.rooms.length} onPress={generate} />}
        {data && step === 3 && !working && (
          <>
            <Button icon="checkmark-done" title={`Approve ${waiting.length} ${waiting.length === 1 ? 'day' : 'days'}`} disabled={busy} onPress={approve} />
            <Soft title="Mix again" onPress={generate} disabled={busy} />
          </>
        )}

        {data && <Section title="Datesheet" action={adding ? 'Close' : '+ Add'} onAction={() => setAdding(!adding)} />}
        {data && (adding || !dates.length) && <AddPapers classes={data.classes} busy={busy} run={run} />}

        {dates.map((date, i) => {
          const day = dayOf(date);
          const papers = data.papers.filter((p) => p.date === date);
          return (
            <Appear key={date} delay={i * 50}>
              <Card style={{ gap: 10 }}>
                <View style={st.row}>
                  <T w="b" style={{ flex: 1 }}>{niceDay(date)}</T>
                  {day && <T s={12} w="m" c={day.approved ? C.good : C.warn}>{day.released ? 'Sent' : day.approved ? 'Approved' : 'Check'}</T>}
                </View>
                {papers.map((p) => (
                  <View key={p.cls} style={[st.row, s.paper]}>
                    <T s={13} w="m" style={{ flex: 1 }}>{`${p.cls} · ${p.subject}`}</T>
                    <T s={12} c={C.mute}>{`${p.start} · ${p.students}`}</T>
                    <Pressable accessibilityLabel={`Remove ${p.cls} on ${niceDay(date)}`} hitSlop={10} disabled={busy}
                      onPress={async () => { if (await ask('Remove paper?', `${p.cls}, ${niceDay(date)}`, 'Remove')) { setPlan(null); run(() => school.removePaper(date, p.cls)); } }}>
                      <Ionicons name="close-circle" size={20} color={C.mute} />
                    </Pressable>
                  </View>
                ))}
                {day?.unplaced > 0 && <T s={13} c={C.bad}>{`${day.unplaced} students have no seat. Add benches or move a class to another day.`}</T>}
                {day?.no_teacher > 0 && <T s={13} c={C.bad}>{`${day.no_teacher} rooms have no teacher`}</T>}
                {day && <Soft title={plan?.date === date ? 'Hide seats' : `See seats · ${day.seated} in ${day.rooms} rooms`} onPress={() => view(date)} />}
                {plan?.date === date && shown && (
                  <View style={{ gap: 12 }}>
                    <Chips items={plan.rooms.map((r) => r.room)} value={shown.room} onChange={setRoom} />
                    <Legend colors={colors} />
                    <T s={12} c={C.mute}>{`Teacher: ${shown.teacher ?? 'not set'} · tap a seat for the name`}</T>
                    <SeatMap key={`${date}|${shown.room}`} {...shown} colors={colors} columns={plan.columns} />
                    <Button icon="download" title="PDF of all rooms" onPress={() => planPdf(plan)} />
                  </View>
                )}
              </Card>
            </Appear>
          );
        })}
      </Screen>
      {done && <Success title="Seating approved" note="It goes out one day before each exam" onDone={() => setDone(false)} />}
    </View>
  );
}

const s = StyleSheet.create({
  dot: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  fact: { flex: 1, alignItems: 'center', gap: 2, padding: 12 },
  paper: { backgroundColor: C.bg, borderRadius: 12, paddingHorizontal: 12, minHeight: 40 },
});
