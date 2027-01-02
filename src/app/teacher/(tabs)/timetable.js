import { useState } from 'react';
import { router } from 'expo-router';
import { Screen } from '../../../ui/kit';
import { SUBJECTS } from '../../../ui/theme';
import { Loading, Empty, useLoad } from '../../../ui/teacher';
import { DayTabs, PeriodCard } from '../../../ui/timetableKit';
import { clock, toMins } from '../../../ui/teacherSchedule';
import { staff } from '../../../staff';

export default function TeacherTimetable() {
  const now = clock();
  const [day, setDay] = useState(now.day <= 6 ? now.day : 1);
  const { data, error, load } = useLoad(staff.timetable);
  const periods = (data ?? []).filter((p) => p.day === day);
  const next = day === now.day ? periods.find((p) => p.subject !== 'brk' && toMins(p.start) > now.minutes) : null;

  return (
    <Screen title="Timetable">
      <DayTabs value={day} today={now.day} onChange={setDay} />
      <Loading data={data} error={error} onRetry={load} />
      {periods.map((p, i) => {
        const isBreak = p.subject === 'brk';
        return (
          <PeriodCard key={`${day}-${p.start}`} index={i} first={i === 0} last={i === periods.length - 1} period={p} minutes={now.minutes}
            title={isBreak ? 'Break' : p.cls}
            note={[!isBreak && SUBJECTS[p.subject].name, /^\d/.test(p.room) ? `Room ${p.room}` : p.room].filter(Boolean).join(' · ')}
            running={day === now.day && now.minutes >= toMins(p.start) && now.minutes < toMins(p.end)} next={p === next}
            onPress={isBreak ? undefined : () => router.push({ pathname: '/teacher/attendance', params: { cls: p.cls } })} />
        );
      })}
      {data && !periods.length && <Empty text="No classes on this day." />}
    </Screen>
  );
}
