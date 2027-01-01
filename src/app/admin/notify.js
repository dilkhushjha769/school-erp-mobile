// A notification to every student or one class.
import { useCallback, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Screen, Card, T, Button, Chips, Section } from '../../ui/kit';
import { C } from '../../ui/theme';
import { input, useLoad } from '../../ui/teacher';
import { Scene } from '../../ui/adminArt';
import { office } from '../../adminData';
import { staff } from '../../staff';
import { useStore } from '../../store';

const ALL = 'Everyone';
const QUICK = ['School closed tomorrow', 'Bus is running late', 'Parent meeting on Saturday', 'Please pay pending fees'];

export default function Notify() {
  const { celebrate } = useStore();
  const job = useCallback(async () => {
    const [overview, sent] = await Promise.all([office.overview(), staff.announcements()]);
    return { classes: overview.classes.map((c) => c.cls), sent };
  }, []);
  const { data, run, busy } = useLoad(job);
  const [to, setTo] = useState(ALL);
  const [text, setText] = useState('');
  const send = async () => {
    if (await run(() => staff.announce(text.trim(), to === ALL ? undefined : to))) { setText(''); celebrate('Sent', to); }
  };
  return (
    <Screen title="Notify" back>
      <Scene name="announce" width={160} />
      <Chips items={[ALL, ...(data?.classes ?? [])]} value={to} onChange={setTo} />
      <TextInput style={[input, { backgroundColor: C.card, minHeight: 90, paddingTop: 14, textAlignVertical: 'top' }]} multiline maxLength={120}
        placeholder="Your message" accessibilityLabel="Your message" placeholderTextColor={C.mute} value={text} onChangeText={setText} />
      <Chips items={QUICK} value={text} onChange={setText} />
      <Button icon="paper-plane" title="Send" disabled={!text.trim() || busy} onPress={send} />
      {data?.sent.length > 0 && <Section title="Sent" />}
      {data?.sent.map((n) => (
        <Card key={`${n.title}-${n.cls}-${n.created_at}`} style={{ gap: 4 }}>
          <T s={14} w="m">{n.title}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T s={11} c={C.mute}>{n.cls}</T>
            <T s={11} c={C.good}>{`${n.seen} of ${n.students} seen`}</T>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
