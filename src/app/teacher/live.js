import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips } from '../../ui/kit';
import { C } from '../../ui/theme';
import LiveView from '../../ui/LiveView';
import { live } from '../../api';
import { staff } from '../../staff';
import { useStore } from '../../store';

export default function LiveCamera() {
  const { cls } = useLocalSearchParams();
  const { role } = useStore();
  const [urls, setUrls] = useState(null);
  const [cam, setCam] = useState('Camera 1');
  const [mode, setMode] = useState('Live');
  const [ptzBusy, setPtzBusy] = useState(false);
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
  const baseUrl = urls?.[index];
  const streamUrl = baseUrl && mode === 'Detect objects' ? `${baseUrl}&detect=1` : baseUrl;

  const move = async (dir) => {
    if (!baseUrl || ptzBusy) return;
    setPtzBusy(true);
    try {
      const ptzUrl = `${baseUrl.replace('/live?', '/ptz?')}&dir=${dir}`;
      await fetch(ptzUrl);
    } catch {
      // ignore transient network errors
    } finally {
      setPtzBusy(false);
    }
  };

  return (
    <Screen title={`${cls} live`} back>
      {urls?.length > 1 && <Chips items={urls.map((_, i) => `Camera ${i + 1}`)} value={cam} onChange={(c) => { setCam(c); setError(null); }} />}
      {baseUrl && <Chips items={['Live', 'Detect objects']} value={mode} onChange={(m) => { setMode(m); setError(null); }} />}
      <View style={{ aspectRatio: 4 / 3, borderRadius: 20, overflow: 'hidden', backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
        {streamUrl && !error ? (
          <View style={{ alignSelf: 'stretch', flex: 1 }}><LiveView key={streamUrl} url={streamUrl} onError={() => setError('No picture. Is this phone on the school Wi-Fi?')} /></View>
        ) : !urls && !error ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <T c="#fff" style={{ textAlign: 'center', padding: 24 }}>{error ?? (live ? 'No camera for this class.' : 'The demo has no camera. Connect a server to watch live.')}</T>
        )}
      </View>
      {error && <Button icon="refresh" title="Try again" onPress={load} />}

      {role === 'admin' && baseUrl && !error && (
        <Card style={{ gap: 10 }}>
          <T s={14} w="b">Camera Controls (Admin)</T>
          <View style={s.ptzRow}>
            <View style={s.dpad}>
              <View style={s.dpadRow}>
                <Pressable style={s.ptzBtn} onPress={() => move('up')} disabled={ptzBusy}>
                  <Ionicons name="chevron-up" size={22} color={C.ink} />
                </Pressable>
              </View>
              <View style={s.dpadRow}>
                <Pressable style={s.ptzBtn} onPress={() => move('left')} disabled={ptzBusy}>
                  <Ionicons name="chevron-back" size={22} color={C.ink} />
                </Pressable>
                <View style={[s.ptzBtn, { backgroundColor: 'transparent', borderWidth: 0 }]} />
                <Pressable style={s.ptzBtn} onPress={() => move('right')} disabled={ptzBusy}>
                  <Ionicons name="chevron-forward" size={22} color={C.ink} />
                </Pressable>
              </View>
              <View style={s.dpadRow}>
                <Pressable style={s.ptzBtn} onPress={() => move('down')} disabled={ptzBusy}>
                  <Ionicons name="chevron-down" size={22} color={C.ink} />
                </Pressable>
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <Pressable style={s.zoomBtn} onPress={() => move('zoom_in')} disabled={ptzBusy}>
                <Ionicons name="add" size={20} color={C.primary} />
                <T s={13} w="m" c={C.primary}>Zoom in</T>
              </Pressable>
              <Pressable style={s.zoomBtn} onPress={() => move('zoom_out')} disabled={ptzBusy}>
                <Ionicons name="remove" size={20} color={C.primary} />
                <T s={13} w="m" c={C.primary}>Zoom out</T>
              </Pressable>
            </View>
          </View>
        </Card>
      )}

      <Card><T s={12} c={C.mute}>Works on the school Wi-Fi only. The video is not recorded or sent to the internet.</T></Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  ptzRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  dpad: { alignItems: 'center', gap: 4 },
  dpadRow: { flexDirection: 'row', gap: 4 },
  ptzBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: C.bg,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: C.soft,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
});
