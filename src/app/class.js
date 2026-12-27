import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Chips, st } from '../ui/kit';
import { C, SUBJECTS } from '../ui/theme';
import Ring from '../ui/Ring';
import SubjectArt from '../ui/SubjectArt';
import { useStore } from '../store';

const Empty = ({ text }) => <Card><T c={C.mute}>{text}</T></Card>;
const Initials = ({ name, color, tint }) => (
  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
    <T s={13} w="b" c={color}>{name.replace(/^(Mr|Mrs|Ms)\.? /, '').split(' ').map((w) => w[0]).join('').slice(0, 2)}</T>
  </View>
);

export default function ClassDetail() {
  const { id, tab: first } = useLocalSearchParams();
  const { classes, assignments, quizzes, classmates, profile } = useStore();
  const [tab, setTab] = useState(first ?? 'Homework');
  const c = classes.find((x) => x.id === id);
  const s = SUBJECTS[id];
  if (!c || !s) return <Screen title="Class" back><Empty text="This class is not available." /></Screen>;

  const work = assignments.filter((a) => a.subject === id);
  const tests = quizzes.filter((q) => q.subject === id);
  const scored = tests.filter((q) => q.score != null);
  const average = scored.length ? Math.round((scored.reduce((n, q) => n + q.score / q.max, 0) / scored.length) * 100) : null;

  return (
    <Screen title={s.name} back>
      <Card style={{ backgroundColor: s.tint, alignItems: 'center', gap: 4 }}>
        <SubjectArt subject={id} size={120} />
        <T s={13} c={C.mute}>{`${profile.cls} · ${c.room}`}</T>
        {!!c.topic && <T w="b" style={{ textAlign: 'center' }}>{`Now: ${c.topic}`}</T>}
      </Card>

      <Card style={st.row}>
        <Initials name={c.teacher} color={s.color} tint={s.tint} />
        <View style={{ flex: 1 }}>
          <T w="m">{c.teacher}</T>
          <T s={12} c={C.mute}>Subject teacher</T>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[[c.done / c.total, `${c.done}/${c.total}`, 'Chapters'],
          [work.length ? work.filter((a) => a.done).length / work.length : 0, `${work.filter((a) => a.done).length}/${work.length}`, 'Homework'],
          [(average ?? 0) / 100, average == null ? '-' : `${average}%`, 'Quiz average']].map(([value, text, label]) => (
          <Card key={label} style={{ flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: 4 }}>
            <Ring value={value} size={60} width={6} color={s.color} label={`${label} ${text}`}><T s={12} w="b">{text}</T></Ring>
            <T s={11} c={C.mute}>{label}</T>
          </Card>
        ))}
      </View>

      <Chips items={['Homework', 'Quizzes', 'Classmates']} value={tab} onChange={setTab} />

      {tab === 'Homework' && (work.length ? work.map((a) => (
        <Card key={a.id} style={st.row} onPress={() => router.push(`/assignments?focus=${a.id}`)}>
          <Ionicons name={a.done ? 'checkmark-circle' : 'cloud-upload-outline'} size={26} color={a.done ? C.good : s.color} />
          <View style={{ flex: 1 }}>
            <T w="m">{a.title}</T>
            <T s={12} c={!a.done && a.due === 'Today' ? C.bad : C.mute}>{a.done ? 'Submitted' : `Due ${a.due}`}</T>
          </View>
          {a.grade ? <T s={18} w="b" c={C.good}>{a.grade}</T> : <Ionicons name="chevron-forward" size={18} color={C.mute} />}
        </Card>
      )) : <Empty text="No homework." />)}

      {tab === 'Quizzes' && (tests.length ? tests.map((q) => (
        <Card key={q.id} style={st.row}>
          <Ionicons name={q.score == null ? 'time-outline' : 'trophy-outline'} size={26} color={s.color} />
          <View style={{ flex: 1 }}>
            <T w="m">{q.title}</T>
            <T s={12} c={C.mute}>{q.date}</T>
          </View>
          <T w="b" c={q.score == null ? C.mute : C.good}>{q.score == null ? `${q.max} marks` : `${q.score}/${q.max}`}</T>
        </Card>
      )) : <Empty text="No quizzes yet." />)}

      {tab === 'Classmates' && (classmates.length ? classmates.map((m) => (
        <Card key={`${m.roll}${m.name}`} style={[st.row, { padding: 12 }]}>
          <Initials name={m.name} color={s.color} tint={s.tint} />
          <T w="m" style={{ flex: 1 }}>{m.me ? `${m.name} (you)` : m.name}</T>
          <T s={12} c={C.mute}>{`Roll ${m.roll}`}</T>
        </Card>
      )) : <Empty text="No classmates listed." />)}
    </Screen>
  );
}
