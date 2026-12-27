import { View, Image } from 'react-native';
import { T } from './kit';
import { C } from './theme';

export default function Avatar({ profile, size = 44, color = C.primary, textColor = '#fff' }) {
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (profile.photo) return <Image source={{ uri: profile.photo }} style={[box, { backgroundColor: C.line }]} />;
  return (
    <View style={[box, { backgroundColor: color, alignItems: 'center', justifyContent: 'center' }]}>
      <T w="b" s={size / 3} c={textColor}>{profile.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</T>
    </View>
  );
}
