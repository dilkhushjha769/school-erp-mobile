import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Screen, Card, T, Tiles, Button, Status, Section, focused, st } from '../ui/kit';
import { C } from '../ui/theme';
import Art from '../ui/Art';
import Month from '../ui/Month';
import Attach from '../ui/Attach';
import { NOW, events } from '../data';
import { useStore } from '../store';

const reasons = [['Sick', 'thermometer-outline'], ['Family', 'people-outline'], ['Function', 'gift-outline'], ['Other', 'ellipsis-horizontal']];
const holidays = events.filter((e) => e.type === 'Holiday' && e.date.startsWith('2026-12-')).map((e) => Number(e.date.slice(8)));
const breakStart = 28;
// 1 December 2026 is a Tuesday, so every 6th, 13th... is a Sunday.
const schoolDay = (d) => d % 7 !== 6 && !holidays.includes(d) && d < breakStart;
const range = (a, b) => (a === b ? `${a} Dec` : `${a} to ${b} Dec`);

export default function Leave() {
  const { focus } = useLocalSearchParams();
  const { leaves, addLeave } = useStore();
  const [reason, setReason] = useState(null);
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [file, setFile] = useState(null);

  // First tap picks a day; a later second tap makes it a range.
  const select = (d) => {
    if (d <= NOW.date || !schoolDay(d)) return;
    if (from && from === to && d > from) return setTo(d);
    setFrom(d); setTo(d);
  };
  const count = from ? Array.from({ length: to - from + 1 }, (_, i) => from + i).filter(schoolDay).length : 0;
  const send = async () => {
    if (!(await addLeave({ reason, from, to, file }))) return;
    setReason(null); setFrom(null); setTo(null); setFile(null);
  };

  const row = (l) => (
        <Card key={l.id} style={[st.row, l.id === focus && focused]}>
          <View style={{ flex: 1 }}>
            <T w="m">{l.reason}</T>
            <T s={12} c={C.mute}>{l.label ?? range(l.from, l.to)}</T>
          </View>
          <Status value={l.status} />
        </Card>
  );

  return (
    <Screen title="Leave" back right={<Art name="leave" width={72} />}>
      {leaves.filter((x) => x.id === focus).map(row)}
      <Tiles items={reasons} value={reason} onChange={setReason} />
      <Month selected={from ?? 0} onSelect={select} cell={(d) => {
        if (from && d >= from && d <= to && schoolDay(d)) return { bg: C.primary, fg: '#fff', label: 'selected' };
        if (d <= NOW.date || !schoolDay(d)) return { fg: '#A9AEC4' };
      }} />
      <T s={12} c={C.mute}>{from ? `${range(from, to)} · ${count} school ${count === 1 ? 'day' : 'days'}` : 'Tap first day, then last day'}</T>
      {file ? <T s={13} numberOfLines={1}>{`📎 ${file.name}`}</T> : <Attach onFile={setFile} />}
      <Button icon="paper-plane-outline" title={!reason ? 'Choose a reason' : !from ? 'Choose a day' : 'Send request'} disabled={!reason || !from} onPress={send} />

      {leaves.some((x) => x.id !== focus) && <Section title="My requests" />}
      {leaves.filter((x) => x.id !== focus).map(row)}
    </Screen>
  );
}
