// Pieces shared by the librarian panel and the student library.
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, st } from './kit';
import { input, niceDay } from './teacher';
import { C } from './theme';
import { Cover, LibIcon, Bounce, Dots } from './libraryArt';
import Ring from './Ring';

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

const day = (iso) => Date.parse(iso) / 864e5;

// The ring empties as the return date comes near.
export function DueRing({ loan: l, today, size = 54 }) {
  const total = Math.max(1, day(l.due_on) - day(l.issued_on));
  const left = Math.round(day(l.due_on) - day(today ?? l.issued_on));
  const color = l.late > 0 ? C.bad : left <= 2 ? C.warn : C.good;
  return (
    <Ring size={size} width={6} color={color} value={l.late > 0 ? 1 : Math.max(0, left) / total} label={dueText(l)}>
      <T s={15} w="b" c={color}>{l.late > 0 ? l.late : Math.max(0, left)}</T>
      <T s={8} c={C.mute}>{l.late > 0 ? 'late' : 'days'}</T>
    </Ring>
  );
}

// One borrowed book. `children` are the buttons that fit the screen it is on.
export const Loan = ({ loan: l, who, today, children }) => (
  <Card style={{ padding: 12, gap: 10 }}>
    <View style={[st.row, { gap: 12 }]}>
      <Cover title={l.title} url={l.cover_url} width={46} />
      <View style={{ flex: 1, gap: 4 }}>
        <T s={14} w="m" numberOfLines={2}>{l.title}</T>
        {who && <T s={12} c={C.mute} numberOfLines={1}>{[l.name, l.cls].filter(Boolean).join(' · ')}</T>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Tag text={dueText(l)} color={l.returned_on ? C.mute : l.late > 0 ? C.bad : C.good} />
          {l.fine > 0 && <Tag text={`₹${l.fine}`} color={l.fine_status === 'paid' || l.fine_status === 'waived' ? C.good : C.warn} />}
        </View>
      </View>
      {!l.returned_on && today && <DueRing loan={l} today={today} />}
    </View>
    {children && <View style={s.actions}>{children}</View>}
  </Card>
);

// A book in a grid: cover, name, author, price and how many copies are free.
export const BookTile = ({ book: b }) => (
  <View style={s.tile}>
    <Cover title={b.title} url={b.cover_url} width={64} />
    <T s={12} w="m" numberOfLines={2} style={{ textAlign: 'center', lineHeight: 16, height: 32 }}>{b.title}</T>
    <T s={11} c={C.mute} numberOfLines={1}>{b.author || ' '}</T>
    <T s={11} w="m" c={b.price > 0 ? C.good : C.mute}>{b.price > 0 ? `₹${b.price}` : ' '}</T>
    <Dots free={b.free} total={b.copies} />
  </View>
);

// Everything known about a book, one line each. Empty details are left out.
export const Facts = ({ book: b }) => (
  <View style={s.facts}>
    {[['Author', b.author], ['Category', b.category], ['Publisher', b.publisher], ['ISBN', b.isbn], ['Price', b.price > 0 && `₹${b.price}`],
      ['Shelf', b.shelf], ['Available', b.copies != null && `${b.free} of ${b.copies}`], ['Times borrowed', b.times > 0 && b.times]].filter(([, v]) => v).map(([label, value]) => (
      <View key={label} style={{ flexDirection: 'row', gap: 12 }}>
        <T s={13} c={C.mute} style={{ width: 100 }}>{label}</T>
        <T s={13} w="m" style={{ flex: 1 }}>{value}</T>
      </View>
    ))}
  </View>
);

// A picture button with one or two words under it.
export const Choice = ({ icon, label, onPress, delay, badge }) => (
  <Bounce label={label} onPress={onPress} delay={delay} style={s.choice}>
    <View style={s.choiceBox}>
      <LibIcon name={icon} size={46} />
      {badge > 0 && <View style={s.badge}><T s={11} w="b" c="#fff">{badge}</T></View>}
    </View>
    <T s={12} w="m" style={{ textAlign: 'center' }} numberOfLines={1}>{label}</T>
  </Bounce>
);

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderRadius: 14, backgroundColor: C.card, paddingHorizontal: 14 },
  searchInput: { ...input, flex: 1, minWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0, outlineStyle: 'none' },
  tag: { borderRadius: 9, paddingHorizontal: 8, paddingVertical: 3 },
  small: { minHeight: 36, borderRadius: 12, paddingHorizontal: 14, justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { backgroundColor: C.card, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 6, alignItems: 'center', gap: 4 },
  facts: { backgroundColor: C.bg, borderRadius: 16, padding: 14, gap: 8 },
  choice: { flex: 1, minWidth: 72 },
  choiceBox: { alignSelf: 'center', width: 72, height: 72, borderRadius: 24, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center', marginBottom: 6, boxShadow: '0 6px 14px rgba(18,48,44,0.08)' },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 5, backgroundColor: C.bad, alignItems: 'center', justifyContent: 'center' },
});
