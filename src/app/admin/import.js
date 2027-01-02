// Many students at once: an Excel or CSV file, a paste, a Google Sheet or a photo of a list.
// The list is shown first. Nothing is added until the office says so.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, Soft, input, useLoad } from '../../ui/teacher';
import { Bar } from '../../ui/adminArt';
import SchoolArt from '../../ui/schoolArt';
import { Appear } from '../../ui/motion';
import { say, takePhoto, MAX_MB } from '../../ui/pick';
import { SAMPLE, parseText, toStudents } from '../../ui/importRows';
import { office } from '../../adminData';

const SOURCES = [
  ['file', 'Excel / CSV', 'document-text', '#13875F'], ['paste', 'Paste list', 'clipboard', '#3546D0'],
  ['sheet', 'Google Sheet', 'link', '#B86E00'], ['photo', 'Photo of list', 'camera', '#C23A78'],
];

const chooseFile = async () => {
  const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/pdf', 'image/*',
    'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] });
  if (r.canceled) return null;
  const { name, uri, size, mimeType } = r.assets[0];
  if (size > MAX_MB * 1024 * 1024) throw new Error(`Choose a file under ${MAX_MB} MB`);
  return { name, uri, size, mimeType };
};

export default function Import() {
  const { cls = '' } = useLocalSearchParams();
  const job = useCallback(() => office.people('student'), []);
  const { data, error, load } = useLoad(job);
  const [source, setSource] = useState(null);
  const [text, setText] = useState('');
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(null); // { done, added, failed: [], running }
  const stop = useRef(false);
  // Leaving the screen stops after the student being added.
  useEffect(() => () => { stop.current = true; }, []);

  const show = (rows) => {
    const students = toStudents(rows, { cls, existing: data });
    if (!students.length) throw new Error('No students found in this list');
    setList(students);
  };
  const guard = async (work) => {
    setBusy(true);
    try { await work(); } catch (e) { say('Could not read', e.message); }
    setBusy(false);
  };
  const read = (file, url) => guard(async () => {
    const r = await office.readImport({ file, url });
    show(r.rows ?? parseText(r.text));
  });
  const pick = (key) => {
    if (key === 'file') guard(async () => { const f = await chooseFile(); if (f) await read(f); });
    else { setSource(source === key ? null : key); setText(''); }
  };

  const ready = list?.filter((s) => !s.problem) ?? [];
  const add = async () => {
    stop.current = false;
    let added = 0;
    const failed = [];
    // One at a time: the server gives out admission numbers in order.
    for (let i = 0; i < ready.length && !stop.current; i++) {
      setProgress({ done: i, added, failed, running: true });
      const { problem, ...student } = ready[i];
      try { await office.add('student', student); added += 1; }
      catch (e) { failed.push(`${student.name}: ${e.message}`); }
    }
    setProgress({ done: ready.length, added, failed, running: false });
  };

  if (progress) {
    return (
      <Screen title="Import students" back>
        <SchoolArt name="upload" width={180} />
        <Card style={{ alignItems: 'center', gap: 10 }}>
          <T s={40} w="b" c={C.good}>{progress.added}</T>
          <T c={C.mute}>{progress.running ? `Adding ${progress.done + 1} of ${ready.length}` : 'students added'}</T>
          <View style={{ alignSelf: 'stretch' }}><Bar part={progress.done / ready.length} color={C.good} /></View>
        </Card>
        {progress.failed.map((f) => <T key={f} s={12} c={C.bad}>{f}</T>)}
        {progress.running
          ? <Soft title="Stop" color={C.bad} onPress={() => { stop.current = true; }} />
          : <><T s={12} c={C.mute} style={{ textAlign: 'center' }}>Login is the admission no. and date of birth (DDMMYYYY).</T>
              <Button title="Done" onPress={() => (router.canGoBack() ? router.back() : router.replace('/admin'))} /></>}
      </Screen>
    );
  }

  return (
    <Screen title="Import students" back>
      <Loading data={data} error={error} onRetry={load} />
      {data && !list && (
        <>
          <SchoolArt name="upload" width={180} />
          <View style={s.grid}>
            {SOURCES.map(([key, label, icon, color], i) => (
              <Appear key={key} delay={i * 50} style={s.cell}>
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => pick(key)}
                  style={({ pressed }) => [s.source, source === key && { borderColor: color }, (pressed || busy) && { opacity: 0.6 }]}>
                  <View style={[s.icon, { backgroundColor: color }]}><Ionicons name={icon} size={24} color="#fff" /></View>
                  <T s={13} w="m">{label}</T>
                </Pressable>
              </Appear>
            ))}
          </View>
          {source === 'paste' && (
            <Card style={{ gap: 10 }}>
              <TextInput style={[input, s.paste]} multiline value={text} onChangeText={setText} placeholder={SAMPLE} placeholderTextColor={C.mute} accessibilityLabel="Paste the list" />
              <Button title="Check list" disabled={!text.trim() || busy} onPress={() => guard(async () => show(parseText(text)))} />
            </Card>
          )}
          {source === 'sheet' && (
            <Card style={{ gap: 10 }}>
              <T s={12} c={C.mute}>Share the sheet as “Anyone with the link can view”, then paste the link.</T>
              <TextInput style={input} value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} placeholder="https://docs.google.com/spreadsheets/d/…" placeholderTextColor={C.mute} accessibilityLabel="Google Sheet link" />
              <Button title="Read sheet" disabled={!text.trim() || busy} onPress={() => read(null, text.trim())} />
            </Card>
          )}
          {source === 'photo' && <Button icon="camera" title="Take photo" disabled={busy} onPress={async () => { const f = await takePhoto(); if (f) read(f); }} />}
          {busy && <T w="m" c={C.primary} style={{ textAlign: 'center' }}>Reading…</T>}
          <T s={12} c={C.mute} style={{ textAlign: 'center' }}>{`Columns: Name, DOB (DD/MM/YYYY), Class, Section, Roll…${cls ? ` No class column means ${cls}.` : ''}`}</T>
        </>
      )}
      {list && (
        <>
          <Card style={[st.row, { justifyContent: 'space-around' }]}>
            {[['Ready', ready.length, C.good], ['Skipped', list.length - ready.length, C.warn]].map(([label, n, color]) => (
              <View key={label} style={{ alignItems: 'center' }}><T s={28} w="b" c={color}>{n}</T><T s={12} c={C.mute}>{label}</T></View>
            ))}
          </Card>
          {[...list].sort((a, b) => !!b.problem - !!a.problem).slice(0, 50).map((p, i) => (
            <Card key={i} style={[st.row, { padding: 10 }]}>
              <Ionicons name={p.problem ? 'alert-circle' : 'checkmark-circle'} size={22} color={p.problem ? C.warn : C.good} />
              <View style={{ flex: 1 }}>
                <T s={14} w="m" numberOfLines={1}>{p.name || '(no name)'}</T>
                <T s={11} c={p.problem ? C.warn : C.mute}>{p.problem || [p.cls, p.dob.split('-').reverse().join('/')].join(' · ')}</T>
              </View>
            </Card>
          ))}
          {list.length > 50 && <T s={12} c={C.mute} style={{ textAlign: 'center' }}>{`and ${list.length - 50} more`}</T>}
          <Button icon="person-add" title={`Add ${ready.length} students`} disabled={!ready.length} onPress={add} />
          <Soft title="Choose another list" onPress={() => setList(null)} />
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  cell: { width: '48.5%' },
  source: { backgroundColor: C.card, borderRadius: 20, paddingVertical: 16, alignItems: 'center', gap: 8, borderWidth: 2, borderColor: C.card },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  paste: { minHeight: 140, paddingVertical: 12, textAlignVertical: 'top' },
});
