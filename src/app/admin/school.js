// The school's own details and its period timings.
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, T, Button, Chips, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, useLoad } from '../../ui/teacher';
import { Field } from '../../ui/adminKit';
import SchoolArt from '../../ui/schoolArt';
import SchoolPlace from '../../ui/SchoolPlace';
import ClockPicker, { niceTime } from '../../ui/ClockPicker';
import { say } from '../../ui/pick';
import { office } from '../../adminData';
import { bell } from '../../academics';
import { useStore } from '../../store';

const BOARDS = ['CBSE', 'ICSE', 'State board', 'IB', 'Other'];
const FIELDS = [
  ['name', 'School name', 60], ['principal', 'Principal'], ['address', 'Address'], ['phone', 'Phone', 30, 'phone-pad'],
  ['email', 'Email', 120, 'email-address'], ['website', 'Website'], ['session', 'Session (April to March)', 20],
  ['affiliation_no', 'Affiliation no.', 30], ['udise', 'UDISE code', 20],
];
const NUMBERS = [['periods', 'Periods a day', 1, 12], ['period_mins', 'Minutes each', 20, 90], ['lunch_after', 'Lunch after', 0, 12], ['lunch_mins', 'Lunch minutes', 0, 90]];

export default function School() {
  const job = useCallback(() => office.school(), []);
  const { data, error, load } = useLoad(job);
  const { celebrate } = useStore();
  const [form, setForm] = useState(null);
  const [clock, setClock] = useState(false);
  const [busy, setBusy] = useState(false);
  if (data && !form) setForm(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v ?? '')])));
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const lat = form?.lat ? Number(form.lat) : null;
  const lng = form?.lng ? Number(form.lng) : null;
  const at = useMemo(() => (lat !== null && lng !== null ? { lat, lng } : null), [lat, lng]);
  const place = useCallback((spot, address) => setForm((f) => ({ ...f, lat: String(spot.lat), lng: String(spot.lng), ...(address ? { address } : null) })), []);

  const timing = form && Object.fromEntries(NUMBERS.map(([k]) => [k, Number(form[k])]));
  const valid = form && form.name.trim() && NUMBERS.every(([k, , min, max]) => form[k] !== '' && timing[k] >= min && timing[k] <= max);
  const day = valid ? bell({ ...timing, day_start: form.day_start }) : [];

  const save = async () => {
    setBusy(true);
    try {
      await office.saveSchool({ ...form, ...timing, lat, lng });
      celebrate('School saved', form.name);
      if (router.canGoBack()) router.back();
      else router.replace('/admin');
    } catch (e) { say('Not saved', e.message); }
    setBusy(false);
  };

  return (
    <Screen title="School profile" back>
      <SchoolArt name="school" width={170} />
      <Loading data={data} error={error} onRetry={load} />
      {form && (
        <>
          {FIELDS.map(([key, label, max = 200, keyboardType]) => (
            <Field key={key} label={label} value={form[key]} onChangeText={set(key)} maxLength={max} keyboardType={keyboardType} autoCapitalize={keyboardType === 'email-address' || key === 'website' ? 'none' : 'sentences'} />
          ))}
          <SchoolPlace at={at} address={form.address} onChange={place} />
          <T s={12} c={C.mute}>Board</T>
          <Chips items={BOARDS} value={form.board} onChange={set('board')} />
          <T s={17} w="b">School timings</T>
          <Card style={{ gap: 12 }}>
            <Button icon="time-outline" title={`Starts ${niceTime(form.day_start)}`} onPress={() => setClock(!clock)} />
            {clock && <ClockPicker value={form.day_start} onChange={set('day_start')} />}
            {[NUMBERS.slice(0, 2), NUMBERS.slice(2)].map((pair) => (
              <View key={pair[0][0]} style={st.row}>
                {pair.map(([key, label]) => <Field key={key} label={label} value={form[key]} onChangeText={(t) => set(key)(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} style={{ flex: 1, minWidth: 0 }} />)}
              </View>
            ))}
            {day.length > 0 && <T s={12} c={C.mute} style={{ textAlign: 'center' }}>{`School day ${niceTime(form.day_start)} to ${niceTime(day[day.length - 1].end)}`}</T>}
          </Card>
          <Button icon="checkmark" title={busy ? 'Saving…' : 'Save'} disabled={!valid || busy} onPress={save} />
        </>
      )}
    </Screen>
  );
}
