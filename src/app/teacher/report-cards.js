// The class teacher adds a photo of each student's report card.
import { useCallback, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Chips, st } from '../../ui/kit';
import { Loading, Empty, Soft, useLoad } from '../../ui/teacher';
import { Sheet } from '../../ui/financeSheets';
import Avatar from '../../ui/Avatar';
import { takePhoto, pickPhoto, ask, say } from '../../ui/pick';
import { classData } from '../../classData';
import { useStore } from '../../store';
import { C } from '../../ui/theme';

const TERMS = ['Unit test', 'Half yearly', 'Final'];

export default function ReportCards() {
  const { cls } = useLocalSearchParams();
  const { celebrate } = useStore();
  const [term, setTerm] = useState(TERMS[1]);
  const [student, setStudent] = useState(null); // whose photo is being added
  const job = useCallback(() => classData.list(cls), [cls]);
  const { data, error, busy, load, run } = useLoad(job);
  const done = data?.filter((s) => s.cards.some((c) => c.term === term)).length ?? 0;

  const add = async (pick) => {
    const file = await pick();
    if (!file) return;
    const who = student;
    setStudent(null);
    if (await run(() => classData.upload(who.id, term, file))) celebrate('Report card sent', who.name);
  };
  const open = async (id) => {
    try { await Linking.openURL(await classData.link(id)); } catch (e) { say('Not opened', e.message); }
  };
  const remove = async (card, name) => {
    if (await ask('Remove report card?', `${name}, ${card.term}`, 'Remove')) run(() => classData.remove(card.id));
  };

  return (
    <Screen title="Report cards" back>
      <Chips items={TERMS} value={term} onChange={setTerm} />
      {data && (
        <View style={{ gap: 6 }}>
          <T s={12} c={C.mute}>{`${cls} · ${done} of ${data.length}`}</T>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: C.good, width: `${data.length ? (done / data.length) * 100 : 0}%` }} />
          </View>
        </View>
      )}
      <Loading data={data} error={error} onRetry={load} />
      {data?.map((s) => {
        const card = s.cards.find((c) => c.term === term);
        return (
          <Card key={s.id} style={st.row}>
            <Avatar profile={s} size={40} color={C.soft} textColor={C.primary} />
            <T w="m" s={14} style={{ flex: 1 }} numberOfLines={1}>{s.name}</T>
            {card && (
              <>
                <Pressable accessibilityLabel={`See report card of ${s.name}`} hitSlop={8} onPress={() => open(card.id)}><Ionicons name="eye" size={22} color={C.primary} /></Pressable>
                <Pressable accessibilityLabel={`Remove report card of ${s.name}`} hitSlop={8} onPress={() => remove(card, s.name)}><Ionicons name="trash-outline" size={22} color={C.bad} /></Pressable>
              </>
            )}
            <Soft title={card ? 'Replace' : 'Upload'} disabled={busy} onPress={() => setStudent(s)} />
          </Card>
        );
      })}
      {data && !data.length && <Empty text="No students yet." />}
      {student && (
        <Sheet title={student.name} onClose={() => setStudent(null)}>
          <Soft title="Take photo" onPress={() => add(takePhoto)} />
          <Soft title="Choose from gallery" onPress={() => add(pickPhoto)} />
        </Sheet>
      )}
    </Screen>
  );
}
