// Bus routes: the bus, the driver and who rides. Students are put on a route from their own page.
import { useCallback, useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, Soft, useLoad } from '../../ui/teacher';
import { Add, Field } from '../../ui/adminKit';
import { Scene } from '../../ui/adminArt';
import { ask } from '../../ui/pick';
import StopsField from '../../ui/StopsField';
import { office } from '../../adminData';

const FIELDS = [['name', 'Route name', 'Route 7'], ['bus_no', 'Bus number', 'PB 10 AB 1234'], ['driver', 'Driver', ''], ['driver_phone', 'Driver phone', ''], ['pickup', 'First pickup', '07:15']];

export default function Bus() {
  const job = useCallback(() => office.routes(), []);
  const { data, error, load, run, busy } = useLoad(job);
  const [form, setForm] = useState(null);
  const school = useLoad(useCallback(() => office.school(), [])).data;
  // Stops near the school are suggested first.
  const near = useMemo(() => (school?.lat != null ? { lat: school.lat, lng: school.lng } : null), [school]);

  const save = async () => {
    const { riders, away, ...route } = form;
    if (await run(() => office.saveRoute({ ...route, name: route.name.trim() }))) setForm(null);
  };
  const remove = async () => {
    if (await ask(`Remove ${form.name}?`, 'Its students will have no route.', 'Remove') && await run(() => office.removeRoute(form.id))) setForm(null);
  };

  return (
    <Screen title="Bus" back right={<Add label="Add route" onPress={() => setForm({ name: '', bus_no: '', driver: '', driver_phone: '', pickup: '', stops: '' })} />}>
      <Scene name="bus" width={170} />
      {form && (
        <Card style={{ gap: 10, backgroundColor: C.soft }}>
          {FIELDS.map(([key, label, hint]) => (
            <Field key={key} label={label} placeholder={hint} value={form[key]} onChangeText={(v) => setForm({ ...form, [key]: v })}
              keyboardType={key === 'driver_phone' ? 'phone-pad' : 'default'} maxLength={key === 'name' ? 40 : 60} />
          ))}
          <StopsField value={form.stops ?? ''} near={near} onChange={(stops) => setForm((f) => ({ ...f, stops }))} />
          <Button icon="checkmark" title="Save" disabled={!form.name.trim() || busy} onPress={save} />
          <View style={st.row}>
            <Soft title="Cancel" onPress={() => setForm(null)} style={{ flex: 1, backgroundColor: C.card }} />
            {form.id && <Soft title="Remove" color={C.bad} onPress={remove} style={{ backgroundColor: C.card }} />}
          </View>
        </Card>
      )}
      <Loading data={data} error={error} onRetry={load} />
      {data?.map((r) => (
        <Card key={r.id} style={{ gap: 10 }} onPress={() => setForm(r)}>
          <View style={st.row}>
            <View style={{ width: 46, height: 46, borderRadius: 16, backgroundColor: C.bus, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="bus" size={24} color={C.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="b" s={16}>{r.name}</T>
              <T s={12} c={C.mute} numberOfLines={1}>{[r.bus_no, r.driver, r.pickup].filter(Boolean).join(' · ') || 'Tap to add details'}</T>
            </View>
            {!!r.driver_phone && (
              <Pressable accessibilityLabel={`Call ${r.driver || 'driver'}`} hitSlop={10} onPress={() => Linking.openURL(`tel:${r.driver_phone.replace(/[^\d+]/g, '')}`)}>
                <Ionicons name="call" size={22} color={C.good} />
              </Pressable>
            )}
          </View>
          <View style={[st.row, { gap: 16 }]}>
            <T s={13} w="m">{`${r.riders} riding`}</T>
            {r.away > 0 && <T s={13} w="m" c={C.bad}>{`${r.away} not coming today`}</T>}
          </View>
          {!!r.stops && <T s={12} c={C.mute}>{r.stops}</T>}
        </Card>
      ))}
      {data && !data.length && !form && <T c={C.mute} style={{ textAlign: 'center' }}>Tap + to add a route</T>}
    </Screen>
  );
}
