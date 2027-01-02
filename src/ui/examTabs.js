// The two exam tabs: the datesheet, and the seating made from it.
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Card, T, Button, Chips, st } from './kit';
import { C } from './theme';
import { Soft, niceDay } from './teacher';
import { Appear } from './motion';
import { ExamHall, Working, SeatMap, Legend, classColors, short } from './examArt';
import { planPdf } from './examPdf';
import AddPapers from './datesheet';
import Sheet from './sheet';
import { MONTHS } from './dates';
import { ask, say } from './pick';
import { school } from '../examData';

const DateBlock = ({ date }) => (
  <View style={s.date}>
    <T s={20} w="b" c={C.primary}>{Number(date.slice(8))}</T>
    <T s={11} w="m" c={C.primary}>{MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3)}</T>
  </View>
);

export function DatesheetTab({ data, busy, run }) {
  const [adding, setAdding] = useState(false);
  const dates = [...new Set(data.papers.map((p) => p.date))];
  const remove = async (p) => {
    if (await ask('Remove paper?', `${p.cls}, ${niceDay(p.date)}`, 'Remove')) run(() => school.removePaper(p.date, p.cls));
  };
  return (
    <>
      <Button icon="add" title="Add papers" onPress={() => setAdding(true)} />
      {dates.map((date, i) => (
        <Appear key={date} delay={i * 50}>
          <Card style={[st.row, { alignItems: 'flex-start', gap: 14 }]}>
            <DateBlock date={date} />
            <View style={{ flex: 1, gap: 2 }}>
              {data.papers.filter((p) => p.date === date).map((p) => (
                <View key={p.cls} style={[st.row, { minHeight: 44 }]}>
                  <View style={s.cls}><T s={12} w="b">{short(p.cls)}</T></View>
                  <View style={{ flex: 1 }}>
                    <T s={14} w="m" numberOfLines={1}>{p.subject}</T>
                    <T s={11} c={C.mute}>{`${p.start} · ${p.students} students`}</T>
                  </View>
                  <Pressable accessibilityLabel={`Remove ${p.cls} on ${niceDay(date)}`} hitSlop={10} disabled={busy} onPress={() => remove(p)}>
                    <Ionicons name="trash-outline" size={18} color={C.mute} />
                  </Pressable>
                </View>
              ))}
            </View>
          </Card>
        </Appear>
      ))}
      {!dates.length && <View style={s.center}><ExamHall /><T c={C.mute}>No papers yet</T></View>}
      {adding && (
        <Sheet title="Add papers" onClose={() => setAdding(false)}>
          <AddPapers classes={data.classes} busy={busy} run={run} onDone={() => setAdding(false)} />
        </Sheet>
      )}
    </>
  );
}

