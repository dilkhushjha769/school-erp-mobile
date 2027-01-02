// The stops of a bus route, added one by one from place suggestions.
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, st } from './kit';
import { C } from './theme';
import PlaceSearch from './PlaceSearch';

export default function StopsField({ value, near, onChange }) {
  const stops = value.split(',').map((x) => x.trim()).filter(Boolean);
  const add = (p) => {
    const name = p.name.replace(/,/g, ' ');
    const next = [...stops, name].join(', ');
    if (!stops.includes(name) && next.length <= 300) onChange(next);
  };
  return (
    <View style={{ gap: 8 }}>
      <PlaceSearch label="Add a stop" placeholder="Search a road, area or landmark" near={near} onPick={add} />
      {stops.map((name, i) => (
        <View key={`${name}-${i}`} style={[st.row, { backgroundColor: C.card, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12 }]}>
          <T s={12} w="b" c={C.primary}>{i + 1}</T>
          <T s={13} style={{ flex: 1 }}>{name}</T>
          <Pressable accessibilityLabel={`Remove ${name}`} hitSlop={10} onPress={() => onChange(stops.filter((_, n) => n !== i).join(', '))}>
            <Ionicons name="close" size={18} color={C.mute} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}
