// Pieces shared by the office screens.
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, T, st } from './kit';
import { C, F } from './theme';
import { input } from './teacher';
import { Envelope } from './adminArt';

export const Field = ({ label, style, ...p }) => (
  <View style={[{ gap: 4 }, style]}>
    <T s={12} c={C.mute}>{label}</T>
    <TextInput style={[input, { backgroundColor: C.card }]} accessibilityLabel={label} placeholderTextColor={C.mute} {...p} />
  </View>
);

export const Search = ({ value, onChange }) => (
  <View style={s.search}>
    <Ionicons name="search" size={18} color={C.mute} />
    <TextInput style={s.searchInput} placeholder="Name or ID" accessibilityLabel="Search by name or ID" placeholderTextColor={C.mute} value={value} onChangeText={onChange} autoCorrect={false} />
    {!!value && <Pressable accessibilityLabel="Clear search" onPress={() => onChange('')} hitSlop={12}><Ionicons name="close-circle" size={18} color={C.mute} /></Pressable>}
  </View>
);

export const Add = ({ label, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.add, pressed && { transform: [{ scale: 0.92 }] }]}>
    <Ionicons name="add" size={26} color="#fff" />
  </Pressable>
);

// The new login, large enough to read out, with where it was mailed.
export function LoginCard({ result }) {
  const ok = result.sent.length > 0;
  return (
    <Card style={{ alignItems: 'center', gap: 10 }}>
      <Envelope />
      <T s={18} w="b">{ok ? 'Login emailed' : 'Share this login'}</T>
      {[['Login ID', result.login], ['Password', result.password]].map(([label, value]) => (
        <View key={label} style={[st.row, s.line]}>
          <T s={13} c={C.mute} style={{ flex: 1 }}>{label}</T>
          <T s={18} w="b" selectable>{value}</T>
        </View>
      ))}
      {result.sent.map((to) => <T key={to} s={12} c={C.good}>{`Sent to ${to}`}</T>)}
      {!!result.problem && <T s={12} c={C.warn} style={{ textAlign: 'center' }}>{result.problem}</T>}
    </Card>
  );
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderRadius: 16, backgroundColor: C.card, paddingHorizontal: 14 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, fontFamily: F.r, fontSize: 15, color: C.ink, outlineStyle: 'none' },
  add: { width: 44, height: 44, borderRadius: 16, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  line: { alignSelf: 'stretch', backgroundColor: C.bg, borderRadius: 14, paddingHorizontal: 14, minHeight: 48 },
});
