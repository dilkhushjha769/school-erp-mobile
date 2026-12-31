import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Icon from '../../../ui/Icon';
import { Screen, Card, T, Chips, Button, Badge, Section, st } from '../../../ui/kit';
import { C, SUBJECTS } from '../../../ui/theme';
import { useLoad, Loading, Empty, Soft, ClassPicker, useClassChoice, niceDay } from '../../../ui/teacher';
import { staff } from '../../../staff';
import { ask } from '../../../ui/pick';
import { useStore } from '../../../store';
import sendWork from '../../../ui/sendWork';
import WorkForm from '../../../ui/WorkForm';
import openHomework from '../../../ui/openHomework';
import { niceTime } from '../../../ui/ClockPicker';

const IDS = Object.keys(SUBJECTS).filter((id) => id !== 'brk');

export default function ClassWork() {
  const choice = useClassChoice({ all: true });
  const { cls, current } = choice;
  // In a class I only teach, only my subjects can be chosen.
  const allowed = choice.admin || current?.incharge !== false ? IDS : IDS.filter((id) => current.subjects.includes(id));
  const { celebrate } = useStore();
  const [tab, setTab] = useState('Homework');
  const [adding, setAdding] = useState(false);
  const job = useCallback(async () => (cls ? { cls, ...(await staff.work(cls)) } : null), [cls]);
  const { data, error, busy, load, run } = useLoad(job);
  const quiz = tab === 'Quizzes';
  const shown = data?.cls === cls ? data : null; // never show another class's list
  const list = shown ? (quiz ? shown.quizzes : shown.homework) : [];
  const rules = (!quiz && shown?.rules) || [];

  const send = async (item, auto, chosen) => {
    let sent = [cls];
    const ok = await run(async () => { if (quiz) await staff.addQuiz(item); else sent = await sendWork(item, auto, chosen); });
    if (ok) { setAdding(false); celebrate(quiz ? 'Quiz added' : auto ? 'Automation set' : 'Homework added', sent.join(', ')); }
  };
  const batches = (choice.list ?? []).map((c) => ({ cls: c.cls, subjects: choice.admin || c.incharge !== false ? IDS : c.subjects ?? [] }));
  const stop = async (rule) => {
    if (await ask('Stop this automation?', rule.title, 'Stop')) run(() => staff.deleteRule(rule.id));
  };

  if (cls === '') return <Screen title="Class work"><Empty text="No class assigned yet. Ask the school office." /></Screen>;

  return (
    <Screen title="Class work">
      <ClassPicker {...choice} setChosen={(c) => { choice.setChosen(c); setAdding(false); }} />
      <Card style={st.row} onPress={() => router.push('/teacher/requests?tab=submissions')}>
        <Icon name="marks" size={28} />
        <T w="m" style={{ flex: 1 }}>Grade submitted work</T>
        <Ionicons name="chevron-forward" size={18} color={C.mute} />
      </Card>
      <Chips items={['Homework', 'Quizzes']} value={tab} onChange={(t) => { setTab(t); setAdding(false); }} />

      <Button icon="add" title={quiz ? 'New quiz' : 'New homework'} disabled={!cls} onPress={() => setAdding(true)} />
      {adding && <WorkForm quiz={quiz} cls={cls} subjects={quiz ? allowed : IDS} batches={quiz ? undefined : batches} busy={busy} onSend={send} onClose={() => setAdding(false)} />}

      {rules.length > 0 && <Section title="Automations" />}
      {rules.map((r) => (
        <Card key={r.id} style={st.row}>
          <Badge subject={r.subject} />
          <View style={{ flex: 1 }}>
            <T w="m">{r.title}</T>
            <T s={12} c={C.mute}>{`${r.weekly ? 'Every week, next' : 'Posts'} ${niceDay(r.next_on)} at ${niceTime(r.at)}`}</T>
            {r.file_name && <T s={12} c={C.mute} numberOfLines={1}>{`File: ${r.file_name}`}</T>}
          </View>
          <Soft title="Stop" color={C.bad} disabled={busy} onPress={() => stop(r)} />
        </Card>
      ))}

      <Section title={quiz ? 'Quizzes' : 'Given'} />
      <Loading data={shown} error={error} onRetry={load} />
      {list.map((x) => (
        <Card key={x.id} style={st.row}
          onPress={quiz ? () => router.push({ pathname: '/teacher/scores', params: { id: x.id, title: x.title, max: x.max } })
            : x.file_name ? () => openHomework(x) : undefined}>
          <Badge subject={x.subject} />
          <View style={{ flex: 1 }}>
            <T w="m">{x.title}</T>
            <T s={12} c={C.mute}>{quiz ? `${niceDay(x.held_on)} · out of ${x.max} · ${x.scored} scored` : `Due ${niceDay(x.due_on)}`}</T>
            {x.file_name && <T s={12} c={C.primary} numberOfLines={1}>{x.file_name}</T>}
          </View>
          {quiz && <T s={13} w="m" c={C.primary}>Scores</T>}
        </Card>
      ))}
      {shown && !list.length && <Empty text={quiz ? 'No quizzes yet.' : 'No homework yet.'} />}
    </Screen>
  );
}
