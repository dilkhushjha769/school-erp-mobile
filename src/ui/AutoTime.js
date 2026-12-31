import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Card, T, Button, Chips, st } from './kit';
import { Soft } from './teacher';
import { C, F } from './theme';

const ALL = 'All classes';
const valid = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const box = { flex: 1, height: 48, borderRadius: 14, backgroundColor: C.bg, textAlign: 'center', fontFamily: F.b, fontSize: 18, color: C.ink };

// Admin only: the hours in which the camera takes attendance by itself.
export default function AutoTime({ classes, onSave }) {
  const [cls, setCls] = useState(ALL);
  const [from, setFrom] = useState('09:00');
  const [until, setUntil] = useState('11:00');
  const send = (time) => onSave(cls === ALL ? { all: true, time, until: time && until } : { cls, time, until: time && until });
  return (
    <Card style={{ gap: 12 }}>
      <T w="b">Camera hours</T>
      <Chips items={[ALL, ...classes]} value={cls} onChange={setCls} />
      <View style={st.row}>
        <TextInput value={from} onChangeText={setFrom} maxLength={5} accessibilityLabel="Start time" style={box} />
        <T c={C.mute}>to</T>
        <TextInput value={until} onChangeText={setUntil} maxLength={5} accessibilityLabel="End time" style={box} />
      </View>
      <Button title="Save" disabled={!valid(from) || !valid(until) || until <= from} onPress={() => send(from)} />
      <Soft title="Turn off" color={C.bad} style={{ backgroundColor: 'transparent' }} onPress={() => send(null)} />
    </Card>
  );
}
