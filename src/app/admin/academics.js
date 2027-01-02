// The exams and substitutes panel, with its own bottom bar.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, useLoad } from '../../ui/teacher';
import { Success } from '../../ui/motion';
import TabIcon from '../../ui/TabIcon';
import CoverTab from '../../ui/coverTab';
import Scene from '../../ui/examScenes';
import { DatesheetTab, SeatingTab } from '../../ui/examTabs';
import { school } from '../../examData';

const TABS = [['cover', 'Substitutes', 'swap-horizontal'], ['sheet', 'Datesheet', 'calendar'], ['seats', 'Seating', 'grid']];

export default function Academics() {
  const asked = useLocalSearchParams().tab;
  const [tab, setTab] = useState(TABS.some(([k]) => k === asked) ? asked : 'cover');
  const [done, setDone] = useState(false);
  const { data, error, busy, load, run } = useLoad(school.exams);

  const bar = (
    <View style={s.bar}>
      {TABS.map(([key, label, icon]) => (
        <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} onPress={() => setTab(key)} style={s.tab}>
          <TabIcon icon={icon} color={tab === key ? C.primary : C.mute} focused={tab === key} />
          <T s={11} w="m" c={tab === key ? C.primary : C.mute}>{label}</T>
        </Pressable>
      ))}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <Screen footer={bar}>
        <View style={st.row}>
          <Pressable accessibilityLabel="Go back" style={st.back} onPress={() => (router.canGoBack() ? router.back() : router.replace('/admin'))}>
            <Ionicons name="chevron-back" size={22} color={C.ink} />
          </Pressable>
          <T s={23} w="b">{TABS.find(([k]) => k === tab)[1]}</T>
        </View>
        <Scene name={tab} />
        {tab === 'cover' ? <CoverTab /> : (
          <>
            <Loading data={data} error={error} onRetry={load} />
            {data && tab === 'sheet' && <DatesheetTab data={data} busy={busy} run={run} />}
            {data && tab === 'seats' && <SeatingTab data={data} busy={busy} run={run} onApproved={() => setDone(true)} />}
          </>
        )}
      </Screen>
      {done && <Success title="Seating approved" note="It goes out one day before each exam" onDone={() => setDone(false)} />}
    </View>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, paddingBottom: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
});
