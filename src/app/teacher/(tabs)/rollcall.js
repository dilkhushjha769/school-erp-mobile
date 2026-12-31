import { useCallback } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, st } from '../../../ui/kit';
import Ring from '../../../ui/Ring';
import AutoTime from '../../../ui/AutoTime';
import { C } from '../../../ui/theme';
import { Loading, Empty, useLoad } from '../../../ui/teacher';
import { staff, today } from '../../../staff';
import { dayIso } from '../../../ui/dates';
import { useStore } from '../../../store';

// The attendance panel: every class at a glance, one tap to open it.
export default function RollCall() {
  const { role } = useStore();
  const job = useCallback(() => staff.classes(dayIso(today())), []);
  const { data, error, load, run } = useLoad(job);
  const classes = (data ?? []).filter((c) => c.incharge !== false);
  const hours = classes.find((c) => c.auto);

  return (
    <Screen title="Attendance">
      <View style={[st.row, { backgroundColor: C.ink, borderRadius: 20, padding: 18, gap: 14 }]}>
        <Ionicons name="camera" size={30} color={C.bus} />
        <View style={{ flex: 1 }}>
          <T s={12} c="#C5CAE8">Camera takes it by itself</T>
          <T s={20} w="b" c="#fff">{hours ? `${hours.auto} – ${hours.until}` : 'Off'}</T>
        </View>
      </View>

      <Loading data={data} error={error} onRetry={load} />

      {classes.map((c) => {
        const done = c.students > 0 && c.marked >= c.students;
        const [text, color] = done ? ['Done', C.good]
          : c.marked ? [`${c.students - c.marked} to check`, C.warn]
          : ['Not marked', C.mute];
        return (
          <Card key={c.cls} style={[st.row, { gap: 14 }]}
            onPress={() => router.push({ pathname: '/teacher/attendance', params: { cls: c.cls } })}>
            <Ring value={c.students ? c.present / c.students : 0} size={64} width={7} color={C.good} label={`${c.present} of ${c.students} present`}>
              <T s={13} w="b">{`${c.present}/${c.students}`}</T>
            </Ring>
            <View style={{ flex: 1, gap: 2 }}>
              <T s={17} w="b">{c.cls}</T>
              <T s={13} w="m" c={color}>{text}</T>
              {c.photos > 0 && <T s={11} c={C.mute}>{`${c.photos} of ${c.shots} photos`}</T>}
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.mute} />
          </Card>
        );
      })}
      {data && !classes.length && <Empty text="No class in your charge." />}

      {role === 'admin' && classes.length > 0 && (
        <AutoTime classes={classes.map((c) => c.cls)} onSave={(window) => run(() => staff.schedule(window))} />
      )}
    </Screen>
  );
}
