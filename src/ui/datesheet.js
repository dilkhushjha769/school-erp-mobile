// Puts papers on the datesheet: by tapping, or from a CSV file or rows copied out of Excel.
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { T, Button, Chips, Tiles } from './kit';
import { C, SUBJECTS } from './theme';
import { Days, Soft, input } from './teacher';
import { say } from './pick';
import { dayIso } from './dates';
import { school, schoolToday } from '../examData';
import { gradeOf, subjectsFor } from '../academics';

// XMLHttpRequest reads a picked file on the phone and on the web.
const read = (uri) => new Promise((done, fail) => {
  const x = new XMLHttpRequest();
  x.onload = () => done(x.responseText);
  x.onerror = () => fail(new Error('Could not read the file'));
  x.open('GET', uri);
  x.send();
});

// Rows of: date, class, subject, time (optional). Date as 2027-03-01 or 01/03/2027.
export function parseSheet(text, classes) {
  const plain = (c) => c.toLowerCase().replace(/class|\s|-/g, '');
  const papers = [];
  const bad = [];
  text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((line, i) => {
    const [d = '', c = '', subject = '', start = ''] = line.split(/[,;\t]/).map((x) => x.trim().replace(/^"|"$/g, ''));
    const m = d.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    const date = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : d;
    const cls = classes.find((x) => plain(x) === plain(c));
    if (i === 0 && /date/i.test(d)) return;
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !cls || !subject) bad.push(i + 1);
    else papers.push({ date, cls, subject, ...(start && { start: start.padStart(5, '0') }) });
  });
  return { papers, bad };
}

export default function AddPapers({ classes, busy, run, onDone }) {
  const [how, setHow] = useState('Tap');
  const [date, setDate] = useState(() => { const d = schoolToday(); d.setDate(d.getDate() + 1); return dayIso(d); });
  const [picked, setPicked] = useState([]);
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');

  // The usual subjects of the chosen classes, so the list stays short.
  const usual = [...new Set((picked.length ? picked : classes).flatMap((c) => subjectsFor(gradeOf(c))))];
  const add = async (papers) => {
    const ok = await run(() => school.upload(papers));
    if (ok) onDone?.();
    return ok;
  };
  const addTapped = async () => {
    if (await add(picked.map((cls) => ({ date, cls, subject: subject.trim() })))) { setPicked([]); setSubject(''); }
  };
  const addText = async (value) => {
    const { papers, bad } = parseSheet(value, classes);
    if (bad.length || !papers.length) return say('Check the datesheet', bad.length ? `Line ${bad.slice(0, 5).join(', ')}: use date, class, subject` : 'No rows found');
    if (await add(papers)) setText('');
    return null;
  };
  const upload = async () => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain'] });
      if (!r.canceled) await addText(await read(r.assets[0].uri));
    } catch (e) { say('Could not open file', e.message); }
  };

  return (
    <View style={{ gap: 12 }}>
      <Tiles items={[['Tap', 'hand-left'], ['Upload', 'cloud-upload']]} value={how} onChange={setHow} />
      {how === 'Tap' ? (
        <>
          <Days from={1} to={45} value={date} onChange={setDate} />
          <T s={12} c={C.mute}>Classes</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {classes.map((c) => {
              const on = picked.includes(c);
              return <Soft key={c} title={on ? `✓ ${c}` : c} color={on ? C.good : C.mute} onPress={() => setPicked(on ? picked.filter((x) => x !== c) : [...picked, c])} />;
            })}
          </View>
          <T s={12} c={C.mute}>Subject</T>
          <Chips items={(picked.length ? usual : usual.slice(0, 10)).map((k) => SUBJECTS[k].name)} value={subject} onChange={setSubject} />
          <TextInput style={input} value={subject} onChangeText={setSubject} placeholder="Or type another" placeholderTextColor={C.mute} accessibilityLabel="Subject" maxLength={40} />
          <Button icon="add" title="Add to datesheet" disabled={busy || !picked.length || !subject.trim()} onPress={addTapped} />
        </>
      ) : (
        <>
          <Button icon="document-attach" title="Choose CSV file" disabled={busy} onPress={upload} />
          <T s={12} c={C.mute}>Or paste rows from Excel: date, class, subject</T>
          <TextInput style={[input, { minHeight: 90, paddingTop: 12, textAlignVertical: 'top' }]} multiline value={text} onChangeText={setText}
            placeholder={'01/03/2027, 8 B, Maths'} placeholderTextColor={C.mute} accessibilityLabel="Datesheet rows" />
          <Button icon="add" title="Add rows" disabled={busy || !text.trim()} onPress={() => addText(text)} />
        </>
      )}
    </View>
  );
}
