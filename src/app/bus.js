import { useEffect, useState } from 'react';
import { View, Pressable, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, st } from '../ui/kit';
import { C } from '../ui/theme';
import { stops, bus } from '../data';
import Map3D from '../ui/Map3D';

// Real 3D map; the bus movement is simulated until a driver app sends GPS.
export default function Bus() {
  const [p, setP] = useState(0.35); // position along the route, 0 to stops.length - 1
  useEffect(() => {
    const id = setInterval(() => setP((v) => (v >= stops.length - 1 ? 0 : v + 0.02)), 500);
    return () => clearInterval(id);
  }, []);
  const i = Math.min(Math.floor(p), stops.length - 2);
  const a = stops[i], b = stops[i + 1], t = p - i;
  const position = { lng: a.lng + (b.lng - a.lng) * t, lat: a.lat + (b.lat - a.lat) * t };

  return (
    <Screen title="Bus tracking" back>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <Map3D stops={stops} position={position} />
      </Card>

      <T s={12} c={C.mute}>Demo movement, not live GPS</T>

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
