import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Card, T, Button, Chips, st } from './kit';
import { Soft } from './teacher';
import { Appear } from './motion';
import ClockPicker, { niceTime } from './ClockPicker';
import { C } from './theme';

const ALL = 'All classes';

// Admin only: the hours in which the camera takes attendance by itself.
export default function AutoTime({ classes, onSave }) {
  const [cls, setCls] = useState(ALL);
  const [time, setTime] = useState({ from: '09:00', until: '11:00' });
  const [open, setOpen] = useState(null);
  const send = (on) => onSave({ ...(cls === ALL ? { all: true } : { cls }), time: on ? time.from : null, until: on ? time.until : null });
  return (
    <Card style={{ gap: 12 }}>
      <T w="b">Camera hours</T>
      <Chips items={[ALL, ...classes]} value={cls} onChange={setCls} />
      <View style={st.row}>
        {[['from', 'From'], ['until', 'Till']].map(([key, label]) => (
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${label} ${niceTime(time[key])}`} accessibilityState={{ expanded: open === key }}
            onPress={() => setOpen(open === key ? null : key)}
            style={{ flex: 1, minWidth: 0, borderRadius: 14, paddingVertical: 8, alignItems: 'center', borderWidth: 2, backgroundColor: C.bg, borderColor: open === key ? C.primary : C.bg }}>
            <T s={11} c={C.mute}>{label}</T>
            <T s={17} w="b">{niceTime(time[key])}</T>
          </Pressable>
        ))}
      </View>
      {open && <Appear key={open}><ClockPicker value={time[open]} onChange={(v) => setTime((t) => ({ ...t, [open]: v }))} /></Appear>}
      {time.until <= time.from && <T s={12} c={C.bad} style={{ textAlign: 'center' }}>Till must be after From</T>}
      <Button title="Save" disabled={time.until <= time.from} onPress={() => { setOpen(null); send(true); }} />
      <Soft title="Turn off" color={C.bad} style={{ backgroundColor: 'transparent' }} onPress={() => send(false)} />
    </Card>
  );
}
