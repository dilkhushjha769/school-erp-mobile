import { View } from 'react-native';
import { Screen, Card, T } from '../ui/kit';
import { C } from '../ui/theme';
import { attendance } from '../data';
import Month from '../ui/Month';

const kind = { P: ['Present', C.good, '#DFF4EC'], L: ['Late', C.warn, '#FFF0D6'], A: ['Absent', C.bad, '#FCE5E3'] };

export default function Attendance() {
  const all = Object.values(attendance);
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
      <Month cell={(d) => attendance[d] && { bg: kind[attendance[d]][2], fg: kind[attendance[d]][1], label: kind[attendance[d]][0] }} />
    </Screen>
  );
}
