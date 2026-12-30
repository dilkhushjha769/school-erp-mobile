import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { T, Chips } from './kit';
import { C } from './theme';

const SIZE = 232;
const pad = (n) => String(n).padStart(2, '0');
export const niceTime = (value) => {
  const [h, m] = value.split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
};

// A clock face: tap the hour, then the minute. `value` is 24-hour "HH:MM".
export default function ClockPicker({ value, onChange }) {
  const [part, setPart] = useState('hour');
  const [h, m] = value.split(':').map(Number);
  const hour12 = h % 12 || 12;
  const set = (hour, minute, pm) => onChange(`${pad((hour % 12) + (pm ? 12 : 0))}:${pad(minute)}`);
  const hours = part === 'hour';
  const turn = hours ? (hour12 % 12) / 12 : m / 60;
  const digit = (id, text) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`Choose ${id}`} accessibilityState={{ selected: part === id }} onPress={() => setPart(id)}
      style={{ paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: part === id ? C.soft : C.bg }}>
      <T s={28} w="b" c={part === id ? C.primary : C.ink}>{text}</T>
    </Pressable>
  );
  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {digit('hour', pad(hour12))}
        <T s={28} w="b">:</T>
        {digit('minute', pad(m))}
        <View style={{ marginLeft: 8 }}><Chips items={['AM', 'PM']} value={h < 12 ? 'AM' : 'PM'} onChange={(v) => set(hour12, m, v === 'PM')} /></View>
      </View>
      <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: C.bg }}>
        {/* The hand is as wide as the face and turns about its middle; only its top half is painted. */}
        <View pointerEvents="none" style={{ position: 'absolute', width: SIZE, height: SIZE, alignItems: 'center', transform: [{ rotate: `${turn * 360}deg` }] }}>
          <View style={{ position: 'absolute', top: 30, width: 2, height: SIZE / 2 - 30, backgroundColor: C.primary }} />
        </View>
        <View style={{ position: 'absolute', left: SIZE / 2 - 4, top: SIZE / 2 - 4, width: 8, height: 8, borderRadius: 4, backgroundColor: C.primary }} />
        {Array.from({ length: 12 }, (_, i) => {
          const n = hours ? i || 12 : i * 5;
          const on = hours ? n === hour12 : n === m;
          const angle = (i / 12) * 2 * Math.PI;
          return (
            <Pressable key={`${part}${n}`} accessibilityRole="button" accessibilityLabel={hours ? `${n} o'clock` : `${n} minutes`} accessibilityState={{ selected: on }}
              onPress={() => { if (hours) { set(n, m, h >= 12); setPart('minute'); } else set(hour12, n, h >= 12); }}
              style={{ position: 'absolute', width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.primary : 'transparent',
                left: SIZE / 2 - 20 + Math.sin(angle) * (SIZE / 2 - 24), top: SIZE / 2 - 20 - Math.cos(angle) * (SIZE / 2 - 24) }}>
              <T s={14} w="m" c={on ? '#fff' : C.ink}>{hours ? n : pad(n)}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
