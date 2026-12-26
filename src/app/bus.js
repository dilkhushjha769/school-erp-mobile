import { useEffect, useState } from 'react';
import { View, Pressable, Linking } from 'react-native';
import Svg, { Path, Polyline, Circle, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, st } from '../ui/kit';
import { C } from '../ui/theme';
import { stops, bus } from '../data';

// Illustrated route. Swap for react-native-maps and live GPS when the backend is ready.
export default function Bus() {
  const [p, setP] = useState(0.35); // position along the route, 0 to stops.length - 1
  useEffect(() => {
    const id = setInterval(() => setP((v) => (v >= stops.length - 1 ? 0 : v + 0.02)), 500);
    return () => clearInterval(id);
  }, []);
  const i = Math.min(Math.floor(p), stops.length - 2);
  const a = stops[i], b = stops[i + 1], t = p - i;
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  const line = stops.map((s) => `${s.x},${s.y}`).join(' ');

  return (
    <Screen title="Bus tracking" back>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <Svg width="100%" height={270} viewBox="0 0 330 270">
          <Rect width={330} height={270} fill="#E8ECF6" />
          <Path d="M0 100H330 M0 195H330 M75 0V270 M165 0V270 M255 0V270" stroke="#fff" strokeWidth={9} />
          <Polyline points={line} stroke={C.primary} strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {stops.map((s, n) => <Circle key={s.name} cx={s.x} cy={s.y} r={7} fill={n === stops.length - 1 ? C.ink : '#fff'} stroke={C.primary} strokeWidth={3} />)}
          <Circle cx={x} cy={y} r={16} fill={C.bus} stroke={C.ink} strokeWidth={3} />
          <Rect x={x - 7} y={y - 6} width={14} height={11} rx={2} fill={C.ink} />
          <Rect x={x - 5} y={y - 4} width={10} height={4} fill={C.bus} />
        </Svg>
      </Card>

      <Card style={st.row}>
        <View style={{ flex: 1 }}>
          <T s={12} c={C.mute}>Next stop</T>
          <T s={20} w="b">{b.name}</T>
          <T s={13} c={C.mute}>{`Due ${b.time}`}</T>
        </View>
        <Pressable accessibilityLabel={`Call driver ${bus.driver}`} onPress={() => Linking.openURL(`tel:${bus.phone}`)}
          style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.good, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="call" size={22} color="#fff" />
        </Pressable>
      </Card>

      <Card>
        {stops.map((s, n) => (
          <View key={s.name} style={[st.row, { minHeight: 44 }]}>
            <Ionicons name={n <= p ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={n <= p ? C.good : C.mute} />
            <T w={n === stops.length - 1 ? 'b' : 'r'} style={{ flex: 1 }}>{s.name}</T>
            <T s={13} c={C.mute}>{s.time}</T>
          </View>
        ))}
      </Card>
      <T s={12} c={C.mute} style={{ textAlign: 'center' }}>{`${bus.number}, driver ${bus.driver}`}</T>
    </Screen>
  );
}
