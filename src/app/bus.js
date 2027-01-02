// The student's bus panel. The position is simulated until a driver app sends GPS.
import { useEffect, useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../ui/kit';
import { useLoad, input, niceDay } from '../ui/teacher';
import { Appear } from '../ui/motion';
import { Scene, BusIcon } from '../ui/busArt';
import { Sheet, Qr } from '../ui/financeSheets';
import { say } from '../ui/pick';
import { dayIso } from '../ui/dates';
import { stops, bus } from '../data';
import { busData } from '../busData';
import { today } from '../staff';
import { useStore } from '../store';
import { C } from '../ui/theme';

const TRIPS = [['morning', 'Morning', 'sunny'], ['afternoon', 'Afternoon', 'partly-sunny']];
const day = (offset) => { const d = today(); d.setDate(d.getDate() + offset); return dayIso(d); };
const call = (phone) => Linking.openURL(`tel:${phone}`).catch(() => say('Call', phone));

export default function Bus() {
  const { profile, addTicket } = useStore();
  const { data: skips, error, busy, load, run } = useLoad(busData.mine);
  const [sheet, setSheet] = useState(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [p, setP] = useState(0.35);
  useEffect(() => {
    const id = setInterval(() => setP((v) => (v >= stops.length - 1 ? 0 : v + 0.02)), 500);
    return () => clearInterval(id);
  }, []);
  const next = stops[Math.min(Math.floor(p) + 1, stops.length - 1)];
  const route = profile?.route || 'School bus';
  const off = (date, trip) => !!skips?.some((s) => s.on_date === date && s.trip === trip);
  const offToday = TRIPS.filter(([id]) => off(day(0), id)).length;
  const close = () => { setSheet(null); setText(''); };

  // Both kinds of request go to the school as a bus message.
  const send = async (message) => {
    setSending(true);
    const sent = await addTicket({ kind: 'Complaint', topic: 'Bus', text: message.slice(0, 300), mood: null, file: null });
    setSending(false);
    if (sent) close();
  };
  const share = () => Share.share({ message: `${route}, bus ${bus.number}. Driver ${bus.driver}, ${bus.phone}` })
    .catch(() => say('Bus details', `${bus.number}, ${bus.driver}, ${bus.phone}`));

  const tiles = [
    ['map', 'Live map', () => router.push('/bus-map')],
    ['skip', 'Not riding', () => setSheet('skip')],
    ['pass', 'Bus pass', () => setSheet('pass')],
    ['driver', 'Driver', () => setSheet('driver')],
    ['stops', 'Stops', () => setSheet('stops')],
    ['change', 'Change stop', () => setSheet('change')],
    ['report', 'Report', () => setSheet('report')],
    ['sos', 'Emergency', () => setSheet('sos')],
  ];

  return (
    <Screen title="My bus" back right={<Pressable accessibilityLabel="Share bus details" onPress={share} style={s.round}><Ionicons name="share-social" size={20} color={C.primary} /></Pressable>}>
      <Card style={s.hero}>
        <View style={[st.row, { padding: 16, paddingBottom: 0 }]}>
          <View style={{ flex: 1 }}>
            <T s={12} c="#C5CAE8">{`${route} · Next`}</T>
            <T s={22} w="b" c="#fff" numberOfLines={1}>{next.name}</T>
          </View>
          <View style={s.pill}><T s={13} w="b">{next.time}</T></View>
        </View>
        <Scene />
      </Card>
      <View style={s.rail}>
        {stops.map((x, n) => <View key={x.name} style={[s.leg, { backgroundColor: n <= p ? C.good : C.line }]} />)}
      </View>
      <T s={11} c={C.mute} style={{ textAlign: 'center' }}>Demo movement, not live GPS</T>

      {offToday > 0 && (
        <Card style={[st.row, { backgroundColor: '#FFF0D6' }]} onPress={() => setSheet('skip')}>
          <Ionicons name="moon" size={20} color={C.warn} />
          <T s={13} w="m" c={C.warn}>{offToday === 2 ? 'Not riding today' : `Not riding this ${off(day(0), 'morning') ? 'morning' : 'afternoon'}`}</T>
        </Card>
      )}

      <View style={s.grid}>
        {tiles.map(([icon, label, open], n) => (
          <Appear key={icon} delay={n * 45} style={s.cell}>
            <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.95 }] }]}>
              <BusIcon name={icon} />
              <T s={13} w="m">{label}</T>
            </Pressable>
          </Appear>
        ))}
      </View>

      {sheet === 'skip' && (
        <Sheet title="Not riding" onClose={close}>
          {error && <Button title={`${error} Try again`} onPress={load} />}
          {[[0, 'Today'], [1, 'Tomorrow']].map(([offset, label]) => (
            <View key={label} style={{ gap: 8 }}>
              <T w="b">{`${label} · ${niceDay(day(offset))}`}</T>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {TRIPS.map(([id, name, icon]) => {
                  const skipped = off(day(offset), id);
                  return (
                    <Pressable key={id} disabled={busy || !skips} accessibilityRole="switch" accessibilityState={{ checked: !skipped }} accessibilityLabel={`${label} ${name} bus`}
                      onPress={() => run(() => busData.set({ on_date: day(offset), trip: id, riding: skipped }))}
                      style={[s.trip, { backgroundColor: skipped ? '#FCE5E3' : '#DFF4EC' }]}>
                      <Ionicons name={skipped ? 'close-circle' : icon} size={26} color={skipped ? C.bad : C.good} />
                      <T s={13} w="m">{name}</T>
                      <T s={11} c={skipped ? C.bad : C.good}>{skipped ? 'Not riding' : 'Riding'}</T>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
          <T s={12} c={C.mute} style={{ textAlign: 'center' }}>Your class teacher and the office can see this.</T>
        </Sheet>
      )}

      {sheet === 'pass' && (
        <Sheet title="Bus pass" onClose={close}>
          <View style={s.pass}>
            <T s={20} w="b" c="#fff">{profile?.name}</T>
            <T s={13} c="#C5CAE8">{[profile?.cls, profile?.roll && `Roll ${profile.roll}`, route].filter(Boolean).join(' · ')}</T>
            <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 8 }}>
              <Qr text={`BUS|${profile?.adm || profile?.name}|${route}`} size={150} label="Bus pass code" />
            </View>
            <T s={13} w="m" c={C.bus}>{profile?.adm}</T>
          </View>
        </Sheet>
      )}

      {sheet === 'driver' && (
        <Sheet title="Driver" onClose={close}>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <BusIcon name="driver" size={110} />
            <T s={20} w="b">{bus.driver}</T>
            <T s={13} c={C.mute}>{bus.number}</T>
          </View>
          <Button icon="call" title="Call" onPress={() => call(bus.phone)} />
        </Sheet>
      )}

      {sheet === 'stops' && (
        <Sheet title="Stops" onClose={close}>
          {stops.map((x, n) => (
            <View key={x.name} style={[st.row, { minHeight: 40 }]}>
              <Ionicons name={n <= p ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={n <= p ? C.good : C.mute} />
              <T w={x === next ? 'b' : 'r'} style={{ flex: 1 }}>{x.name}</T>
              <T s={13} c={C.mute}>{x.time}</T>
            </View>
          ))}
        </Sheet>
      )}

      {(sheet === 'change' || sheet === 'report') && (
        <Sheet title={sheet === 'change' ? 'Change stop' : 'Report'} onClose={close}>
          <View style={{ alignItems: 'center' }}><BusIcon name={sheet} size={90} /></View>
          {sheet === 'report' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
              {['Bus was late', 'Bus did not come', 'Rash driving', 'Left something'].map((q) => (
                <Pressable key={q} onPress={() => setText(q)} style={[st.chip, { backgroundColor: text === q ? C.ink : C.bg }]}>
                  <T s={13} w="m" c={text === q ? '#fff' : C.mute}>{q}</T>
                </Pressable>
              ))}
            </View>
          )}
          <TextInput style={input} value={text} onChangeText={setText} maxLength={260} placeholderTextColor={C.mute}
            placeholder={sheet === 'change' ? 'New stop name' : 'What happened?'} accessibilityLabel={sheet === 'change' ? 'New stop name' : 'What happened?'} />
          <Button icon="paper-plane" title={sending ? 'Sending' : 'Send to school'} disabled={sending || !text.trim()}
            onPress={() => send(sheet === 'change' ? `Please change my bus stop to: ${text.trim()}` : text.trim())} />
        </Sheet>
      )}

      {sheet === 'sos' && (
        <Sheet title="Emergency" onClose={close}>
          <View style={{ alignItems: 'center' }}><BusIcon name="sos" size={110} /></View>
          <Button icon="call" title="Call 112" style={{ backgroundColor: C.bad }} onPress={() => call('112')} />
          <Button icon="bus" title="Call bus driver" onPress={() => call(bus.phone)} />
        </Sheet>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  hero: { padding: 0, overflow: 'hidden', backgroundColor: C.ink },
  pill: { backgroundColor: C.bus, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
  rail: { flexDirection: 'row', gap: 4 },
  leg: { flex: 1, height: 6, borderRadius: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%', flexGrow: 1 },
  tile: { backgroundColor: C.card, borderRadius: 22, alignItems: 'center', paddingVertical: 16, gap: 8 },
  trip: { flex: 1, borderRadius: 18, alignItems: 'center', paddingVertical: 14, gap: 4 },
  pass: { backgroundColor: C.ink, borderRadius: 24, padding: 20, alignItems: 'center', gap: 8 },
});
