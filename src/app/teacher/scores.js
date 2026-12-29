import { useCallback, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { useLoad, Loading, Empty, input } from '../../ui/teacher';
import { staff } from '../../staff';
import { useStore } from '../../store';

export default function Scores() {
  const { id, title, max } = useLocalSearchParams();
  const { celebrate } = useStore();
  const [typed, setTyped] = useState({}); // roll -> text not yet saved
  const job = useCallback(() => staff.scores(id), [id]);
  const { data, error, busy, load, run } = useLoad(job);

  const changed = Object.entries(typed).filter(([, v]) => v !== '');
  const wrong = changed.some(([, v]) => Number(v) > Number(max));
  const save = async () => {
    const ok = await run(async () => {
      for (const [roll, v] of changed) await staff.setScore(id, roll, Number(v));
    });
    if (ok) { setTyped({}); celebrate('Scores saved', title); }
  };

  return (
    <Screen title={title} back footer={data?.length ? (
      <View style={{ padding: 16, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line }}>
        <Button icon="checkmark" disabled={busy || wrong || !changed.length} onPress={save}
          title={wrong ? `Highest score is ${max}` : changed.length ? `Save ${changed.length}` : 'Type scores to save'} />
      </View>
    ) : null}>
      <T s={13} c={C.mute}>{`Out of ${max}`}</T>
      <Loading data={data} error={error} onRetry={load} />
      {data?.map((s) => {
        const value = typed[s.roll] ?? (s.score == null ? '' : String(s.score));
        return (
          <Card key={`${s.roll}|${s.name}`} style={[st.row, { padding: 10 }]}>
            <View style={{ flex: 1 }}>
              <T w="m" s={14}>{s.name}</T>
              <T s={11} c={C.mute}>{s.roll ? `Roll ${s.roll}` : 'No roll number, cannot score'}</T>
            </View>
            <TextInput style={[input, { width: 72, textAlign: 'center' }, Number(value) > Number(max) && { color: C.bad }]}
              value={value} editable={!!s.roll && !busy} keyboardType="number-pad" maxLength={4} placeholder="–" placeholderTextColor={C.mute}
              accessibilityLabel={`Score for ${s.name}`} onChangeText={(v) => setTyped({ ...typed, [s.roll]: v.replace(/\D/g, '') })} />
          </Card>
        );
      })}
      {data && !data.length && <Empty text="No students in this class yet." />}
    </Screen>
  );
}
