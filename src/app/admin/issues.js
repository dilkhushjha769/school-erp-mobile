// Complaints and feedback from students. Solving one tells the student.
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Chips, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, Soft, useLoad } from '../../ui/teacher';
import { Scene } from '../../ui/adminArt';
import { say } from '../../ui/pick';
import { live } from '../../api';
import { staff } from '../../staff';

const ICONS = { Class: 'school', Bus: 'bus', Fees: 'card', Other: 'help-circle' };
const FACES = { Sad: 'sad', Okay: 'happy', Happy: 'heart' };

export default function Issues() {
  const { data, error, load, run, busy } = useLoad(staff.inbox);
  const [tab, setTab] = useState('Open');
  const list = (data?.tickets ?? []).filter((t) => (t.status === 'Sent') === (tab === 'Open'));
  const open = async (t) => {
    if (!live) return say('Demo', 'Files open with the school server.');
    try { await Linking.openURL((await staff.file('ticket', t.id, 'file')).url); } catch (e) { say('Not opened', e.message); }
  };
  return (
    <Screen title="Complaints" back>
      <Chips items={['Open', 'Solved']} value={tab} onChange={setTab} />
      <Loading data={data} error={error} onRetry={load} />
      {list.map((t) => (
        <Card key={t.id} style={{ gap: 10 }}>
          <View style={st.row}>
            <View style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: t.kind === 'Complaint' ? '#FCE5E3' : C.soft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={ICONS[t.topic]} size={22} color={t.kind === 'Complaint' ? C.bad : C.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="m" s={14} numberOfLines={1}>{t.student}</T>
              <T s={11} c={C.mute}>{[t.cls, t.topic, t.kind].filter(Boolean).join(' · ')}</T>
            </View>
            {t.mood && <Ionicons name={FACES[t.mood]} size={24} color={C.warn} accessibilityLabel={t.mood} />}
          </View>
          {!!t.text && <T s={14}>{t.text}</T>}
          <View style={st.row}>
            {t.file_name && (
              <Pressable accessibilityLabel="Open attachment" hitSlop={10} onPress={() => open(t)}><Ionicons name="attach" size={24} color={C.primary} /></Pressable>
            )}
            <View style={{ flex: 1 }} />
            {t.status === 'Sent' && <Soft title="Mark solved" disabled={busy} onPress={() => run(() => staff.solveTicket(t.id))} />}
          </View>
        </Card>
      ))}
      {data && !list.length && <View style={{ alignItems: 'center', gap: 8, paddingTop: 24 }}><Scene name="calm" width={190} /><T c={C.mute}>{tab === 'Open' ? 'Nothing open' : 'Nothing solved yet'}</T></View>}
    </Screen>
  );
}
