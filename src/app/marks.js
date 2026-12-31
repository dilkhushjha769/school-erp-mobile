import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Screen, Card, T, Chips, Badge, st } from '../ui/kit';
import ReportCards from '../ui/ReportCards';
import { C, SUBJECTS } from '../ui/theme';
import { marks, MAX } from '../data';

const R = 62, LEN = 2 * Math.PI * R;

export default function Marks() {
  const [exam, setExam] = useState('Half yearly');
  const list = Object.entries(marks[exam]);
  const percent = Math.round((list.reduce((n, [, v]) => n + v, 0) / (list.length * MAX)) * 100);
  return (
    <Screen title="Marks" back>
      <ReportCards />
      <Chips items={Object.keys(marks)} value={exam} onChange={setExam} />
      <Card style={{ alignItems: 'center' }}>
        <View style={{ width: 150, height: 150, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={150} height={150} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={75} cy={75} r={R} stroke={C.line} strokeWidth={14} fill="none" />
            <Circle cx={75} cy={75} r={R} stroke={C.primary} strokeWidth={14} fill="none" strokeLinecap="round" strokeDasharray={`${(LEN * percent) / 100} ${LEN}`} />
          </Svg>
          <T s={32} w="b">{percent}%</T>
          <T s={12} c={C.mute}>Overall</T>
        </View>
      </Card>
      {list.map(([id, v]) => (
        <Card key={id} style={st.row}>
          <Badge subject={id} size={40} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T w="m" s={14}>{SUBJECTS[id].name}</T>
              <T w="b" s={14}>{`${v}/${MAX}`}</T>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line }}>
              <View style={{ height: 6, borderRadius: 3, width: `${(v / MAX) * 100}%`, backgroundColor: SUBJECTS[id].color }} />
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
