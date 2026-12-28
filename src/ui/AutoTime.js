import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Card, T, st } from './kit';
import { C, F } from './theme';

const QUICK = ['08:30', '09:00', '09:30'];

// The fixed time at which the class camera takes attendance by itself.
export default function AutoTime({ value, onChange }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => setText(value ?? ''), [value]);
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
  const Chip = ({ label, on, onPress }) => (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[st.chip, { backgroundColor: on ? C.ink : C.bg }]}>
      <T s={13} w="m" c={on ? '#fff' : C.ink}>{label}</T>
    </Pressable>
  );
  return (
    <Card style={{ gap: 10 }}>
      <T w="b">{value ? `Automatic at ${value}` : 'Take automatically'}</T>
      <T s={12} c={C.mute}>Monday to Saturday. Students not seen wait for you to check.</T>
      <View style={st.chips}>
        {QUICK.map((t) => <Chip key={t} label={t} on={value === t} onPress={() => onChange(t)} />)}
        <Chip label="Off" on={!value} onPress={() => onChange(null)} />
      </View>
      <View style={st.row}>
        <TextInput value={text} onChangeText={setText} placeholder="Other time, like 10:15" placeholderTextColor={C.mute} maxLength={5}
          accessibilityLabel="Other time" onSubmitEditing={() => valid && onChange(text)}
          style={{ flex: 1, height: 44, borderRadius: 12, backgroundColor: C.bg, paddingHorizontal: 14, fontFamily: F.r, fontSize: 14, color: C.ink }} />
        <Chip label="Set" on={valid && text !== value} onPress={() => valid && onChange(text)} />
      </View>
    </Card>
  );
}
