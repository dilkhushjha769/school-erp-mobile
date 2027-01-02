// The week of one section. Tap a period, tap a subject; its teacher comes with it. Then save.
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, T, Badge, Button, Check, st } from './kit';
import { C, SUBJECTS } from './theme';
import { Soft, input } from './teacher';
import { Appear } from './motion';
import { DayTabs } from './timetableKit';
import SchoolArt from './schoolArt';
import TeacherPick from './TeacherPick';
import { office } from '../adminData';
import { DAYS, bell, subjectsFor } from '../academics';

const LUNCH = { subject: 'brk', teacher_id: null, room: '' };

// The saved day laid on the school's bell times. Periods at other times are kept.
function slotsFor(saved, school) {
  const slots = bell(school).map((s) => {
    const had = saved.find((p) => p.start === s.start && p.end === s.end);
    return { ...s, ...(had ?? (s.lunch ? LUNCH : null)), saved: !!had };
  });
  const odd = saved.filter((p) => !slots.some((s) => s.start === p.start && s.end === p.end));
  // An old period wins over an empty slot it overlaps.
  return [...slots.filter((s) => s.saved || !odd.some((p) => p.start < s.end && s.start < p.end)), ...odd]
    .sort((a, b) => a.start.localeCompare(b.start));
}

export default function SectionTimetable({ cls, grade, data, run, busy }) {
  const { detail, school, teachers } = data;
  const [day, setDay] = useState(1);
  const [draft, setDraft] = useState(null); // edited slots of the day, null when unchanged
  const [open, setOpen] = useState(null);
  const [week, setWeek] = useState(false);
  const slots = draft ?? slotsFor(detail.timetable.filter((p) => p.day === day), school);
  const teacherOf = (subject) => detail.subjects.find((s) => s.subject === subject)?.teacher_id ?? null;
  const subjects = [...new Set([...subjectsFor(grade), ...detail.subjects.map((s) => s.subject)])];

  const change = (start, patch) => setDraft(slots.map((s) => (s.start === start ? { ...s, ...patch } : s)));
  const choose = (slot, subject) => {
    change(slot.start, { subject, teacher_id: teacherOf(subject) });
    const next = slots.slice(slots.indexOf(slot) + 1).find((s) => !s.subject);
    // Jump to the next empty period, so a day fills with one tap each.
    setOpen(subject && next ? next.start : null);
  };
  const save = async () => {
    const periods = slots.filter((s) => s.subject).map(({ start, end, subject, teacher_id, room }) => ({ start, end, subject, teacher_id: teacher_id ?? null, room: room ?? '' }));
    if (await run(() => office.saveTimetable({ cls, days: week ? DAYS.map((_, i) => i + 1) : [day], periods }))) { setDraft(null); setOpen(null); setWeek(false); }
  };

  return (
    <View style={{ gap: 10 }}>
      <DayTabs value={day} onChange={(d) => { setDay(d); setDraft(null); setOpen(null); }} />
      {!detail.timetable.length && !draft && (
        <View style={{ alignItems: 'center', gap: 4 }}>
          <SchoolArt name="clock" width={130} />
          <T s={13} c={C.mute}>Tap a period to fill it</T>
        </View>
      )}
      {slots.map((s) => {
        const on = open === s.start;
        const teacher = teachers.find((t) => t.id === s.teacher_id)?.name;
        return (
          <View key={s.start} style={st.row}>
            <View style={{ width: 44 }}>
              <T s={13} w="m">{s.start}</T>
              <T s={11} c={C.mute}>{s.end}</T>
            </View>
            <Card style={{ flex: 1, padding: 10, gap: 10, borderWidth: 2, backgroundColor: s.subject ? SUBJECTS[s.subject].tint : C.card, borderColor: on ? C.primary : 'transparent' }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={`${s.start}, ${s.subject ? SUBJECTS[s.subject].name : 'empty'}`}
                style={st.row} onPress={() => setOpen(on ? null : s.start)}>
                {s.subject ? <Badge subject={s.subject} size={38} /> : (
                  <View style={{ width: 38, height: 38, borderRadius: 12, borderWidth: 2, borderStyle: 'dashed', borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="add" size={18} color={C.mute} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <T s={14} w="m" c={s.subject ? C.ink : C.mute}>{s.subject ? (s.subject === 'brk' ? 'Break' : SUBJECTS[s.subject].name) : s.no ? `Period ${s.no}` : 'Free'}</T>
                  {!!s.subject && s.subject !== 'brk' && <T s={11} c={teacher ? C.mute : C.warn} numberOfLines={1}>{[teacher ?? 'No teacher', /^\d/.test(s.room) ? `Room ${s.room}` : s.room].filter(Boolean).join(' · ')}</T>}
                </View>
              </Pressable>
              {on && (
                <Appear style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, backgroundColor: C.card, borderRadius: 16, paddingVertical: 10 }}>
                    {[...subjects, 'brk', undefined].map((k) => (
                      <Pressable key={k ?? 'empty'} accessibilityRole="button" accessibilityLabel={k ? SUBJECTS[k].name : 'Empty'} accessibilityState={{ selected: s.subject === k }}
                        onPress={() => choose(s, k)} style={{ width: '25%', alignItems: 'center', gap: 4 }}>
                        <View style={{ padding: 2, borderRadius: 18, borderWidth: 2, borderColor: s.subject === k ? C.primary : 'transparent' }}>
                          {k ? <Badge subject={k} size={40} /> : <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={20} color={C.mute} /></View>}
                        </View>
                        <T s={10} w="m" numberOfLines={1}>{k ? SUBJECTS[k].name.split(' ')[0] : 'Empty'}</T>
                      </Pressable>
                    ))}
                  </View>
                  {s.subject && s.subject !== 'brk' && teachers.length > 0 && (
                    <>
                      <T s={12} c={C.mute}>Teacher</T>
                      <TeacherPick teachers={teachers} value={s.teacher_id} onChange={(id) => change(s.start, { teacher_id: id })} />
                      <TextInput style={input} placeholder="Room (optional)" accessibilityLabel="Room" placeholderTextColor={C.mute} value={s.room ?? ''} maxLength={30} onChangeText={(room) => change(s.start, { room })} />
                    </>
                  )}
                </Appear>
              )}
            </Card>
          </View>
        );
      })}
      <Pressable style={[st.row, { justifyContent: 'center' }]} onPress={() => setWeek(!week)}>
        <Check on={week} label="Use for all days, Monday to Saturday" onPress={() => setWeek(!week)} />
        <T s={13} w="m">Same for Mon to Sat</T>
      </Pressable>
      <Button icon="checkmark" title={busy ? 'Saving…' : week ? 'Save whole week' : `Save ${DAYS[day - 1]}`} disabled={busy || (!draft && !week)} onPress={save} />
      <Soft title="Change period timings" onPress={() => router.push('/admin/school')} />
    </View>
  );
}
