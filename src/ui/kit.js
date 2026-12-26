import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { C, F, SUBJECTS } from './theme';

export const T = ({ style, s = 15, w = 'r', c = C.ink, ...p }) => (
  <Text style={[{ fontFamily: F[w], fontSize: s, color: c }, style]} {...p} />
);

export function Screen({ title, back, right, children }) {
  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <ScrollView contentContainerStyle={st.body} keyboardShouldPersistTaps="handled">
        {title && (
          <View style={st.header}>
            {back && (
              <Pressable accessibilityLabel="Go back" style={st.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
                <Ionicons name="chevron-back" size={22} color={C.ink} />
              </Pressable>
            )}
            <T s={24} w="b" style={{ flex: 1 }}>{title}</T>
            {right}
          </View>
        )}
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export const Card = ({ style, onPress, children }) =>
  onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => [st.card, pressed && { opacity: 0.7 }, style]}>{children}</Pressable>
  ) : (
    <View style={[st.card, style]}>{children}</View>
  );

export const Badge = ({ subject, size = 44 }) => {
  const s = SUBJECTS[subject];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: s.tint, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={s.icon} size={size / 2} color={s.color} />
    </View>
  );
};

export const Chips = ({ items, value, onChange }) => (
  <View style={st.chips}>
    {items.map((i) => (
      <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: i === value }} onPress={() => onChange(i)} style={[st.chip, i === value && { backgroundColor: C.ink }]}>
        <T s={13} w="m" c={i === value ? '#fff' : C.mute}>{i}</T>
      </Pressable>
    ))}
  </View>
);

export const Section = ({ title, action, onAction }) => (
  <View style={st.section}>
    <T s={17} w="b">{title}</T>
    {action && <Pressable onPress={onAction} hitSlop={12}><T s={13} w="m" c={C.primary}>{action}</T></Pressable>}
  </View>
);

export const Check = ({ on, onPress, label }) => (
  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} hitSlop={10}>
    <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={on ? C.good : C.mute} />
  </Pressable>
);

export const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  body: { padding: 20, paddingBottom: 32, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4, minHeight: 40 },
  back: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: 18, backgroundColor: C.card },
});
