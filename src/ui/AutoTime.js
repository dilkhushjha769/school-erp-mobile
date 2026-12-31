import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Card, T, st } from './kit';
import { C, F } from './theme';

const QUICK = ['08:30', '09:00', '09:30'];

function Chip({ label, on, onPress }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[st.chip, { backgroundColor: on ? C.primary : C.bg }]}>
      <T s={13} w="m" c={on ? '#fff' : C.ink}>{label}</T>
    </Pressable>
  );
}

// Admin only: the time at which the class camera takes attendance by itself.
export default function AutoTime({ value, onChange }) {
  const [text, setText] = useState('');
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
  const send = () => { if (valid) { onChange(text); setText(''); } };
  return (
    <Card style={{ gap: 10 }}>
      <T w="b" s={14}>Auto time · Mon–Sat</T>
      <View style={st.chips}>
        {[...new Set([...QUICK, ...(value ? [value] : [])])].sort().map((t) => <Chip key={t} label={t} on={value === t} onPress={() => onChange(t)} />)}
        <Chip label="Off" on={!value} onPress={() => onChange(null)} />
      </View>
      <View style={st.row}>
        <TextInput value={text} onChangeText={setText} placeholder="Other, like 10:15" placeholderTextColor={C.mute} maxLength={5}
          accessibilityLabel="Other time" onSubmitEditing={send}
          style={{ flex: 1, height: 44, borderRadius: 12, backgroundColor: C.bg, paddingHorizontal: 14, fontFamily: F.r, fontSize: 14, color: C.ink }} />
        <Chip label="Set" on={valid} onPress={send} />
      </View>
    </Card>
  );
}
