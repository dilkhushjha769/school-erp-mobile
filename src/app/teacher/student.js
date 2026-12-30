import { useCallback } from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Section, Status, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import Ring from '../../ui/Ring';
import Avatar from '../../ui/Avatar';
import { ask } from '../../ui/pick';
import { Loading, Soft, useLoad, niceDay } from '../../ui/teacher';
import { staff } from '../../staff';

const Row = ({ icon, label, value }) => (
  <View style={st.row}>
    <Ionicons name={icon} size={20} color={C.primary} />
    <T s={13} c={C.mute} style={{ flex: 1 }}>{label}</T>
    <T s={14} w="m">{value || '-'}</T>
  </View>
);

export default function Student() {
  const { id } = useLocalSearchParams();
  const job = useCallback(() => staff.student(id), [id]);
  const { data: s, error, busy, load, run } = useLoad(job);
  const percent = s?.days ? Math.round((s.present / s.days) * 100) : null;
  const reject = async (leave) => {
    if (await ask('Reject leave?', `${s.name} will be told.`, 'Reject')) run(() => staff.decideLeave(leave.id, 'Rejected'));
  };

  return (
    <Screen title="Student" back>
      <Loading data={s} error={error} onRetry={load} />
      {s && (
        <>
          <Card style={st.row}>
            <Avatar profile={s} size={56} />
            <View style={{ flex: 1 }}>
              <T w="b" s={18}>{s.name}</T>
              <T s={12} c={C.mute}>{`${s.cls} · Roll ${s.roll}`}</T>
            </View>
            <Ring value={(percent ?? 0) / 100} size={56} width={6} color={percent == null || percent >= 75 ? C.good : C.bad}
              label={percent == null ? 'No attendance yet' : `${percent}% attendance`}>
              <T s={12} w="b">{percent == null ? '-' : `${percent}%`}</T>
            </Ring>
          </Card>

          {!!s.phone && <Button icon="call" title="Call parent" onPress={() => Linking.openURL(`tel:${s.phone.replace(/[^\d+]/g, '')}`)} />}

          <Card style={{ gap: 14 }}>
            <Row icon="person-outline" label="Parent" value={s.parent} />
            <Row icon="call-outline" label="Phone" value={s.phone} />
            <Row icon="water-outline" label="Blood group" value={s.blood} />
            <Row icon="id-card-outline" label="Admission no." value={s.adm} />
          </Card>

          {!!s.leaves.length && <Section title="Leaves" />}
          {s.leaves.map((l) => (
            <Card key={l.id} style={{ gap: 10 }}>
              <View style={st.row}>
                <View style={{ flex: 1 }}>
                  <T w="m">{l.reason}</T>
                  <T s={12} c={C.mute}>{l.from_date === l.to_date ? niceDay(l.from_date) : `${niceDay(l.from_date)} to ${niceDay(l.to_date)}`}</T>
                </View>
                <Status value={l.status} />
              </View>
              {l.status === 'Waiting' && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Soft style={{ flex: 1 }} color={C.bad} title="Reject" disabled={busy} onPress={() => reject(l)} />
                  <Soft style={{ flex: 1 }} color={C.good} title="Approve" disabled={busy} onPress={() => run(() => staff.decideLeave(l.id, 'Approved'))} />
                </View>
              )}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
