import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, Chips, Section, st } from '../../ui/kit';
import { C, F } from '../../ui/theme';
import { say } from '../../ui/pick';
import { staff } from '../../staff';
import { useStore } from '../../store';

const PRESETS = {
  'CP Plus (554)': { port: '554', path: '/cam/realmonitor?channel=1&subtype=0' },
  'ezyKam+ (5543)': { port: '5543', path: '/live/channel0' },
  'Custom path': { port: '554', path: '/' },
};

function maskUrl(raw) {
  try {
    const m = raw.match(/^([a-z]+:\/\/)(?:[^@]*@)?([^/]+)(.*)$/i);
    return m ? `${m[1]}${m[2]}${m[3]}` : raw;
  } catch {
    return raw;
  }
}

export default function AdminCameras() {
  const { role } = useStore();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // Add / Edit camera form state
  const [editingId, setEditingId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [mode, setMode] = useState('Auto detect');
  const [scanning, setScanning] = useState(false);
  const [discovered, setDiscovered] = useState([]);
  const [selectedCam, setSelectedCam] = useState(null);
  const [preset, setPreset] = useState('CP Plus (554)');
  const [name, setName] = useState('');
  const [ip, setIp] = useState('');
  const [port, setPort] = useState('554');
  const [user, setUser] = useState('admin');
  const [password, setPassword] = useState('');
  const [path, setPath] = useState('/cam/realmonitor?channel=1&subtype=0');
  const [fullUrl, setFullUrl] = useState('');
  const [cls, setCls] = useState('');

  // Inline class assignment state
  const [assigningId, setAssigningId] = useState(null);
  const [customCls, setCustomCls] = useState('');

  const load = useCallback(() => {
    setError(null);
    staff.cameras().then(setData).catch((e) => setError(e.message));
  }, []);
  useFocusEffect(load);

  const pickPreset = (p) => {
    setPreset(p);
    setPort(PRESETS[p].port);
    setPath(PRESETS[p].path);
  };

  const buildUrl = () => {
    if (mode === 'Full URL') return fullUrl.trim();
    const host = ip.trim();
    if (!host) return '';
    const p = port.trim() || '554';
    const cleanPath = path.trim().startsWith('/') ? path.trim() : `/${path.trim()}`;
    const creds = user.trim()
      ? `${encodeURIComponent(user.trim())}:${encodeURIComponent(password)}@`
      : '';
    return `rtsp://${creds}${host}:${p}${cleanPath}`;
  };

  const scanCameras = useCallback(async () => {
    setScanning(true);
    try {
      const r = await staff.discoverCameras();
      setDiscovered(r.cameras ?? []);
    } catch {
      setDiscovered([]);
    } finally {
      setScanning(false);
    }
  }, []);

  if (role !== 'admin') return <Redirect href="/teacher" />;

  const pickDiscovered = (d) => {
    setSelectedCam(d);
    setName(d.name || `Camera ${d.ip}`);
    setIp(d.ip);
    setPort(String(d.rtsp_port || 554));
    if (!d.onvif_url) {
      setMode('Quick setup');
      if (d.rtsp_port === 5543) setPath('/live/channel0');
    }
  };

  const resetForm = () => {
    setAdding(false);
    setEditingId(null);
    setSelectedCam(null);
    setName('');
    setIp('');
    setPassword('');
    setFullUrl('');
    setCls('');
  };

  const startEdit = (cam) => {
    setEditingId(cam.id);
    setAdding(true);
    setMode('Full URL');
    setSelectedCam(null);
    setName(cam.name);
    setFullUrl(cam.rtsp_url);
    setCls(cam.cls || '');
    setPassword('');
    scanCameras();
  };

  const submitAdd = async () => {
    if (!name.trim()) return say('Missing name', 'Enter a camera name (for example, Room 12).');
    if (mode === 'Auto detect' && selectedCam?.onvif_url) {
      if (!password) return say('Missing password', 'Enter the camera ONVIF password.');
      setBusy(true);
      try {
        const payload = {
          name: name.trim(),
          onvif_url: selectedCam.onvif_url,
          username: user.trim() || 'admin',
          password,
          cls: cls.trim(),
        };
        if (editingId) await staff.updateCamera(editingId, payload);
        else await staff.addCamera(payload);
        resetForm();
        load();
      } catch (e) {
        say(editingId ? 'Could not update camera' : 'Could not add camera', e.message);
      } finally {
        setBusy(false);
      }
      return;
    }
    const rtsp_url = buildUrl();
    if (!rtsp_url.startsWith('rtsp://') && !rtsp_url.startsWith('http://') && !rtsp_url.startsWith('https://')) {
      return say('Invalid address', 'Select a detected camera or enter a valid IP / RTSP URL.');
    }
    setBusy(true);
    try {
      const payload = { name: name.trim(), rtsp_url, cls: cls.trim() };
      if (editingId) await staff.updateCamera(editingId, payload);
      else await staff.addCamera(payload);
      resetForm();
      load();
    } catch (e) {
      say(editingId ? 'Could not update camera' : 'Could not add camera', e.message);
    } finally {
      setBusy(false);
    }
  };

  const assignClass = async (id, nextCls) => {
    setBusy(true);
    try {
      await staff.updateCamera(id, { cls: nextCls.trim() });
      setAssigningId(null);
      setCustomCls('');
      load();
    } catch (e) {
      say('Could not assign class', e.message);
    } finally {
      setBusy(false);
    }
  };

  const removeCamera = (cam) => {
    Alert.alert('Remove camera?', `Delete "${cam.name}" from the school cameras?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await staff.deleteCamera(cam.id);
            load();
          } catch (e) {
            say('Could not remove', e.message);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const cameras = data?.cameras ?? [];
  const classes = data?.classes ?? [];

  return (
    <Screen title="Cameras & Classes" back>
      <Button
        icon={adding ? 'close' : 'add-circle-outline'}
        title={adding ? 'Cancel' : 'Add new camera'}
        onPress={() => {
          if (adding) {
            resetForm();
          } else {
            setEditingId(null);
            setMode('Auto detect');
            setAdding(true);
            scanCameras();
          }
        }}
      />

      {adding && (
        <Card style={{ gap: 12 }}>
          <T s={16} w="b">{editingId ? 'Edit Camera' : 'New Camera'}</T>
          <Chips items={['Auto detect', 'Quick setup', 'Full URL']} value={mode} onChange={setMode} />

          {mode === 'Auto detect' && (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <T s={13} w="m" c={C.mute}>
                  {scanning ? 'Scanning Wi-Fi for cameras...' : `Found ${discovered.length} camera(s) on Wi-Fi`}
                </T>
                <Pressable onPress={scanCameras} disabled={scanning}>
                  <T s={13} w="m" c={C.primary}>{scanning ? 'Scanning...' : 'Scan again'}</T>
                </Pressable>
              </View>
              {discovered.map((d) => {
                const picked = selectedCam?.ip === d.ip;
                return (
                  <Pressable
                    key={d.ip}
                    onPress={() => pickDiscovered(d)}
                    style={[s.foundCard, picked && { borderColor: C.primary, backgroundColor: C.soft }]}
                  >
                    <Ionicons name="videocam" size={20} color={picked ? C.primary : C.ink} />
                    <View style={{ flex: 1 }}>
                      <T s={14} w="b">{d.name}</T>
                      <T s={12} c={C.mute}>
                        {[d.ip, d.onvif_url && 'ONVIF', d.rtsp_port && `port ${d.rtsp_port}`].filter(Boolean).join(' · ')}
                      </T>
                    </View>
                    {picked && <Ionicons name="checkmark-circle" size={20} color={C.primary} />}
                  </Pressable>
                );
              })}
              {!scanning && discovered.length === 0 && (
                <T s={12} c={C.mute}>No ONVIF/RTSP camera found on Wi-Fi. Turn ONVIF on in the camera app, or switch to Quick setup.</T>
              )}
            </View>
          )}

          <TextInput
            style={s.input}
            placeholder="Camera name (e.g. Room 12 CP-Z45Q3)"
            placeholderTextColor={C.mute}
            value={name}
            onChangeText={setName}
          />

          {mode === 'Auto detect' ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder="Username"
                placeholderTextColor={C.mute}
                autoCapitalize="none"
                value={user}
                onChangeText={setUser}
              />
              <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder="ONVIF / Camera password"
                placeholderTextColor={C.mute}
                secureTextEntry
                autoCapitalize="none"
                value={password}
                onChangeText={setPassword}
              />
            </View>
          ) : mode === 'Quick setup' ? (
            <>
              <Chips items={Object.keys(PRESETS)} value={preset} onChange={pickPreset} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[s.input, { flex: 2 }]}
                  placeholder="Camera IP (e.g. 192.168.1.11)"
                  placeholderTextColor={C.mute}
                  keyboardType="numeric"
                  autoCapitalize="none"
                  value={ip}
                  onChangeText={setIp}
                />
                <TextInput
                  style={[s.input, { flex: 1 }]}
                  placeholder="Port"
                  placeholderTextColor={C.mute}
                  keyboardType="numeric"
                  value={port}
                  onChangeText={setPort}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[s.input, { flex: 1 }]}
                  placeholder="Username"
                  placeholderTextColor={C.mute}
                  autoCapitalize="none"
                  value={user}
                  onChangeText={setUser}
                />
                <TextInput
                  style={[s.input, { flex: 1 }]}
                  placeholder="ONVIF / Camera password"
                  placeholderTextColor={C.mute}
                  secureTextEntry
                  autoCapitalize="none"
                  value={password}
                  onChangeText={setPassword}
                />
              </View>
              <TextInput
                style={s.input}
                placeholder="Stream path"
                placeholderTextColor={C.mute}
                autoCapitalize="none"
                value={path}
                onChangeText={setPath}
              />
            </>
          ) : (
            <TextInput
              style={s.input}
              placeholder="rtsp://admin:password@192.168.1.11:5543/..."
              placeholderTextColor={C.mute}
              autoCapitalize="none"
              autoCorrect={false}
              value={fullUrl}
              onChangeText={setFullUrl}
            />
          )}

          <T s={13} w="m" c={C.mute}>Assign to class (optional)</T>
          {classes.length > 0 && (
            <Chips
              items={['Unassigned', ...classes]}
              value={cls || 'Unassigned'}
              onChange={(v) => setCls(v === 'Unassigned' ? '' : v)}
            />
          )}
          <TextInput
            style={s.input}
            placeholder="Or type class name (e.g. Class 8 B)"
            placeholderTextColor={C.mute}
            value={cls}
            onChangeText={setCls}
          />

          <Button icon="checkmark" title={busy ? 'Saving...' : 'Save camera'} disabled={busy} onPress={submitAdd} />
        </Card>
      )}

      <Section title={`Configured cameras (${cameras.length})`} />

      {error && (
        <Card style={{ gap: 10 }}>
          <T c={C.bad}>{error}</T>
          <Button title="Try again" onPress={load} />
        </Card>
      )}
      {!data && !error && <ActivityIndicator color={C.primary} />}
      {data && cameras.length === 0 && (
        <Card>
          <T c={C.mute}>No cameras added yet. Tap &ldquo;Add new camera&rdquo; above to connect a Wi-Fi or IP camera.</T>
        </Card>
      )}

      {cameras.map((cam) => {
        const assigning = assigningId === cam.id;
        return (
          <Card key={cam.id} style={{ gap: 10 }}>
            <View style={st.row}>
              <View style={s.icon}>
                <Ionicons name="videocam" size={20} color={cam.cls ? C.primary : C.mute} />
              </View>
              <View style={{ flex: 1 }}>
                <T s={16} w="b">{cam.name}</T>
                <T s={12} c={C.mute} numberOfLines={1}>{maskUrl(cam.rtsp_url)}</T>
              </View>
              <View style={[s.badge, !cam.cls && { backgroundColor: C.bg }]}>
                <T s={12} w="m" c={cam.cls ? C.primary : C.mute}>{cam.cls || 'Unassigned'}</T>
              </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Pressable
                style={s.action}
                onPress={() => startEdit(cam)}
              >
                <Ionicons name="create-outline" size={16} color={C.ink} />
                <T s={13} w="m" c={C.ink}>Change camera</T>
              </Pressable>

              <Pressable
                style={s.action}
                onPress={() => {
                  setAssigningId(assigning ? null : cam.id);
                  setCustomCls(cam.cls || '');
                }}
              >
                <Ionicons name="school-outline" size={16} color={C.primary} />
                <T s={13} w="m" c={C.primary}>{assigning ? 'Close' : 'Assign class'}</T>
              </Pressable>

              {!!cam.cls && (
                <Pressable
                  style={s.action}
                  onPress={() => router.push({ pathname: '/teacher/live', params: { cls: cam.cls } })}
                >
                  <Ionicons name="eye-outline" size={16} color={C.good} />
                  <T s={13} w="m" c={C.good}>Live view</T>
                </Pressable>
              )}

              <Pressable style={[s.action, { backgroundColor: '#FDECEC' }]} onPress={() => removeCamera(cam)}>
                <Ionicons name="trash-outline" size={16} color={C.bad} />
                <T s={13} w="m" c={C.bad}>Remove</T>
              </Pressable>
            </View>

            {assigning && (
              <View style={s.assignBox}>
                <T s={13} w="m" c={C.mute}>Pick a class or type one below</T>
                <Chips
                  items={['Unassigned', ...classes]}
                  value={cam.cls || 'Unassigned'}
                  onChange={(v) => assignClass(cam.id, v === 'Unassigned' ? '' : v)}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    style={[s.input, { flex: 1 }]}
                    placeholder="Class name (e.g. Class 8 B)"
                    placeholderTextColor={C.mute}
                    value={customCls}
                    onChangeText={setCustomCls}
                  />
                  <Pressable
                    style={[s.action, { backgroundColor: C.ink, paddingHorizontal: 16 }]}
                    disabled={busy}
                    onPress={() => assignClass(cam.id, customCls)}
                  >
                    <T s={13} w="m" c="#fff">Save</T>
                  </Pressable>
                </View>
              </View>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}

const s = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: F.r,
    fontSize: 14,
    color: C.ink,
    backgroundColor: '#fff',
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: C.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    backgroundColor: C.soft,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: C.soft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  assignBox: {
    borderTopWidth: 1,
    borderColor: C.line,
    paddingTop: 10,
    gap: 8,
  },
  foundCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#fff',
  },
});
