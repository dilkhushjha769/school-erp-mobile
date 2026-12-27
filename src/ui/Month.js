import { View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, T } from './kit';
import { C } from './theme';
import { NOW } from '../data';
import { MONTHS, monthCells } from './dates';

const Arrow = ({ icon, label, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !onPress }} disabled={!onPress} onPress={onPress}
    style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', opacity: onPress ? 1 : 0.35 }}>
    <Ionicons name={icon} size={20} color={C.ink} />
  </Pressable>
);

// Shows the demo month unless year and month are given. Pass onPrev/onNext to navigate.
export default function Month({ year = NOW.year, month = 11, cell, selected, onSelect, nav, onPrev, onNext }) {
  const name = MONTHS[month];
  return (
    <Card style={{ padding: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T w="b" style={{ flex: 1, padding: 6 }}>{`${name} ${year}`}</T>
        {nav && <Arrow icon="chevron-back" label="Previous month" onPress={onPrev} />}
        {nav && <Arrow icon="chevron-forward" label="Next month" onPress={onNext} />}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <T key={i} s={11} c={C.mute} style={{ width: '14.28%', textAlign: 'center', paddingVertical: 6 }}>{d}</T>
        ))}
        {monthCells(year, month).map((d, i) => {
          const m = d ? cell(d) : null;
          return (
            <Pressable key={i} disabled={!d || !onSelect} onPress={() => onSelect(d)} accessibilityLabel={d ? `${d} ${name}${m?.label ? `, ${m.label}` : ''}` : undefined}
              style={{ width: '14.28%', height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: m?.bg,
                borderWidth: 2, borderColor: d && d === (selected ?? NOW.date) ? C.ink : 'transparent' }}>
                <T s={13} w={m ? 'b' : 'r'} c={m?.fg ?? (i % 7 > 4 ? C.mute : C.ink)}>{d}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}
