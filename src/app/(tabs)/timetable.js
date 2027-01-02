import { useState } from 'react';
import { Screen, Card, T, Button } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import { DayTabs, PeriodCard } from '../../ui/timetableKit';
import { clock } from '../../ui/teacherSchedule';
import { useStore } from '../../store';
import { useMyTimetable } from '../../academics';
import { savePdf } from '../../ui/pdf';
import { timetableHtml } from '../../ui/documentsHtml';

export default function Timetable() {
  const { profile } = useStore();
  const rows = useMyTimetable();
  const now = clock();
  const [day, setDay] = useState(now.day <= 6 ? now.day : 1);
  const time = `${String(Math.floor(now.minutes / 60)).padStart(2, '0')}:${String(now.minutes % 60).padStart(2, '0')}`;
  const periods = rows.filter((p) => p.day === day);
  return (
    <Screen title="Timetable">
      <DayTabs value={day} today={now.day} onChange={setDay} />
      {periods.map((p, i) => (
        <PeriodCard key={`${day}-${p.start}`} index={i} first={i === 0} last={i === periods.length - 1} period={p} minutes={now.minutes}
          title={p.subject === 'brk' ? 'Break' : SUBJECTS[p.subject].name}
          note={[p.teacher, /^\d/.test(p.room) ? `Room ${p.room}` : p.room].filter(Boolean).join(' · ')}
          running={day === now.day && time >= p.start && time < p.end} />
      ))}
      {!periods.length && <Card><T c={C.mute}>No classes on this day.</T></Card>}
      {rows.length > 0 && <Button icon="download-outline" title="Download PDF" onPress={() => savePdf(timetableHtml(profile.cls, rows), 'Class timetable', true)} />}
    </Screen>
  );
}
