// The list that drops down under a book name while it is being typed.
// With `chosen` (a set of book keys) it is a tick list: several books can be picked from it.
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, st } from './kit';
import { Cover } from './libraryArt';
import { useSettled } from './libraryKit';
import { suggestBooks, bookKey } from './bookSearch';
import { C } from './theme';

export default function BookSuggest({ query, onPick, chosen }) {
  const q = useSettled(query.trim(), 400);
  const [found, setFound] = useState({ q: '', list: [], error: '' });
  const wanted = q.length >= 3;

  useEffect(() => {
    if (!wanted) return;
    const stop = new AbortController(); // an older, slower answer must not replace a newer one
    suggestBooks(q, stop.signal)
      .then((list) => { if (!stop.signal.aborted) setFound({ q, list, error: '' }); })
      .catch((e) => { if (!stop.signal.aborted) setFound({ q, list: [], error: e.message }); });
    return () => stop.abort();
  }, [q, wanted]);

  if (query.trim().length < 3) return null;
  // The loader starts with the first key press, not only once the request is sent.
  if (query.trim() !== q || found.q !== q) {
    return (
      <View accessibilityRole="progressbar" accessibilityLabel="Searching books" style={[st.row, { justifyContent: 'center', gap: 8, paddingVertical: 10 }]}>
        <ActivityIndicator color={C.primary} />
        <T s={12} c={C.mute}>Searching books…</T>
      </View>
    );
  }
  if (!found.list.length) return <T s={12} c={C.mute}>{found.error || 'No match found. You can type the details.'}</T>;
  return (
    <View style={{ gap: 6 }}>
      {found.list.map((b) => (
        <Card key={`${b.title}|${b.author}|${b.isbn}`} style={[st.row, { backgroundColor: C.bg, padding: 10, gap: 10 }]} onPress={() => onPick(b)}>
          <Cover title={b.title} url={b.cover_url} width={34} />
          <View style={{ flex: 1 }}>
            <T s={14} w="m" numberOfLines={2}>{b.title}</T>
            <T s={12} c={C.mute} numberOfLines={1}>{[b.author, b.price ? `₹${b.price}` : ''].filter(Boolean).join(' · ')}</T>
          </View>
          {chosen && <Ionicons name={chosen.has(bookKey(b)) ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={chosen.has(bookKey(b)) ? C.good : C.mute} />}
        </Card>
      ))}
    </View>
  );
}
