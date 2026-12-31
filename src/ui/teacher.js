// Small pieces shared by the teacher screens.
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Card, T, Button, Chips, st } from './kit';
import { C, F } from './theme';
import { say } from './pick';
import { staff, today } from '../staff';
import { dayIso, MONTHS } from './dates';
import { useStore } from '../store';

export const niceDay = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)}`; };

// Loads when the screen opens or comes back. `run` does one action, then reloads.
export function useLoad(job) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setData(await job()); setError(null); }
    catch (e) { setError(e.message); }
  }, [job]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const run = async (action) => {
    setBusy(true);
    try { await action(); await load(); return true; }
    catch (e) { say('Not done', e.message); return false; }
    finally { setBusy(false); }
  };
  return { data, error, busy, load, run };
}

export const Loading = ({ data, error, onRetry }) => {
  if (error) return <Card style={{ gap: 12 }}><T c={C.bad}>{error}</T><Button title="Try again" onPress={onRetry} /></Card>;
  return data ? null : <ActivityIndicator color={C.primary} />;
};

export const Empty = ({ text }) => <Card><T c={C.mute}>{text}</T></Card>;

// The classes a screen can work with: the ones I am in charge of, or with `all` also the ones I only teach.
// An admin gets every class.
export function useClassChoice({ all = false } = {}) {
  const [list, setList] = useState(null);
  const [chosen, setChosen] = useState(null);
  const { role } = useStore();
  useFocusEffect(useCallback(() => {
    staff.classes(dayIso(today())).then(setList).catch((e) => { setList((old) => old ?? []); say('Classes not loaded', e.message); });
  }, []));
  const mine = (list ?? []).filter((c) => all || c.incharge !== false);
  const classes = mine.map((c) => c.cls);
  const current = mine.find((c) => c.cls === chosen) ?? mine[0] ?? null;
  // null while loading, '' when there is none
  const cls = current?.cls ?? (list ? '' : null);
  return { admin: role === 'admin', cls, classes, list: list ? mine : null, current, setChosen };
}

export const ClassPicker = ({ cls, classes, setChosen }) =>
  classes.length > 1 ? <Chips items={classes} value={cls} onChange={setChosen} /> : null;

export const Days = ({ from, to, value, onChange }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
    {Array.from({ length: to - from + 1 }, (_, i) => {
      const d = today();
      d.setDate(d.getDate() + from + i);
      const iso = dayIso(d);
      const offset = from + i;
      return (
        <Pressable key={iso} accessibilityRole="button" accessibilityState={{ selected: iso === value }} onPress={() => onChange(iso)}
          style={[st.chip, { backgroundColor: C.bg }, iso === value && { backgroundColor: C.ink }]}>
          <T s={13} w="m" c={iso === value ? '#fff' : C.mute}>{offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : niceDay(iso)}</T>
        </Pressable>
      );
    })}
  </ScrollView>
);

// A lighter button for the second choice.
export const Soft = ({ title, onPress, disabled, color = C.primary, style }) => (
  <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.soft, style, (pressed || disabled) && { opacity: 0.6 }]}>
    <T s={14} w="m" c={color}>{title}</T>
  </Pressable>
);

const s = StyleSheet.create({
  soft: { minHeight: 44, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
});
export const input = { minHeight: 48, borderRadius: 14, backgroundColor: C.bg, paddingHorizontal: 14, fontFamily: F.r, fontSize: 15, color: C.ink };
