import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Chips, Button, Section, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { ask, say } from '../../ui/pick';
import { ClassPicker, Empty, useClassChoice, useLoad, niceDay, input } from '../../ui/teacher';
import { live } from '../../api';
import { staff } from '../../staff';
import { useStore } from '../../store';

const IDEAS = ['Parent teacher meeting on Saturday', 'Bring your books tomorrow', 'Test next week'];
const EVERYONE = 'All classes';

export default function Notice() {
  const choice = useClassChoice();
  const { celebrate } = useStore();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [everyone, setEveryone] = useState(false);
  const { data: history, load } = useLoad(staff.announcements);
  const target = everyone ? EVERYONE : choice.cls;

  const send = async () => {
    if (!(await ask('Send notice?', `To ${target}: ${text.trim()}`, 'Send'))) return;
    setBusy(true);
    try {
      await staff.announce(text.trim(), everyone ? null : choice.cls);
      setText('');
      load();
      celebrate('Notice sent', live ? target : 'Demo, nothing was sent');
    } catch (e) { say('Not sent', e.message); }
    setBusy(false);
  };

  if (choice.cls === '') return <Screen title="Send notice" back><Empty text="No class assigned yet. Ask the school office." /></Screen>;

  return (
    <Screen title="Send notice" back>
      {choice.admin && <Chips items={[EVERYONE, 'One class']} value={everyone ? EVERYONE : 'One class'} onChange={(v) => setEveryone(v === EVERYONE)} />}
      {!everyone && <ClassPicker {...choice} />}
      <Card style={{ gap: 10 }}>
        <TextInput style={[input, { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }]} multiline value={text} onChangeText={setText}
          maxLength={120} placeholder="Write a short message" placeholderTextColor={C.mute} accessibilityLabel="Message" />
        <T s={11} c={C.mute} style={{ textAlign: 'right' }}>{`${text.length}/120`}</T>
      </Card>
      <Chips items={IDEAS} value={text} onChange={setText} />
      <Button icon="megaphone-outline" title={target ? `Send to ${target}` : 'Loading'} disabled={!text.trim() || !target || busy} onPress={send} />
      {!!history?.length && <Section title="Sent" />}
      {history?.map((n) => (
        <Card key={`${n.created_at}|${n.cls}|${n.title}`} style={st.row}>
          <View style={{ flex: 1 }}>
            <T w="m" s={14}>{n.title}</T>
            <T s={12} c={C.mute}>{`${n.cls} · ${niceDay(n.created_at.slice(0, 10))}`}</T>
          </View>
          <Ionicons name="eye-outline" size={16} color={C.mute} />
          <T s={12} c={C.mute}>{`${n.seen}/${n.students}`}</T>
        </Card>
      ))}
    </Screen>
  );
}
