import { createContext, useContext } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, KeyboardAvoidingView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { C, F, SUBJECTS } from './theme';
import Icon, { FEATURES } from './Icon';
import SubjectArt from './SubjectArt';
import { Appear } from './motion';

export const T = ({ style, s = 15, w = 'r', c = C.ink, ...p }) => (
  <Text style={[{ fontFamily: F[w], fontSize: s, color: c }, style]} {...p} />
);

// True inside a tab navigator, where the tab bar already clears the phone's navigation buttons.
export const InTabs = createContext(false);

export function Screen({ title, back, right, footer, children }) {
  const inTabs = useContext(InTabs);
  const inset = useSafeAreaInsets().bottom;
  const bottom = inTabs ? 0 : inset;
  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView nestedScrollEnabled contentContainerStyle={[st.body, !footer && { paddingBottom: 32 + bottom }]} keyboardShouldPersistTaps="handled">
        {title && (
          <View style={st.header}>
            {back && (
              <Pressable accessibilityLabel="Go back" style={st.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}>
                <Ionicons name="chevron-back" size={22} color={C.ink} />
              </Pressable>
            )}
            {FEATURES[title] && <Icon name={FEATURES[title]} size={30} />}
            <T s={FEATURES[title] ? 20 : 24} w="b" style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit>{title}</T>
            {right}
          </View>
        )}
        <Appear style={{ gap: 12 }}>{children}</Appear>
      </ScrollView>
      {footer}
      {footer && bottom > 0 ? <View style={{ height: bottom, backgroundColor: C.card }} /> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const Card = ({ style, onPress, children }) =>
  onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => [st.card, style, pressed && { opacity: 0.8, transform: [{ scale: 0.97 }] }]}>{children}</Pressable>
  ) : (
    <View style={[st.card, style]}>{children}</View>
  );

export const Badge = ({ subject, size = 44 }) => {
  const s = SUBJECTS[subject];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: s.tint, alignItems: 'center', justifyContent: 'center' }}>
      <SubjectArt subject={subject} size={size * 0.82} />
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

export const Button = ({ title, icon, onPress, disabled, style }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [st.button, style, disabled && { backgroundColor: C.line }, pressed && { opacity: 0.8, transform: [{ scale: 0.97 }] }]}>
    {icon && <Ionicons name={icon} size={20} color={disabled ? C.mute : '#fff'} />}
    <T w="m" c={disabled ? C.mute : '#fff'}>{title}</T>
  </Pressable>
);

// Large icon choices, so picking is one tap instead of typing.
export const Tiles = ({ items, value, onChange }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}>
    {items.map(([label, icon]) => {
      const on = label === value;
      return (
        <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(label)} style={[st.tile, on && { backgroundColor: C.soft, borderColor: C.primary }]}>
          <Ionicons name={on ? icon.replace('-outline', '') : icon} size={24} color={C.primary} />
          <T s={11} w="m" c={on ? C.primary : C.ink}>{label}</T>
        </Pressable>
      );
    })}
  </View>
);

export const Status = ({ value }) => {
  const [color, bg, icon] = {
    Approved: [C.good, '#DFF4EC', 'checkmark-circle'], Solved: [C.good, '#DFF4EC', 'checkmark-circle'], Paid: [C.good, '#DFF4EC', 'checkmark-circle'],
    Rejected: [C.bad, '#FCE5E3', 'close-circle'],
    Waiting: [C.warn, '#FFF0D6', 'time'], Checking: [C.warn, '#FFF0D6', 'time'], Sent: [C.primary, C.soft, 'paper-plane'],
  }[value];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: bg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4 }}>
      <Ionicons name={icon} size={13} color={color} />
      <T s={11} w="m" c={color}>{value}</T>
    </View>
  );
};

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

// Outline for the item a notification pointed to.
export const focused = { borderWidth: 2, borderColor: C.primary };

export const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  body: { padding: 20, paddingBottom: 32, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4, minHeight: 40 },
  back: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 20, padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  button: { minHeight: 52, borderRadius: 16, backgroundColor: C.primary, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  tile: { flex: 1, minHeight: 72, borderRadius: 18, backgroundColor: C.card, borderWidth: 2, borderColor: C.card, alignItems: 'center', justifyContent: 'center', gap: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: 18, backgroundColor: C.card },
});
