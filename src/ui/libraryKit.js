// Pieces shared by the librarian panel and the student library.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, st } from './kit';
import { input, niceDay } from './teacher';
import { C } from './theme';

// Waits for a pause in typing, so a search asks the server once and not for every letter.
export function useSettled(value, ms = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const t = setTimeout(() => setSettled(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return settled;
}

export const Field = ({ label, style, ...p }) => (
  <TextInput style={[input, style]} placeholder={label} accessibilityLabel={label} placeholderTextColor={C.mute} {...p} />
);

export const Search = ({ value, onChange, label }) => (
  <View style={s.search}>
    <Ionicons name="search" size={18} color={C.mute} />
    <TextInput style={s.searchInput} value={value} onChangeText={onChange} placeholder={label} accessibilityLabel={label} placeholderTextColor={C.mute} autoCorrect={false} />
    {!!value && <Pressable accessibilityLabel="Clear search" onPress={() => onChange('')} hitSlop={10}><Ionicons name="close-circle" size={18} color={C.mute} /></Pressable>}
  </View>
);

export const Tag = ({ text, color = C.primary }) => (
  <View style={[s.tag, { backgroundColor: `${color}1A` }]}><T s={11} w="m" c={color}>{text}</T></View>
);

export const Small = ({ title, onPress, color = C.primary }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={({ pressed }) => [s.small, { backgroundColor: `${color}14` }, pressed && { opacity: 0.5 }]}>
    <T s={13} w="m" c={color}>{title}</T>
  </Pressable>
);

export const dueText = (l) => (l.returned_on ? `Returned ${niceDay(l.returned_on)}` : l.late > 0 ? `${l.late} day${l.late > 1 ? 's' : ''} late` : `Due ${niceDay(l.due_on)}`);

// One borrowed book. `children` are the buttons that fit the screen it is on.
export const Loan = ({ loan: l, who, children }) => (
  <Card style={{ padding: 14, gap: 8 }}>
    <View style={[st.row, { alignItems: 'flex-start' }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <T s={14} w="m">{l.title}</T>
        <T s={12} c={C.mute}>{[who && l.name, who && l.cls, l.code].filter(Boolean).join(' · ')}</T>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 4 }}>
        <Tag text={dueText(l)} color={l.returned_on ? C.mute : l.late > 0 ? C.bad : C.good} />
        {l.fine > 0 && <Tag text={`₹${l.fine} ${!l.returned_on ? 'so far' : l.fine_status}`} color={l.fine_status === 'paid' || l.fine_status === 'waived' ? C.good : C.warn} />}
      </View>
    </View>
    {!!l.note && <T s={12} c={C.mute}>{l.note}</T>}
    {children && <View style={s.actions}>{children}</View>}
  </Card>
);

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderRadius: 14, backgroundColor: C.card, paddingHorizontal: 14 },
  searchInput: { ...input, flex: 1, minWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, outlineStyle: 'none' },
  tag: { borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3 },
  small: { minHeight: 36, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
