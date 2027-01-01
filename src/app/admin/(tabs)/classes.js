// Classes, how many study in each, and who is in charge.
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips, st } from '../../../ui/kit';
import { C } from '../../../ui/theme';
import { Loading, Soft, useLoad } from '../../../ui/teacher';
import { Add, Field } from '../../../ui/adminKit';
import { Scene } from '../../../ui/adminArt';
import { ask } from '../../../ui/pick';
import { office } from '../../../adminData';

const COLORS = ['#3546D0', '#13875F', '#C23A78', '#B86E00', '#0E7C99', '#7A45C4'];

export default function Classes() {
  const job = useCallback(async () => {
    const [overview, teachers] = await Promise.all([office.overview(), office.people('teacher')]);
    return { classes: overview.classes, teachers };
  }, []);
  const { data, error, load, run, busy } = useLoad(job);
  const [open, setOpen] = useState(null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');

  const add = async () => {
    if (await run(() => office.addClass(name.trim()))) { setName(''); setAdding(false); }
  };
  const remove = async (cls) => {
    if (await ask(`Remove ${cls}?`, 'Only an empty class can be removed.', 'Remove')) run(() => office.removeClass(cls));
  };

  return (
    <Screen title="Classes" right={<Add label="Add class" onPress={() => setAdding(!adding)} />}>
      {adding && (
        <Card style={{ gap: 10, backgroundColor: C.soft }}>
          <Field label="Class name" placeholder="Class 6 A" value={name} onChangeText={setName} autoFocus maxLength={30} onSubmitEditing={() => name.trim() && add()} />
          <Button title="Add" disabled={!name.trim() || busy} onPress={add} />
        </Card>
      )}
      <Loading data={data} error={error} onRetry={load} />
      {data?.classes.map((c, i) => {
        const on = open === c.cls;
        const color = COLORS[i % COLORS.length];
        const byName = data.teachers.map((t) => t.name);
        // Two teachers may share a name, so the ID is added when needed.
        const label = (t) => (byName.filter((n) => n === t.name).length > 1 ? `${t.name} · ${t.emp_id}` : t.name);
        const current = data.teachers.find((t) => t.id === c.teacher_id);
        return (
          <Card key={c.cls} style={{ gap: 12 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} style={st.row} onPress={() => setOpen(on ? null : c.cls)}>
              <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
                <T s={18} w="b" c="#fff">{c.students}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T w="b" s={16}>{c.cls}</T>
                <T s={12} c={c.teacher ? C.mute : C.warn} numberOfLines={1}>{c.teacher ?? 'No class teacher'}</T>
              </View>
              <Ionicons name={on ? 'chevron-up' : 'chevron-down'} size={18} color={C.mute} />
            </Pressable>
            {on && (
              <>
                <T s={12} c={C.mute}>Class teacher</T>
                {data.teachers.length
                  ? <Chips items={['None', ...data.teachers.map(label)]} value={current ? label(current) : 'None'}
                      onChange={(v) => run(() => office.setTeacher(c.cls, data.teachers.find((t) => label(t) === v)?.id ?? null))} />
                  : <Soft title="Add a teacher" onPress={() => router.push({ pathname: '/admin/person', params: { kind: 'teacher' } })} />}
                <View style={st.row}>
                  <Soft title="Students" onPress={() => router.push({ pathname: '/admin/students', params: { cls: c.cls } })} style={{ flex: 1 }} />
                  <Soft title="Add student" onPress={() => router.push({ pathname: '/admin/person', params: { kind: 'student', cls: c.cls } })} style={{ flex: 1 }} />
                  {!c.students && <Soft title="Remove" color={C.bad} onPress={() => remove(c.cls)} />}
                </View>
              </>
            )}
          </Card>
        );
      })}
      {data && !data.classes.length && <View style={{ alignItems: 'center', gap: 8 }}><Scene name="students" width={190} /><T c={C.mute}>Tap + to add a class</T></View>}
    </Screen>
  );
}
