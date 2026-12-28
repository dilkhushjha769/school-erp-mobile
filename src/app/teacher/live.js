import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, Button, Chips } from '../../ui/kit';
import { C } from '../../ui/theme';
import LiveView from '../../ui/LiveView';
import { live } from '../../api';
import { staff } from '../../staff';

export default function LiveCamera() {
  const { cls } = useLocalSearchParams();
  const [urls, setUrls] = useState(null);
  const [cam, setCam] = useState('Camera 1');
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null); setUrls(null);
    staff.live(cls).then((r) => setUrls(r.urls)).catch((e) => setError(e.message));
  }, [cls]);
  useEffect(load, [load]);
  // A ticket lasts 10 minutes, after which the picture stops.
  useEffect(() => {
    if (!urls?.length) return;
    const id = setTimeout(() => setError('Live view paused after 10 minutes.'), 600_000);
    return () => clearTimeout(id);
  }, [urls]);

  const index = Number(cam.split(' ')[1]) - 1;
  const url = urls?.[index];
  return (
    <Screen title={`${cls} live`} back>
      {urls?.length > 1 && <Chips items={urls.map((_, i) => `Camera ${i + 1}`)} value={cam} onChange={(c) => { setCam(c); setError(null); }} />}
      <View style={{ aspectRatio: 4 / 3, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
        {url && !error ? (
          <View style={{ alignSelf: 'stretch', flex: 1 }}><LiveView key={url} url={url} onError={() => setError('No picture. Is this phone on the school Wi-Fi?')} /></View>
        ) : !urls && !error ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <T c="#fff" style={{ textAlign: 'center', padding: 24 }}>{error ?? (live ? 'No camera for this class.' : 'The demo has no camera. Connect a server to watch live.')}</T>
        )}
      </View>
      {error && <Button icon="refresh" title="Try again" onPress={load} />}
      <Card><T s={12} c={C.mute}>Works on the school Wi-Fi only. The video is not recorded or sent to the internet.</T></Card>
    </Screen>
  );
}
