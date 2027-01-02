// The sections of one class. Section A is there from the start; the office adds more.
import { useCallback } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, useLoad } from '../../ui/teacher';
import { Appear } from '../../ui/motion';
import SchoolArt from '../../ui/schoolArt';
import { ask } from '../../ui/pick';
import { office } from '../../adminData';
import { gradeOf, nextSection, sectionOf } from '../../academics';

export default function Grade() {
  const { n } = useLocalSearchParams();
  const grade = Number(n);
  const job = useCallback(() => office.overview(), []);
  const { data, error, load, run, busy } = useLoad(job);
  const sections = (data?.classes ?? []).filter((c) => gradeOf(c.cls) === grade);
  const next = nextSection(sections.map((c) => c.cls));

  const remove = async (cls) => {
    if (await ask(`Remove ${cls}?`, 'Its teachers and timetable are removed too.', 'Remove')) run(() => office.removeClass(cls));
  };

  return (
    <Screen title={`Class ${grade}`} back>
      <SchoolArt name="books" width={140} />
      <Loading data={data} error={error} onRetry={load} />
      {sections.map((c, i) => (
        <Appear key={c.cls} delay={i * 40}>
          <Card style={st.row} onPress={() => router.push({ pathname: '/admin/section', params: { cls: c.cls } })}>
            <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
              <T s={22} w="b" c={C.primary}>{sectionOf(c.cls)}</T>
            </View>
            <View style={{ flex: 1 }}>
              <T w="b" s={16}>{`${c.students} students`}</T>
              <T s={12} c={c.teacher ? C.mute : C.warn} numberOfLines={1}>{c.teacher ?? 'No class teacher'}</T>
            </View>
            {!c.students && sections.length > 1 && (
              <Ionicons name="trash-outline" size={20} color={C.bad} accessibilityRole="button" accessibilityLabel={`Remove ${c.cls}`} onPress={(e) => { e.stopPropagation?.(); remove(c.cls); }} />
            )}
            <Ionicons name="chevron-forward" size={18} color={C.mute} />
          </Card>
        </Appear>
      ))}
      {data && next && <Button icon="add" title={`Add section ${next}`} disabled={busy} onPress={() => run(() => office.addClass(`Class ${grade} ${next}`))} />}
    </Screen>
  );
}
