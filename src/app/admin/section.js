// One section: its students, its teachers and its timetable.
import { useCallback, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Tiles } from '../../ui/kit';
import { Loading, useLoad } from '../../ui/teacher';
import { office } from '../../adminData';
import { gradeOf } from '../../academics';
import Students from '../../ui/SectionStudents';
import Teachers from '../../ui/SectionTeachers';
import Timetable from '../../ui/SectionTimetable';

const TABS = [['Students', 'school-outline'], ['Teachers', 'people-outline'], ['Timetable', 'time-outline']];

export default function Section() {
  const { cls, tab: asked } = useLocalSearchParams();
  const [tab, setTab] = useState(asked ?? 'Students');
  const job = useCallback(async () => {
    const [overview, students, teachers, detail, school] = await Promise.all([
      office.overview(), office.people('student'), office.people('teacher'), office.classDetail(cls), office.school()]);
    return { info: overview.classes.find((c) => c.cls === cls), students, teachers, detail, school };
  }, [cls]);
  const { data, error, load, run, busy } = useLoad(job);
  const props = { cls, grade: gradeOf(cls), data, run, busy };

  return (
    <Screen title={cls} back>
      <Tiles items={TABS} value={tab} onChange={setTab} />
      <Loading data={data} error={error} onRetry={load} />
      {data && tab === 'Students' && <Students {...props} />}
      {data && tab === 'Teachers' && <Teachers {...props} />}
      {data && tab === 'Timetable' && <Timetable {...props} />}
    </Screen>
  );
}
