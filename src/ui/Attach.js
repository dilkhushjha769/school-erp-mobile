import { View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T } from './kit';
import { C } from './theme';
import { pickFile, takePhoto } from './pick';

// Two big buttons: camera or file. No menus to learn.
export default function Attach({ onFile }) {
  const run = (pick) => async () => { const f = await pick(); if (f) onFile(f); };
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {[['camera-outline', 'Camera', takePhoto], ['folder-open-outline', 'File', pickFile]].map(([icon, label, pick]) => (
        <Pressable key={label} accessibilityRole="button" onPress={run(pick)}
          style={({ pressed }) => ({ flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: C.soft, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name={icon} size={20} color={C.primary} />
          <T s={14} w="m" c={C.primary}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}
