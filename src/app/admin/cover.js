// Teacher on leave: each open lecture with the best free teachers. One tap gives it away and tells them.
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips, Section, Badge, st } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import { Days, Loading, Soft, useLoad, niceDay } from '../../ui/teacher';
import { Appear } from '../../ui/motion';
import { SwapTeachers, Working } from '../../ui/examArt';
import Avatar from '../../ui/Avatar';
import { school, schoolToday } from '../../examData';
import { dayIso } from '../../ui/dates';

export default function Cover() {
  const [date, setDate] = useState(() => dayIso(schoolToday()));
  const job = useCallback(() => school.board(date), [date]);
  const { data, error, busy, load, run } = useLoad(job);
  const [marking, setMarking] = useState(false);
  const ready = data?.date === date ? data : null;
  const open = ready?.lectures.filter((l) => !l.assigned) ?? [];

  const give = (l, substitute_id) => run(() => school.assign({ date, absent_id: l.absent_id, start: l.start, substitute_id }));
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
    <Screen title="Substitutes" back>
      <Days from={0} to={13} value={date} onChange={setDate} />
      <Loading data={ready} error={error} onRetry={load} />
      {!ready && !error && <Working text="Finding free teachers" />}

      {ready && !ready.lectures.length && (
        <View style={s.center}>
          <SwapTeachers />
          <T c={C.mute}>{ready.away.length ? 'No lectures to cover' : 'Every teacher is in'}</T>
        </View>
      )}
      {ready && open.length > 0 && <Button icon="sparkles" title={busy ? 'Giving lectures…' : `Give all ${open.length} to best match`} disabled={busy} onPress={giveAll} />}
      {busy && <Working text="Matching" />}

      {ready?.lectures.map((l, i) => (
        <Appear key={`${l.absent_id}|${l.start}`} delay={i * 60}>
          <Card style={{ gap: 12 }}>
            <View style={st.row}>
              <Badge subject={l.subject} />
              <View style={{ flex: 1 }}>
                <T w="b">{`${l.start} · ${l.cls}`}</T>
                <T s={12} c={C.mute}>{`${SUBJECTS[l.subject].name} · ${l.absent} is away`}</T>
              </View>
              {l.assigned && <Ionicons name="checkmark-circle" size={28} color={C.good} />}
            </View>
            {l.assigned ? (
              <View style={[st.row, s.pick]}>
                <Avatar profile={{ name: l.assigned.name }} size={36} />
                <T w="m" style={{ flex: 1 }}>{l.assigned.name}</T>
                <Soft title="Undo" color={C.bad} disabled={busy} onPress={() => give(l, null)} />
              </View>
            ) : l.suggestions.map((t, n) => (
              <View key={t.id} style={[st.row, s.pick, n === 0 && s.best]}>
                <Avatar profile={{ name: t.name }} size={36} color={n === 0 ? C.good : C.soft} textColor={n === 0 ? '#fff' : C.primary} />
                <View style={{ flex: 1, gap: 2 }}>
                  <T w="m" s={14}>{n === 0 ? `★ ${t.name}` : t.name}</T>
                  <T s={11} c={C.mute}>{t.why.join(' · ')}</T>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Allow ${t.name}`} disabled={busy} onPress={() => give(l, t.id)} style={s.allow}>
                  <T s={13} w="m" c="#fff">Allow</T>
                </Pressable>
              </View>
            ))}
            {!l.assigned && !l.suggestions.length && <T s={13} c={C.bad}>No teacher is free at this time</T>}
          </Card>
        </Appear>
      ))}

      {ready && (
        <>
          <Section title="On leave" action={marking ? 'Close' : 'Mark a teacher'} onAction={() => setMarking(!marking)} />
          {ready.away.length > 0 && <Card><T s={14}>{ready.away.map((t) => t.name).join(', ')}</T></Card>}
          {marking && (
            <Card style={{ gap: 10 }}>
              <T s={12} c={C.mute}>{`Tap who is away on ${niceDay(date)}`}</T>
              <Chips items={ready.teachers.map((t) => t.name)} value="" onChange={async (name) => {
                const t = ready.teachers.find((x) => x.name === name);
                if (await run(() => school.addLeave({ teacher_id: t.id, from: date, to: date, reason: 'Other' }))) setMarking(false);
              }} />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  pick: { borderRadius: 14, backgroundColor: C.bg, padding: 10 },
  best: { backgroundColor: '#DFF4EC' },
  allow: { minHeight: 36, borderRadius: 12, paddingHorizontal: 14, backgroundColor: C.primary, justifyContent: 'center' },
});
