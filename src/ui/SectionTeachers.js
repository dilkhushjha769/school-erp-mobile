// The class in-charge, then who teaches each subject.
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, T, Badge, Chips, st } from './kit';
import { C, SUBJECTS } from './theme';
import { Soft } from './teacher';
import { Appear } from './motion';
import TeacherPick from './TeacherPick';
import { office } from '../adminData';
import { subjectsFor } from '../academics';

export default function SectionTeachers({ cls, grade, data, run }) {
  const [open, setOpen] = useState(null);
  const [more, setMore] = useState(false);
  const [extra, setExtra] = useState([]);
  const { teachers, detail, info } = data;
  const name = (id) => teachers.find((t) => t.id === id)?.name;
  const chosen = Object.fromEntries(detail.subjects.map((s) => [s.subject, s.teacher_id]));
  const subjects = [...new Set([...subjectsFor(grade), ...Object.keys(chosen), ...extra])];
  const rest = Object.keys(SUBJECTS).filter((s) => s !== 'brk' && !subjects.includes(s));

  if (!teachers.length) {
    return <Soft title="Add a teacher first" onPress={() => router.push({ pathname: '/admin/person', params: { kind: 'teacher' } })} />;
  }
  const row = (key, icon, title, teacher, pick) => (
    <Card key={key} style={{ gap: 10, padding: 12 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === key }} style={st.row} onPress={() => setOpen(open === key ? null : key)}>
        {icon}
        <View style={{ flex: 1 }}>
          <T w="m" s={14}>{title}</T>
          <T s={12} c={teacher ? C.mute : C.warn} numberOfLines={1}>{teacher ?? 'Choose teacher'}</T>
        </View>
        <Ionicons name={open === key ? 'chevron-up' : 'chevron-down'} size={18} color={C.mute} />
      </Pressable>
      {open === key && <Appear>{pick}</Appear>}
    </Card>
  );
  const save = (job) => async (id) => { if (await run(() => job(id))) setOpen(null); };

  return (
    <View style={{ gap: 10 }}>
      {row('incharge', <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: C.bus, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="ribbon" size={22} color={C.ink} /></View>,
        'Class in-charge', info?.teacher, <TeacherPick teachers={teachers} value={info?.teacher_id} onChange={save((id) => office.setTeacher(cls, id))} />)}
      <T s={15} w="b">Subject teachers</T>
      {subjects.map((s) => row(s, <Badge subject={s} size={40} />, SUBJECTS[s].name, name(chosen[s]),
        <TeacherPick teachers={teachers} value={chosen[s]} onChange={save((id) => office.setSubject(cls, s, id))} />))}
      {more
        ? <Chips items={rest.map((s) => SUBJECTS[s].name)} value={null} onChange={(n) => { setExtra([...extra, rest.find((s) => SUBJECTS[s].name === n)]); setMore(false); }} />
        : rest.length > 0 && <Soft title="Add subject" onPress={() => setMore(true)} />}
    </View>
  );
}
