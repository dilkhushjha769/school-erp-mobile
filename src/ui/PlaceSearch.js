// A search box that suggests places while you type.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, T, st } from './kit';
import { C } from './theme';
import { Field } from './adminKit';
import { searchPlaces } from '../places';

export default function PlaceSearch({ label, placeholder, near, onPick }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState({ for: '', list: [], note: '' });
  const q = text.trim();

  // Waits for a pause in typing, and drops the answer to an older search.
  useEffect(() => {
    if (q.length < 3) return undefined;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const list = await searchPlaces(q, near, stop.signal);
        setFound({ for: q, list, note: list.length ? '' : 'No place found. Try the area or city name.' });
      } catch {
        if (!stop.signal.aborted) setFound({ for: q, list: [], note: 'Search needs internet. Try again.' });
      }
    }, 400);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [q, near]);

  const pick = (p) => { setText(''); onPick(p); };
  const waiting = q.length >= 3 && found.for !== q;

  return (
    <View style={{ gap: 6 }}>
      <Field label={label} placeholder={placeholder} value={text} onChangeText={setText} autoCorrect={false} maxLength={120} />
      {waiting && <T s={12} c={C.mute}>Searching…</T>}
      {q.length >= 3 && !waiting && (
        <Card style={{ padding: 6, gap: 0 }}>
          {found.list.map((p, i) => (
            <Pressable key={`${p.lat},${p.lng},${i}`} accessibilityRole="button" onPress={() => pick(p)} style={({ pressed }) => [st.row, { padding: 10, borderRadius: 12 }, pressed && { backgroundColor: C.soft }]}>
              <Ionicons name="location-outline" size={20} color={C.primary} />
              <View style={{ flex: 1 }}>
                <T s={14} w="m" numberOfLines={1}>{p.name}</T>
                {!!p.detail && <T s={11} c={C.mute} numberOfLines={2}>{p.detail}</T>}
              </View>
            </Pressable>
          ))}
          {!!found.note && <T s={12} c={C.mute} style={{ padding: 10 }}>{found.note}</T>}
        </Card>
      )}
    </View>
  );
}
