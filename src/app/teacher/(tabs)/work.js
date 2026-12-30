import { useCallback, useState } from 'react';
import { TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Icon from '../../../ui/Icon';
import { Screen, Card, T, Chips, Button, Badge, Section, st } from '../../../ui/kit';
import { C, SUBJECTS } from '../../../ui/theme';
import { useLoad, Loading, Empty, Soft, Days, ClassPicker, useClassChoice, niceDay, input } from '../../../ui/teacher';
import { staff } from '../../../staff';
import { ask } from '../../../ui/pick';
import { useStore } from '../../../store';

const IDS = Object.keys(SUBJECTS).filter((id) => id !== 'brk');
const WHEN = ['Now', 'Later', 'Every week'];
const TIMES = ['07:00', '08:00', '16:00', '18:00'];
const DUE = { 'Same day': 0, '1 day': 1, '2 days': 2, '3 days': 3, '1 week': 7 };

export default function ClassWork() {
  const choice = useClassChoice({ all: true });
  const { cls, current } = choice;
  // In a class I only teach, only my subjects can be chosen.
  const allowed = choice.admin || current?.incharge !== false ? IDS : IDS.filter((id) => current.subjects.includes(id));
  const names = allowed.map((id) => SUBJECTS[id].name);
  const { celebrate } = useStore();
  const [tab, setTab] = useState('Homework');
  const [adding, setAdding] = useState(false);
  const [subject, setSubject] = useState(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(null);
  const [max, setMax] = useState('20');
  const [when, setWhen] = useState('Now');
  const [time, setTime] = useState('16:00');
  const [due, setDue] = useState('1 day');
  const job = useCallback(async () => (cls ? { cls, ...(await staff.work(cls)) } : null), [cls]);
  const { data, error, busy, load, run } = useLoad(job);
  const quiz = tab === 'Quizzes';
  const shown = data?.cls === cls ? data : null; // never show another class's list
  const list = shown ? (quiz ? shown.quizzes : shown.homework) : [];
  const auto = !quiz && when !== 'Now'; // `date` is then the day it is posted
  const ready = subject && title.trim() && date && (!quiz || (Number(max) >= 1 && Number(max) <= 1000));
  const rules = (!quiz && shown?.rules) || [];

  const reset = () => { setAdding(false); setSubject(null); setTitle(''); setDate(null); setWhen('Now'); setTime('16:00'); setDue('1 day'); };
  const send = async () => {
    const item = { cls, subject, title: title.trim() };
    const ok = await run(() => {
      if (quiz) return staff.addQuiz({ ...item, held_on: date, max: Number(max) });
      if (auto) return staff.addRule({ ...item, post_on: date, at: time, due_days: DUE[due], weekly: when === 'Every week' });
      return staff.addHomework({ ...item, due_on: date });
    });
    if (ok) { reset(); celebrate(quiz ? 'Quiz added' : auto ? 'Automation set' : 'Homework added', cls); }
  };
  const stop = async (rule) => {
    if (await ask('Stop this automation?', rule.title, 'Stop')) run(() => staff.deleteRule(rule.id));
  };

  if (cls === '') return <Screen title="Class work"><Empty text="No class assigned yet. Ask the school office." /></Screen>;

  return (
    <Screen title="Class work">
      <ClassPicker {...choice} setChosen={(c) => { choice.setChosen(c); reset(); }} />
      <Card style={st.row} onPress={() => router.push('/teacher/requests?tab=submissions')}>
        <Icon name="marks" size={28} />
        <T w="m" style={{ flex: 1 }}>Grade submitted work</T>
        <Ionicons name="chevron-forward" size={18} color={C.mute} />
      </Card>
      <Chips items={['Homework', 'Quizzes']} value={tab} onChange={(t) => { setTab(t); reset(); }} />

      {adding ? (
        <Card style={{ gap: 12 }}>
          <Chips items={names} value={subject && SUBJECTS[subject].name} onChange={(n) => setSubject(allowed[names.indexOf(n)])} />
          <TextInput style={input} value={title} onChangeText={setTitle} maxLength={100} placeholder="Title" placeholderTextColor={C.mute} accessibilityLabel="Title" />
          {!quiz && (
            <>
              <T s={12} c={C.mute}>Post</T>
              <Chips items={WHEN} value={when} onChange={(w) => { setWhen(w); setDate(null); }} />
            </>
          )}
          <T s={12} c={C.mute}>{quiz ? 'Quiz date' : !auto ? 'Due date' : when === 'Later' ? 'Post on' : 'First post on, then the same day each week'}</T>
          <Days from={quiz ? -7 : 0} to={21} value={date} onChange={setDate} />
          {auto && (
            <>
              <T s={12} c={C.mute}>Post at</T>
              <Chips items={TIMES} value={time} onChange={setTime} />
              <T s={12} c={C.mute}>Due after posting</T>
              <Chips items={Object.keys(DUE)} value={due} onChange={setDue} />
            </>
          )}
          {quiz && (
            <View style={st.row}>
              <T s={14} style={{ flex: 1 }}>Maximum score</T>
              <TextInput style={[input, { width: 90, textAlign: 'center' }]} value={max} onChangeText={(v) => setMax(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} accessibilityLabel="Maximum score" />
            </View>
          )}
          <Button icon="paper-plane-outline" title={auto ? 'Set automation' : `Send to ${cls}`} disabled={!ready || busy} onPress={send} />
          <Soft title="Cancel" onPress={reset} />
        </Card>
      ) : (
        <Button icon="add" title={quiz ? 'New quiz' : 'New homework'} disabled={!cls} onPress={() => setAdding(true)} />
      )}

      {rules.length > 0 && <Section title="Automations" />}
      {rules.map((r) => (
        <Card key={r.id} style={st.row}>
          <Badge subject={r.subject} />
          <View style={{ flex: 1 }}>
            <T w="m">{r.title}</T>
            <T s={12} c={C.mute}>{`${r.weekly ? 'Every week, next' : 'Posts'} ${niceDay(r.next_on)} at ${r.at}`}</T>
          </View>
          <Soft title="Stop" color={C.bad} disabled={busy} onPress={() => stop(r)} />
        </Card>
      ))}

      <Section title={quiz ? 'Quizzes' : 'Given'} />
      <Loading data={shown} error={error} onRetry={load} />
      {list.map((x) => (
        <Card key={x.id} style={st.row}
          onPress={quiz ? () => router.push({ pathname: '/teacher/scores', params: { id: x.id, title: x.title, max: x.max } }) : undefined}>
          <Badge subject={x.subject} />
          <View style={{ flex: 1 }}>
            <T w="m">{x.title}</T>
            <T s={12} c={C.mute}>{quiz ? `${niceDay(x.held_on)} · out of ${x.max} · ${x.scored} scored` : `Due ${niceDay(x.due_on)}`}</T>
          </View>
          {quiz && <T s={13} w="m" c={C.primary}>Scores</T>}
        </Card>
      ))}
      {shown && !list.length && <Empty text={quiz ? 'No quizzes yet.' : 'No homework yet.'} />}
    </Screen>
  );
}
