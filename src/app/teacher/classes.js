// Every class and batch this teacher has, with homework, students and report cards.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { Loading, Empty, useClassChoice, useLoad } from '../../ui/teacher';
import { Sheet } from '../../ui/financeSheets';
import { Appear } from '../../ui/motion';
import WorkForm from '../../ui/WorkForm';
import sendWork from '../../ui/sendWork';
import { classData } from '../../classData';
import { useStore } from '../../store';
import { C, SUBJECTS } from '../../ui/theme';

const IDS = Object.keys(SUBJECTS).filter((id) => id !== 'brk');
const TINTS = ['#0F766E', '#13875F', '#C23A78', '#B86E00', '#7A45C4'];

function Students({ cls, onClose }) {
  const [job] = useState(() => () => classData.list(cls));
  const { data, error, load } = useLoad(job);
  return (
    <Sheet title={cls} onClose={onClose}>
      <Loading data={data} error={error} onRetry={load} />
      {data?.map((s) => (
        <View key={s.id} style={[st.row, { minHeight: 36 }]}>
          <T s={13} c={C.mute} style={{ width: 28 }}>{s.roll}</T>
          <T style={{ flex: 1 }}>{s.name}</T>
        </View>
      ))}
      {data && !data.length && <Empty text="No students yet." />}
    </Sheet>
  );
}

const Action = ({ icon, label, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.action, pressed && { opacity: 0.5 }]}>
    <Ionicons name={icon} size={22} color={C.primary} />
    <T s={11} w="m">{label}</T>
  </Pressable>
);

export default function Classes() {
  const choice = useClassChoice({ all: true });
  const { list: classes, admin } = choice;
  const { celebrate } = useStore();
  const [assign, setAssign] = useState(null); // the batches ticked when the form opens
  const [listing, setListing] = useState(null);
  const [busy, setBusy] = useState(false);
  const batches = (classes ?? []).map((c) => ({ ...c, subjects: admin || c.incharge !== false ? IDS : c.subjects ?? [] }));

  const send = async (item, auto, chosen) => {
    setBusy(true);
    try {
      const sent = await sendWork(item, auto, chosen);
      setAssign(null);
      celebrate(auto ? 'Automation set' : 'Homework added', sent.join(', '));
    } catch (e) { celebrate('Not sent', e.message); }
    setBusy(false);
  };

  return (
    <Screen title="My classes" back>
      {!classes && <Loading data={classes} />}
      {classes && !classes.length && <Empty text="No classes assigned yet. Ask the school office." />}
      {batches.length > 1 && <Button icon="paper-plane" title="Send to all batches" onPress={() => setAssign(batches.map((c) => c.cls))} />}
      {batches.map((c, n) => {
        const color = TINTS[n % TINTS.length];
        const own = admin || c.incharge !== false;
        return (
          <Appear key={c.cls} delay={n * 60}>
            <Card style={{ gap: 14 }}>
              <View style={st.row}>
                <View style={[s.badge, { backgroundColor: color }]}><T s={15} w="b" c="#fff">{c.cls.replace(/^Class\s*/, '')}</T></View>
                <View style={{ flex: 1 }}>
                  <T s={17} w="b">{c.cls}</T>
                  <T s={12} c={C.mute}>{`${c.students ?? 0} students`}</T>
                </View>
                {!admin && c.incharge !== false && <Ionicons name="star" size={18} color={C.bus} accessibilityLabel="Class teacher" />}
              </View>
              <View style={{ flexDirection: 'row' }}>
                <Action icon="paper-plane-outline" label="Assign" onPress={() => setAssign([c.cls])} />
                <Action icon="people-outline" label="Students" onPress={() => setListing(c.cls)} />
                {own && <Action icon="ribbon-outline" label="Report cards" onPress={() => router.push({ pathname: '/teacher/report-cards', params: { cls: c.cls } })} />}
              </View>
            </Card>
          </Appear>
        );
      })}
      {assign && <WorkForm batches={batches} cls={assign[0]} picked={assign} subjects={IDS} busy={busy} onSend={send} onClose={() => setAssign(null)} />}
      {listing && <Students cls={listing} onClose={() => setListing(null)} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  badge: { minWidth: 48, height: 48, borderRadius: 16, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  action: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 6 },
});
