// Substitutes: one line for each open lecture. Tapping it opens the free teachers.
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, T, Button, Chips, st } from './kit';
import { C, SUBJECTS } from './theme';
import { Loading, Soft, useLoad, niceDay } from './teacher';
import { Appear } from './motion';
import { SwapTeachers, Working } from './examArt';
import Avatar from './Avatar';
import Ring from './Ring';
import Sheet from './sheet';
import { WEEK } from './teacherSchedule';
import { dayIso } from './dates';
import { school, schoolToday } from '../examData';

const DOT = { free: '#CDEBDD', busy: '#C9CEDF', cover: C.warn, this: C.primary };

function DateStrip({ value, onChange }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {Array.from({ length: 14 }, (_, i) => {
        const d = schoolToday();
        d.setDate(d.getDate() + i);
        const iso = dayIso(d);
        const on = iso === value;
        return (
          <Pressable key={iso} accessibilityRole="button" accessibilityLabel={niceDay(iso)} accessibilityState={{ selected: on }} onPress={() => onChange(iso)} style={[s.day, on && { backgroundColor: C.ink }]}>
            <T s={11} c={on ? '#C5CAE8' : C.mute}>{WEEK[d.getDay() - 1] ?? 'Sun'}</T>
            <T s={17} w="b" c={on ? '#fff' : C.ink}>{d.getDate()}</T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// The teacher's day at a glance: one block for each period.
const DayBar = ({ day }) => (
  <View accessibilityLabel={`${day.filter((x) => x === 'free').length} other free periods`} style={{ flexDirection: 'row', gap: 3 }}>
    {day.map((k, i) => <View key={i} style={{ width: 16, height: 6, borderRadius: 3, backgroundColor: DOT[k] }} />)}
  </View>
);

export default function CoverTab() {
  const [date, setDate] = useState(() => dayIso(schoolToday()));
  const job = useCallback(() => school.board(date), [date]);
  const { data, error, busy, load, run } = useLoad(job);
  const [open, setOpen] = useState(null);
  const [marking, setMarking] = useState(false);
  const ready = data?.date === date ? data : null;
  const lectures = ready?.lectures ?? [];
  const waiting = lectures.filter((l) => !l.assigned);
  const covered = lectures.length - waiting.length;
  const key = (l) => `${l.absent_id}|${l.start}`;
  const chosen = lectures.find((l) => key(l) === open);

  const give = async (l, substitute_id) => {
    setOpen(null);
    await run(() => school.assign({ date, absent_id: l.absent_id, start: l.start, substitute_id }));
  };
  // One after another: each choice changes who is still free.
  const giveAll = () => run(async () => {
    for (let i = 0; i < 40; i += 1) {
      const board = await school.board(date);
      const next = board.lectures.find((l) => !l.assigned && l.suggestions.length);
      if (!next) return;
      await school.assign({ date, absent_id: next.absent_id, start: next.start, substitute_id: next.suggestions[0].id });
    }
  });

  return (
    <>
      <DateStrip value={date} onChange={setDate} />
      <Loading data={ready} error={error} onRetry={load} />

      {lectures.length > 0 && (
        <Card style={[st.row, { gap: 16 }]}>
          <Ring value={covered / lectures.length} size={70} width={8} color={C.good} label={`${covered} of ${lectures.length} covered`}>
            <T s={15} w="b">{`${covered}/${lectures.length}`}</T>
          </Ring>
          <View style={{ flex: 1, gap: 2 }}>
            <T s={16} w="b">{waiting.length ? `${waiting.length} to cover` : 'All covered'}</T>
            <T s={12} c={C.mute} numberOfLines={2}>{`Away: ${ready.away.map((t) => t.name).join(', ')}`}</T>
          </View>
        </Card>
      )}
      {waiting.length > 0 && <Button icon="people" title={busy ? 'Giving lectures…' : 'Cover all with best match'} disabled={busy} onPress={giveAll} />}
      {busy && <Working text="Finding free teachers" />}

      {ready && !lectures.length && (
        <View style={s.center}>
          <SwapTeachers />
          <T w="m">{ready.away.length ? 'No lectures to cover' : 'Every teacher is in'}</T>
        </View>
      )}

      {lectures.map((l, i) => {
        const sub = SUBJECTS[l.subject];
        return (
          <Appear key={key(l)} delay={i * 50}>
            <Card style={[st.row, { gap: 14, paddingLeft: 12 }]} onPress={() => setOpen(key(l))}>
              <View style={[s.stripe, { backgroundColor: sub.color }]} />
              <View style={{ width: 46 }}>
                <T s={15} w="b">{l.start}</T>
                <T s={11} c={C.mute}>{l.end}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T s={15} w="b" numberOfLines={1}>{l.cls}</T>
                <T s={12} c={l.assigned ? C.good : C.mute} numberOfLines={1}>{l.assigned ? l.assigned.name : sub.name}</T>
              </View>
              {l.assigned ? <Avatar profile={{ name: l.assigned.name }} size={36} />
                : <View style={s.plus}><Ionicons name="person-add" size={18} color={C.primary} /></View>}
            </Card>
          </Appear>
        );
      })}

      {ready && <Soft title="Mark a teacher on leave" onPress={() => setMarking(true)} />}

      {chosen && (
        <Sheet title={`${chosen.cls} · ${chosen.start}`} sub={`${SUBJECTS[chosen.subject].name} · for ${chosen.absent}`} onClose={() => setOpen(null)}>
          {chosen.assigned ? (
            <>
              <View style={[st.row, s.option]}>
                <Avatar profile={{ name: chosen.assigned.name }} size={44} />
                <T w="b" style={{ flex: 1 }}>{chosen.assigned.name}</T>
                <Ionicons name="checkmark-circle" size={26} color={C.good} />
              </View>
              <Soft title="Remove from this lecture" color={C.bad} onPress={() => give(chosen, null)} />
            </>
          ) : (
            <>
              {chosen.suggestions.map((t, n) => (
                <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Allow ${t.name}`} disabled={busy} onPress={() => give(chosen, t.id)}
                  style={({ pressed }) => [st.row, s.option, n === 0 && s.best, pressed && { opacity: 0.6 }]}>
                  <Avatar profile={{ name: t.name }} size={44} color={n === 0 ? C.good : C.soft} textColor={n === 0 ? '#fff' : C.primary} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <T w="b" s={15}>{t.name}</T>
                    <T s={12} c={C.mute}>{t.why.filter((w) => w !== 'Free now').join(' · ') || 'Free at this time'}</T>
                    <DayBar day={t.day} />
                  </View>
                  <View style={[s.allow, n === 0 && { backgroundColor: C.good }]}><T s={13} w="m" c="#fff">Allow</T></View>
                </Pressable>
              ))}
              {chosen.suggestions.length > 0 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                  {[['This lecture', DOT.this], ['Own class', DOT.busy], ['Cover', DOT.cover], ['Free', DOT.free]].map(([label, color]) => (
                    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
                      <T s={11} c={C.mute}>{label}</T>
                    </View>
                  ))}
                </View>
              )}
              {!chosen.suggestions.length && <T c={C.bad}>No teacher is free at this time</T>}
            </>
          )}
        </Sheet>
      )}
      {marking && ready && (
        <Sheet title="Who is away?" sub={niceDay(date)} onClose={() => setMarking(false)}>
          <Chips items={ready.teachers.filter((t) => !ready.away.some((a) => a.id === t.id)).map((t) => t.name)} value="" onChange={async (name) => {
            const t = ready.teachers.find((x) => x.name === name);
            setMarking(false);
            await run(() => school.addLeave({ teacher_id: t.id, from: date, to: date, reason: 'Other' }));
          }} />
        </Sheet>
      )}
    </>
  );
}

const s = StyleSheet.create({
  day: { width: 48, height: 60, borderRadius: 16, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center', gap: 12, paddingVertical: 36 },
  stripe: { width: 5, alignSelf: 'stretch', borderRadius: 3 },
  plus: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: C.primary, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  option: { borderRadius: 18, backgroundColor: C.bg, padding: 12 },
  best: { backgroundColor: '#DFF4EC' },
  allow: { minHeight: 36, borderRadius: 12, paddingHorizontal: 14, backgroundColor: C.primary, justifyContent: 'center' },
});
