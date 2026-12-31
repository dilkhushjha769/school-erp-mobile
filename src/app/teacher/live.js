import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, T, Button, Chips } from '../../ui/kit';
import { C } from '../../ui/theme';
import LiveView from '../../ui/LiveView';
import { live } from '../../api';
import { staff } from '../../staff';
import { useStore } from '../../store';

const MOVES = [['left', 'chevron-back', 'Turn left'], ['up', 'chevron-up', 'Tilt up'], ['down', 'chevron-down', 'Tilt down'],
  ['right', 'chevron-forward', 'Turn right'], ['zoom_in', 'add', 'Zoom in'], ['zoom_out', 'remove', 'Zoom out']];

export default function LiveCamera() {
  const { cls } = useLocalSearchParams();
  const { role } = useStore();
  const [urls, setUrls] = useState(null);
  const [cam, setCam] = useState('Camera 1');
  const [error, setError] = useState(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let active = true;
    staff.live(cls)
      .then((r) => { if (active) setUrls(r.urls); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [cls, tries]);

  // A ticket lasts 10 minutes, after which the picture stops.
  useEffect(() => {
    if (!urls?.length) return;
    const id = setTimeout(() => setError('Paused after 10 minutes'), 600_000);
    return () => clearTimeout(id);
  }, [urls]);

  const retry = useCallback(() => { setError(null); setUrls(null); setTries((n) => n + 1); }, []);
  const url = urls?.[Number(cam.split(' ')[1]) - 1];
  const showing = !!url && !error;
  const move = (dir) => fetch(`${url.replace('/live?', '/ptz?')}&dir=${dir}`).catch(() => {});

  return (
    <Screen title={cls} back footer={(
      <View style={{ padding: 16, backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line }}>
        <Button icon="scan" title="Take attendance" onPress={() => router.dismissTo({ pathname: '/teacher/attendance', params: { cls, scan: '1' } })} />
      </View>
    )}>
      {urls?.length > 1 && <Chips items={urls.map((_, i) => `Camera ${i + 1}`)} value={cam} onChange={(c) => { setCam(c); setError(null); }} />}

      <View style={s.player}>
        {showing ? (
          <>
            <View style={{ alignSelf: 'stretch', flex: 1 }}>
              <LiveView key={url} url={url} onError={() => setError('No picture. Join the school Wi-Fi.')} />
            </View>
            <View style={s.badge}>
              <View style={s.dot} />
              <T s={11} w="b" c="#fff">LIVE</T>
            </View>
          </>
        ) : !urls && !error ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <View style={{ alignItems: 'center', gap: 10, padding: 24 }}>
            <Ionicons name="videocam-off-outline" size={44} color="#fff" />
            <T c="#fff" w="m" style={{ textAlign: 'center' }}>{error ?? (live ? 'No camera for this class' : 'No camera in the demo')}</T>
          </View>
        )}
      </View>

      {error && <Button icon="refresh" title="Try again" onPress={retry} />}

      {role === 'admin' && showing && (
        <View style={s.moves}>
          {MOVES.map(([dir, icon, label]) => (
            <Pressable key={dir} accessibilityRole="button" accessibilityLabel={label} onPress={() => move(dir)}
              style={({ pressed }) => [s.move, pressed && { backgroundColor: C.soft }]}>
              <Ionicons name={icon} size={22} color={C.ink} />
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  player: { aspectRatio: 4 / 3, borderRadius: 24, overflow: 'hidden', backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.bad },
  moves: { flexDirection: 'row', justifyContent: 'space-between' },
  move: { width: 48, height: 48, borderRadius: 16, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
});
