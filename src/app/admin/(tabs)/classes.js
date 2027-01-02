// Class 1 to 12. Tap one to see its sections.
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, T, st } from '../../../ui/kit';
import { C } from '../../../ui/theme';
import { Loading, useLoad } from '../../../ui/teacher';
import { Appear } from '../../../ui/motion';
import { Ionicons } from '@expo/vector-icons';
import SchoolArt from '../../../ui/schoolArt';
import GradeArt, { GRADE_LOOK } from '../../../ui/gradeArt';
import { office } from '../../../adminData';
import { GRADES, gradeOf, sectionOf } from '../../../academics';

// Primary, middle, secondary, senior secondary: the stages of an Indian school. [name, from, to, colour]
const STAGES = [['Primary', 1, 5, '#13875F'], ['Middle', 6, 8, '#B86E00'], ['Secondary', 9, 10, '#C23A78'], ['Senior secondary', 11, 12, '#7A45C4']];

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
            <T s={12} c="#BFD8D2">{`students · ${classes.length} sections`}</T>
          </View>
          <SchoolArt name="school" width={130} />
        </Card>
      )}
      {data && STAGES.map(([stage, from, to, color], n) => (
        <Appear key={stage} delay={n * 50} style={{ gap: 10 }}>
          <View style={st.row}>
            <View style={{ width: 4, height: 16, borderRadius: 2, backgroundColor: color }} />
            <T s={15} w="b" style={{ flex: 1 }}>{stage}</T>
            <T s={12} c={C.mute}>{`Class ${from} – ${to}`}</T>
          </View>
          <View style={styles.grid}>
            {GRADES.slice(from - 1, to).map((g) => {
              const sections = classes.filter((c) => gradeOf(c.cls) === g);
              const students = sections.reduce((sum, c) => sum + c.students, 0);
              const [shade, wash] = GRADE_LOOK[g - 1];
              return (
                <Pressable key={g} accessibilityRole="button" accessibilityLabel={`Class ${g}, ${students} students, ${sections.length} sections`}
                  onPress={() => router.push({ pathname: '/admin/grade', params: { n: String(g) } })}
                  style={({ pressed }) => [styles.tile, pressed && { transform: [{ scale: 0.96 }] }]}>
                  <View style={[styles.cover, { backgroundColor: wash }]}><GradeArt grade={g} /></View>
                  <View style={{ padding: 12, gap: 8 }}>
                    <T s={16} w="b">{`Class ${g}`}</T>
                    <View style={styles.sections}>
                      {sections.map((c) => (
                        <View key={c.cls} style={[styles.section, { backgroundColor: wash }]}><T s={11} w="b" c={shade}>{sectionOf(c.cls)}</T></View>
                      ))}
                      {!sections.length && <T s={11} c={C.warn}>No section</T>}
                    </View>
                    <View style={styles.count}>
                      <Ionicons name="people" size={14} color={C.mute} />
                      <T s={12} c={C.mute}>{`${students} students`}</T>
                    </View>
                  </View>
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
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { width: '48.2%', backgroundColor: C.card, borderRadius: 22, overflow: 'hidden' },
  cover: { height: 78, alignItems: 'center', justifyContent: 'center' },
  sections: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, minHeight: 22 },
  section: { minWidth: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