// One day's rooms on the whole screen, so the benches have space.
function RoomView({ plan, onClose }) {
  const [room, setRoom] = useState(plan.rooms[0]?.room);
  const shown = plan.rooms.find((r) => r.room === room) ?? plan.rooms[0];
  const colors = classColors([...new Set(plan.rooms.flatMap((r) => r.seats.map((x) => x.cls)))]);
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <ScrollView contentContainerStyle={s.full}>
          <View style={st.row}>
            <Pressable accessibilityLabel="Close" style={st.back} onPress={onClose}><Ionicons name="close" size={22} color={C.ink} /></Pressable>
            <View style={{ flex: 1 }}>
              <T s={19} w="b">{niceDay(plan.date)}</T>
              <T s={12} c={C.mute}>{`${shown.teacher ?? 'No teacher'} · ${shown.seats.length} students`}</T>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="PDF of all rooms" style={st.back} onPress={() => planPdf(plan)}><Ionicons name="download-outline" size={22} color={C.primary} /></Pressable>
          </View>
          <Chips items={plan.rooms.map((r) => r.room)} value={shown.room} onChange={setRoom} />
          <SeatMap key={shown.room} {...shown} colors={colors} columns={plan.columns} />
          <Legend colors={colors} />
          <T s={12} c={C.mute} style={{ textAlign: 'center' }}>Tap a seat for the name</T>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export function SeatingTab({ data, busy, run, onApproved }) {
  const [working, setWorking] = useState(false);
  const [view, setView] = useState(null);
  const dates = [...new Set(data.papers.map((p) => p.date))];
  const waiting = data.days.filter((d) => !d.approved);
  const unseated = dates.filter((d) => !data.days.some((x) => x.date === d));
  const benches = data.rooms.reduce((n, r) => n + r.benches, 0);

  const open = async (date) => {
    try { setView({ plan: await school.examDay(date) }); } catch (e) { say('Not loaded', e.message); }
  };
  const generate = async () => {
    setWorking(true);
    await run(school.generate);
    setWorking(false);
  };
  const approve = async () => {
    if (!(await ask('Approve seating?', 'Students and teachers get it one day before each exam.', 'Approve'))) return;
    let result;
    if (!(await run(async () => { result = await school.approve(); }))) return;
    if (result.held) say('Some days are held', 'A day needs a seat for every student and a teacher for every room.');
    else onApproved();
  };

  return (
    <>
      <Card style={{ flexDirection: 'row', paddingHorizontal: 0 }}>
        {[[data.students, 'Students'], [data.rooms.length, 'Rooms'], [benches, 'Benches']].map(([n, label], i) => (
          <View key={label} style={[s.count, i > 0 && s.split]}>
            <T s={24} w="b">{n}</T>
            <T s={11} c={C.mute}>{label}</T>
          </View>
        ))}
      </Card>
      {!data.rooms.length && (
        <Card style={{ gap: 4 }} onPress={() => router.push('/teacher/inventory')}>
          <T w="m" c={C.bad}>No benches counted yet</T>
          <T s={12} c={C.mute}>Set them in Inventory</T>
        </Card>
      )}

      {working && <Working text="Mixing classes onto benches" />}
      {!working && unseated.length > 0 && <Button icon="grid" title="Generate exam seating" disabled={busy || !data.rooms.length} onPress={generate} />}
      {!working && !unseated.length && waiting.length > 0 && (
        <>
          <Button icon="checkmark-done" title={`Approve ${waiting.length} ${waiting.length === 1 ? 'day' : 'days'}`} disabled={busy} onPress={approve} />
          <Soft title="Mix again" onPress={generate} disabled={busy} />
        </>
      )}

      {data.days.map((day, i) => (
        <Appear key={day.date} delay={i * 50}>
          <Card style={[st.row, { gap: 14 }]} onPress={() => open(day.date)}>
            <DateBlock date={day.date} />
            <View style={{ flex: 1 }}>
              <T w="b" s={15}>{`${day.seated} students · ${day.rooms} rooms`}</T>
              <T s={12} w="m" c={day.unplaced || day.no_teacher ? C.bad : day.approved ? C.good : C.warn}>
                {day.unplaced ? `${day.unplaced} without a seat` : day.no_teacher ? `${day.no_teacher} rooms without teacher` : day.released ? 'Sent to all' : day.approved ? 'Approved' : 'Check and approve'}
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.mute} />
          </Card>
        </Appear>
      ))}
      {!data.days.length && !working && <View style={s.center}><ExamHall /><T c={C.mute}>{dates.length ? 'Ready to generate' : 'Add the datesheet first'}</T></View>}
      {view && <RoomView plan={view.plan} onClose={() => setView(null)} />}
    </>
  );
}

const s = StyleSheet.create({
  date: { width: 52, height: 58, borderRadius: 16, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  cls: { width: 40, height: 30, borderRadius: 9, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', gap: 12, paddingVertical: 36 },
  count: { flex: 1, alignItems: 'center' },
  split: { borderLeftWidth: 1, borderLeftColor: C.line },
  full: { padding: 14, gap: 14, paddingBottom: 32, width: '100%', maxWidth: 640, alignSelf: 'center' },
});
