import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View, TextInput } from 'react-native';
import { Screen, Card, T, Chips, Tiles, Button, Status, Section, focused, st } from '../ui/kit';
import { C, F } from '../ui/theme';
import Art from '../ui/Art';
import Attach from '../ui/Attach';
import { useStore } from '../store';

const topics = [['Class', 'school-outline'], ['Bus', 'bus-outline'], ['Fees', 'wallet-outline'], ['Other', 'ellipsis-horizontal']];
const moods = [['Sad', 'sad-outline'], ['Okay', 'thumbs-up-outline'], ['Happy', 'happy-outline']];

export default function Help() {
  const { focus } = useLocalSearchParams();
  const { tickets, addTicket } = useStore();
  const [kind, setKind] = useState('Complaint');
  const [topic, setTopic] = useState(null);
  const [mood, setMood] = useState(null);
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const complaint = kind === 'Complaint';
  // Feedback needs only a face; a complaint needs a few words.
  const ready = topic && (complaint ? text.trim() : mood);
  const send = async () => {
    if (!(await addTicket({ kind, topic, mood: complaint ? null : mood, text: text.trim(), file }))) return;
    setTopic(null); setMood(null); setText(''); setFile(null);
  };

  const row = (t) => (
        <Card key={t.id} style={[st.row, t.id === focus && focused]}>
          <View style={{ flex: 1 }}>
            <T w="m" numberOfLines={1}>{t.text || `${t.mood} about ${t.topic.toLowerCase()}`}</T>
            <T s={12} c={C.mute}>{`${t.kind} · ${t.topic}`}</T>
          </View>
          <Status value={t.status} />
        </Card>
  );

  return (
    <Screen title="Help" back right={<Art name="help" width={80} />}>
      {tickets.filter((x) => x.id === focus).map(row)}
      <Chips items={['Complaint', 'Feedback']} value={kind} onChange={setKind} />
      <Tiles items={topics} value={topic} onChange={setTopic} />
      {!complaint && <Tiles items={moods} value={mood} onChange={setMood} />}
      <TextInput value={text} onChangeText={setText} multiline maxLength={300} accessibilityLabel="Message"
        placeholder={complaint ? 'What happened?' : 'Say more (optional)'} placeholderTextColor={C.mute}
        style={{ minHeight: 100, textAlignVertical: 'top', borderRadius: 16, backgroundColor: C.card, padding: 16, fontFamily: F.r, fontSize: 15, color: C.ink }} />
      {file ? <T s={13} numberOfLines={1}>{`📎 ${file.name}`}</T> : <Attach onFile={setFile} />}
      <Button icon="paper-plane-outline" title="Send" disabled={!ready} onPress={send} />

      {tickets.some((x) => x.id !== focus) && <Section title="Sent" />}
      {tickets.filter((x) => x.id !== focus).map(row)}
    </Screen>
  );
}
