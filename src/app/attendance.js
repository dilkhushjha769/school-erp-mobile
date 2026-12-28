import { useState } from 'react';
import { View } from 'react-native';
import { Screen, Card, T } from '../ui/kit';
import { C } from '../ui/theme';
import Month from '../ui/Month';
import { iso } from '../ui/dates';
import { today } from '../staff';
import { useStore } from '../store';

const kind = { P: ['Present', C.good, '#DFF4EC'], L: ['Late', C.warn, '#FFF0D6'], A: ['Absent', C.bad, '#FCE5E3'] };

export default function Attendance() {
  const { attendance } = useStore();
  const now = today();
  const [back, setBack] = useState(0); // months before this one
  const shown = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const year = shown.getFullYear();
  const month = shown.getMonth();
  const prefix = iso(year, month, 1).slice(0, 8);
  const all = Object.entries(attendance).filter(([d]) => d.startsWith(prefix)).map(([, v]) => v);
  return (
    <Screen title="Attendance" back>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {Object.entries(kind).map(([k, [label, color, bg]]) => (
          <Card key={k} style={{ flex: 1, backgroundColor: bg }}>
            <T s={26} w="b" c={color}>{all.filter((v) => v === k).length}</T>
            <T s={12} c={color}>{label}</T>
          </Card>
        ))}
      </View>
      <Month year={year} month={month} selected={back ? 0 : now.getDate()} nav
        onPrev={back < 11 ? () => setBack(back + 1) : undefined} onNext={back ? () => setBack(back - 1) : undefined}
        cell={(d) => { const v = attendance[iso(year, month, d)]; return v && { bg: kind[v][2], fg: kind[v][1], label: kind[v][0] }; }} />
    </Screen>
  );
}
