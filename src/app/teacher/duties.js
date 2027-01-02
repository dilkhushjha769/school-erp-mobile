// A teacher's own page: say "I am on leave", see extra lectures and exam rooms.
import { useState } from 'react';
import { View } from 'react-native';
import { Screen, Card, T, Button, Chips, Section, Tiles, Badge, st } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import { Days, Loading, Soft, Empty, useLoad, niceDay } from '../../ui/teacher';
import { Appear } from '../../ui/motion';
import { SwapTeachers, SeatMap, Legend, classColors } from '../../ui/examArt';
import { planPdf } from '../../ui/examPdf';
import { ask, say } from '../../ui/pick';
import { school, schoolToday } from '../../examData';
import { dayIso } from '../../ui/dates';

export default function Duties() {
  const { data, error, busy, load, run } = useLoad(school.duties);
  const today = dayIso(schoolToday());
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [reason, setReason] = useState('Sick');
  const [form, setForm] = useState(false);
  const [plan, setPlan] = useState(null);
  const [room, setRoom] = useState(null);

  const send = async () => {
    if (await run(() => school.addLeave({ from, to: to < from ? from : to, reason }))) setForm(false);
  };
  const open = async (date) => {
    try {
      const p = await school.examDay(date);
      setPlan(p);
      setRoom(data.exams.find((e) => e.on_date === date)?.room ?? p.rooms[0]?.room);
    } catch (e) { say('Not loaded', e.message); }
  };
  const shown = plan?.rooms.find((r) => r.room === room);
  const colors = plan ? classColors([...new Set(plan.rooms.flatMap((r) => r.seats.map((x) => x.cls)))]) : {};

  return (
    <Screen title="My duties" back>
      <View style={{ alignItems: 'center' }}><SwapTeachers width={180} /></View>
      <Loading data={data} error={error} onRetry={load} />
      {data && !form && <Button icon="umbrella" title="I will be on leave" onPress={() => setForm(true)} />}
      {form && (
        <Card style={{ gap: 12 }}>
          <T s={12} c={C.mute}>From</T>
          <Days from={0} to={30} value={from} onChange={setFrom} />
          <T s={12} c={C.mute}>To</T>
          <Days from={0} to={30} value={to < from ? from : to} onChange={setTo} />
          <Tiles items={[['Sick', 'medkit'], ['Family', 'home'], ['Duty', 'briefcase'], ['Other', 'ellipsis-horizontal']]} value={reason} onChange={setReason} />
          <Button icon="paper-plane" title="Send" disabled={busy} onPress={send} />
          <Soft title="Cancel" color={C.mute} onPress={() => setForm(false)} />
        </Card>
      )}
      {data?.leaves.map((l) => (
        <Card key={l.id} style={st.row}>
          <View style={{ flex: 1 }}>
            <T w="b" s={14}>{`On leave ${niceDay(l.from_date)}${l.to_date === l.from_date ? '' : ` to ${niceDay(l.to_date)}`}`}</T>
            <T s={12} c={C.mute}>{l.reason}</T>
          </View>
          <Soft title="Cancel" color={C.bad} disabled={busy} onPress={async () => { if (await ask('Cancel leave?', 'Your lectures come back to you.', 'Cancel leave')) run(() => school.removeLeave(l.id)); }} />
        </Card>
      ))}

      {data && <Section title="Extra lectures" />}
      {data?.covers.map((c, i) => (
        <Appear key={`${c.on_date}|${c.start}`} delay={i * 50}>
          <Card style={st.row}>
            <Badge subject={c.subject} />
            <View style={{ flex: 1 }}>
              <T w="b" s={14}>{`${c.on_date === today ? 'Today' : niceDay(c.on_date)} · ${c.start} · ${c.cls}`}</T>
              <T s={12} c={C.mute}>{`${SUBJECTS[c.subject].name} for ${c.absent}${c.room ? ` · ${c.room}` : ''}`}</T>
            </View>
          </Card>
        </Appear>
      ))}
      {data && !data.covers.length && <Empty text="None" />}

      {data && <Section title="Exam seating" />}
      {data?.plans.map((date) => {
        const mine = data.exams.find((e) => e.on_date === date);
        return (
          <Card key={date} style={{ gap: 10 }}>
            <T w="b">{niceDay(date)}</T>
            <T s={13} c={mine ? C.primary : C.mute}>{mine ? `Your room: ${mine.room}` : 'No room duty'}</T>
            <Soft title={plan?.date === date ? 'Hide' : 'See seats'} onPress={() => (plan?.date === date ? setPlan(null) : open(date))} />
            {plan?.date === date && shown && (
              <View style={{ gap: 12 }}>
                <Chips items={plan.rooms.map((r) => r.room)} value={room} onChange={setRoom} />
                <Legend colors={colors} />
                <SeatMap key={room} {...shown} colors={colors} columns={plan.columns} />
                <Button icon="download" title="Save PDF" onPress={() => planPdf(plan)} />
              </View>
            )}
          </Card>
        );
      })}
      {data && !data.plans.length && <Empty text="Comes one day before an exam" />}
    </Screen>
  );
}
