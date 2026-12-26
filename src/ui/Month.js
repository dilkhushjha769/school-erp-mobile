import { View, Pressable } from 'react-native';
import { Card, T } from './kit';
import { C } from './theme';
import { NOW } from '../data';

// December 2026 starts on a Tuesday, so one blank before day 1 (week starts Monday).
const cells = [null, ...Array.from({ length: 31 }, (_, i) => i + 1)];
while (cells.length % 7) cells.push(null);

export default function Month({ cell, selected, onSelect }) {
  return (
    <Card style={{ padding: 10 }}>
      <T w="b" style={{ padding: 6 }}>{`${NOW.month} ${NOW.year}`}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <T key={i} s={11} c={C.mute} style={{ width: '14.28%', textAlign: 'center', paddingVertical: 6 }}>{d}</T>
        ))}
        {cells.map((d, i) => {
          const m = d ? cell(d) : null;
          return (
            <Pressable key={i} disabled={!d || !onSelect} onPress={() => onSelect(d)} accessibilityLabel={d ? `${d} ${NOW.month}${m?.label ? `, ${m.label}` : ''}` : undefined}
              style={{ width: '14.28%', height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: m?.bg,
                borderWidth: 2, borderColor: d === (selected ?? NOW.date) ? C.ink : 'transparent' }}>
                <T s={13} w={m ? 'b' : 'r'} c={m?.fg ?? (i % 7 > 4 ? C.mute : C.ink)}>{d}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}
