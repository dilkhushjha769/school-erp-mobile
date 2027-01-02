// Class 1 to 12. Tap one to see its sections.
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, T, st } from '../../../ui/kit';
import { C } from '../../../ui/theme';
import { Loading, useLoad } from '../../../ui/teacher';
import { Appear } from '../../../ui/motion';
import SchoolArt from '../../../ui/schoolArt';
import { office } from '../../../adminData';
import { GRADES, gradeOf } from '../../../academics';

// Primary, middle, secondary, senior secondary: the stages of an Indian school.
const STAGES = [['Primary', 1, 5, '#13875F'], ['Middle', 6, 8, '#3546D0'], ['Secondary', 9, 10, '#C23A78'], ['Senior secondary', 11, 12, '#7A45C4']];

export default function Classes() {
  const job = useCallback(() => office.overview(), []);
  const { data, error, load } = useLoad(job);
  const classes = data?.classes ?? [];
  const others = classes.filter((c) => !GRADES.includes(gradeOf(c.cls)));
  const total = classes.reduce((n, c) => n + c.students, 0);

  return (
    <Screen title="Classes">
      <Loading data={data} error={error} onRetry={load} />
      {data && (
        <Card style={[st.row, { backgroundColor: C.ink }]}>
          <View style={{ flex: 1 }}>
            <T s={34} w="b" c="#fff">{total}</T>
            <T s={12} c="#C5CAE8">{`students · ${classes.length} sections`}</T>
          </View>
          <SchoolArt name="school" width={130} />
        </Card>
      )}
      {data && STAGES.map(([stage, from, to, color], s) => (
        <Appear key={stage} delay={s * 50} style={{ gap: 8 }}>
          <T s={13} w="b" c={C.mute}>{stage}</T>
          <View style={styles.grid}>
            {GRADES.slice(from - 1, to).map((g) => {
              const sections = classes.filter((c) => gradeOf(c.cls) === g);
              const students = sections.reduce((n, c) => n + c.students, 0);
              return (
                <Pressable key={g} accessibilityRole="button" accessibilityLabel={`Class ${g}, ${students} students, ${sections.length} sections`}
                  onPress={() => router.push({ pathname: '/admin/grade', params: { n: String(g) } })}
                  style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.95 }] }]}>
                  <View style={[styles.no, { backgroundColor: color }]}><T s={20} w="b" c="#fff">{g}</T></View>
                  <T s={13} w="b">{students}</T>
                  <T s={10} c={C.mute}>{sections.map((c) => c.cls.split(' ')[2] ?? 'A').join(' ') || 'No section'}</T>
                </Pressable>
              );
            })}
          </View>
        </Appear>
      ))}
      {others.map((c) => (
        <Card key={c.cls} style={st.row} onPress={() => router.push({ pathname: '/admin/section', params: { cls: c.cls } })}>
          <T w="b" style={{ flex: 1 }}>{c.cls}</T>
          <T s={13} c={C.mute}>{`${c.students} students`}</T>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '31%', flexGrow: 1, maxWidth: '32%', backgroundColor: C.card, borderRadius: 20, paddingVertical: 12, alignItems: 'center', gap: 2 },
  no: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
