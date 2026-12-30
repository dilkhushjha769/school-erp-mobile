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

const MODES = ['Live', 'Attendance AI', 'Detect objects'];

export default function LiveCamera() {
  const { cls } = useLocalSearchParams();
  const { role } = useStore();
  const [urls, setUrls] = useState(null);
  const [cam, setCam] = useState('Camera 1');
  const [mode, setMode] = useState('Live');
  const [ptzBusy, setPtzBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [captureResult, setCaptureResult] = useState(null);
  const [camStatus, setCamStatus] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    setUrls(null);
    setCaptureResult(null);
    staff.live(cls).then((r) => setUrls(r.urls)).catch((e) => setError(e.message));
  }, [cls]);

  useEffect(() => {
    let active = true;
    staff.live(cls)
      .then((r) => { if (active) setUrls(r.urls); })
      .catch((e) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [cls]);

  // A ticket lasts 10 minutes, after which the picture stops.
  useEffect(() => {
    if (!urls?.length) return;
    const id = setTimeout(() => setError('Live view paused after 10 minutes.'), 600_000);
    return () => clearTimeout(id);
  }, [urls]);

  const index = Number(cam.split(' ')[1]) - 1;
  const baseUrl = urls?.[index];
  const streamUrl = !baseUrl
    ? null
    : mode === 'Attendance AI'
      ? `${baseUrl}&detect=2`
      : mode === 'Detect objects'
        ? `${baseUrl}&detect=1`
        : baseUrl;

  // Poll bridge health/FPS softly in the background while viewing.
  useEffect(() => {
    if (!baseUrl || error) return;
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch(baseUrl.replace('/live?', '/status?'));
        if (!res.ok) return;
        const json = await res.json();
        if (active && json?.ok) setCamStatus(json);
      } catch {
        // ignore transient errors; video stream remains active
      }
    };
    poll();
    const id = setInterval(poll, 4000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [baseUrl, error]);

  const capture = async () => {
    if (!baseUrl || capturing) return;
    setCapturing(true);
    setCaptureResult(null);
    try {
      const res = await fetch(baseUrl.replace('/live?', '/capture?'));
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setCaptureResult({ error: json.error || 'Could not capture attendance photo.' });
      } else {
        setCaptureResult(json);
      }
    } catch {
      setCaptureResult({ error: 'Could not reach the camera bridge. Check school Wi-Fi.' });
    } finally {
      setCapturing(false);
    }
  };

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

  const health = camStatus?.camera?.health;
  const fps = camStatus?.camera?.fps;
  const resolution = camStatus?.camera?.resolution;

  return (
    <Screen title={`${cls} live`} back>
      {urls?.length > 1 && (
        <Chips
          items={urls.map((_, i) => `Camera ${i + 1}`)}
          value={cam}
          onChange={(c) => {
            setCam(c);
            setError(null);
          }}
        />
      )}
      {baseUrl && (
        <Chips
          items={MODES}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
        />
      )}

      <View style={s.player}>
        {streamUrl && !error ? (
          <View style={{ alignSelf: 'stretch', flex: 1 }}>
            <LiveView
              key={streamUrl}
              url={streamUrl}
              onError={() => setError('No picture. Is this phone on the school Wi-Fi?')}
            />
          </View>
        ) : !urls && !error ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <T c="#fff" style={{ textAlign: 'center', padding: 24 }}>
            {error ?? (live ? 'No camera for this class.' : 'The demo has no camera. Connect a server to watch live.')}
          </T>
        )}
      </View>

      {camStatus && !error && (
        <View style={s.statusRow}>
          <View style={s.statusPill}>
            <View style={[s.dot, { backgroundColor: health === 'healthy' ? C.good : C.warn }]} />
            <T s={12} w="m" c={C.ink}>
              {[health === 'healthy' ? 'LIVE' : (health || 'READY').toUpperCase(), fps ? `${fps} fps` : null, resolution]
                .filter(Boolean)
                .join(' · ')}
            </T>
          </View>
          {camStatus.gemini_enabled && (
            <View style={[s.statusPill, { backgroundColor: C.soft }]}>
              <Ionicons name="sparkles" size={13} color={C.primary} />
              <T s={12} w="m" c={C.primary}>Gemini AI</T>
            </View>
          )}
        </View>
      )}

      {baseUrl && !error && (
        <Button
          icon="camera"
          title={capturing ? 'Capturing & analyzing...' : 'Capture attendance photo'}
          disabled={capturing}
          onPress={capture}
        />
      )}

      {captureResult && (
        <Card style={{ gap: 6, backgroundColor: captureResult.error ? '#FDECEC' : C.soft }}>
          {captureResult.error ? (
            <T s={13} c={C.bad}>{captureResult.error}</T>
          ) : (
            <>
              <T s={15} w="b" c={C.ink}>
                {`Matched ${captureResult.rolls?.length ?? 0} of ${captureResult.enrolled ?? 0} students (${captureResult.faces ?? 0} faces)`}
              </T>
              <T s={12} c={C.mute}>
                {`Captured in ${captureResult.elapsed_ms ?? 0} ms · Engine: ${captureResult.engine ?? 'local'}`}
              </T>
              {captureResult.rolls?.length > 0 && (
                <T s={13} w="m" c={C.ink}>
                  {`Rolls present: ${captureResult.rolls.join(', ')}`}
                </T>
              )}
              {captureResult.ai && (
                <View style={s.aiBox}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <Ionicons name="sparkles" size={14} color={C.primary} />
                    <T s={12} w="b" c={C.primary}>
                      {`Gemini AI · ${captureResult.ai.total_people} people · Lighting: ${captureResult.ai.lighting}`}
                    </T>
                  </View>
                  <T s={12} c={C.ink}>{captureResult.ai.summary}</T>
                  {captureResult.ai.spoof_suspected && (
                    <T s={12} w="b" c={C.bad}>
                      {`Possible photo/screen spoof: ${captureResult.ai.spoof_reason}`}
                    </T>
                  )}
                </View>
              )}
            </>
          )}
        </Card>
      )}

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

      <Card>
        <T s={12} c={C.mute}>
          Works on the school Wi-Fi only. Switch to &ldquo;Attendance AI&rdquo; to see live face recognition boxes.
        </T>
      </Card>
    </Screen>
  );
}

const s = StyleSheet.create({
  player: {
    aspectRatio: 4 / 3,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.line,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  aiBox: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderColor: C.line,
    gap: 3,
  },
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
