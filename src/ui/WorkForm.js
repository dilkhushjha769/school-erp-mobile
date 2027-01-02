import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Chips, Button, st } from './kit';
import { C, SUBJECTS } from './theme';
import { input, niceDay } from './teacher';
import { dayIso } from './dates';
import { today } from '../staff';
import Attach from './Attach';
import DatePicker from './DatePicker';
import ClockPicker, { niceTime } from './ClockPicker';

const WHEN = ['Now', 'Later', 'Every week'];
const DUE = { 'Same day': 0, '1 day': 1, '2 days': 2, '3 days': 3, '1 week': 7 };

// A row that shows the chosen value and opens its picker.
const Field = ({ icon, label, value, open, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={onPress}
    style={[st.row, { minHeight: 56, borderRadius: 14, backgroundColor: C.bg, paddingHorizontal: 14 }]}>
    <Ionicons name={icon} size={22} color={C.primary} />
    <View style={{ flex: 1 }}>
      <T s={11} c={C.mute}>{label}</T>
      <T s={14} w="m" c={value ? C.ink : C.mute}>{value ?? 'Choose'}</T>
    </View>
    <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.mute} />
  </Pressable>
);

// The sheet for new homework (now, later or weekly) and new quizzes. Mount it only while it is open.
// With `batches`, homework can go to several classes at once; `onSend` gets the chosen list.
export default function WorkForm({ quiz, cls, subjects: given, batches, picked, busy, onSend, onClose }) {
  const { bottom } = useSafeAreaInsets();
  const [chosen, setChosen] = useState(picked ?? [cls]);
  // Only subjects this teacher may set in every chosen batch.
  const subjects = batches ? given.filter((id) => chosen.every((c) => batches.find((b) => b.cls === c)?.subjects.includes(id))) : given;
  const toggleBatch = (c) => setChosen((list) => (list.includes(c) ? list.filter((x) => x !== c) : [...list, c]));
  const [subject, setSubject] = useState(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(null);
  const [max, setMax] = useState('20');
  const [when, setWhen] = useState('Now');
  const [time, setTime] = useState('16:00');
  const [due, setDue] = useState('1 day');
  const [file, setFile] = useState(null);
  const [picker, setPicker] = useState(null); // 'date', 'time' or none
  const names = subjects.map((id) => SUBJECTS[id].name);
  const auto = !quiz && when !== 'Now'; // `date` is then the day it is posted
  const ready = subjects.includes(subject) && chosen.length > 0 && title.trim() && date && (!quiz || (Number(max) >= 1 && Number(max) <= 1000));
  const toggle = (name) => setPicker(picker === name ? null : name);
  // A quiz may have been held last week.
  const min = today();
  if (quiz) min.setDate(min.getDate() - 7);
  const clock = new Date();
  const passed = auto && date === dayIso(today()) && time <= `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`;

  const send = () => {
    const item = { cls, subject, title: title.trim() };
    if (quiz) return onSend({ ...item, held_on: date, max: Number(max) });
    if (auto) return onSend({ ...item, post_on: date, at: time, due_days: DUE[due], weekly: when === 'Every week', file }, true, chosen);
    return onSend({ ...item, due_on: date, file }, false, chosen);
  };
  const target = chosen.length === 1 ? chosen[0] : `${chosen.length} batches`;
  const heading = quiz ? 'New quiz' : 'New homework';

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(21,29,69,0.4)' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, minHeight: 48 }} />
        <View style={{ maxHeight: '92%', backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <View style={[st.row, { padding: 16, paddingBottom: 8 }]}>
            <View style={{ flex: 1 }}>
              <T s={18} w="b">{heading}</T>
              <T s={12} c={C.mute}>{target}</T>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onClose} style={st.back}>
              <Ionicons name="close" size={24} color={C.ink} />
            </Pressable>
          </View>
          {batches?.length > 1 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16, paddingBottom: 14 }}>
              {batches.map((b) => {
                const on = chosen.includes(b.cls);
                return (
                  <Pressable key={b.cls} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleBatch(b.cls)}
                    style={{ flexGrow: 1, flexBasis: '30%', height: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
                      borderWidth: 1.5, borderColor: on ? C.primary : C.line, backgroundColor: on ? C.soft : C.card }}>
                    <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={on ? C.primary : C.mute} />
                    <T s={13} w="m" c={on ? C.primary : C.mute}>{b.cls}</T>
                  </Pressable>
                );
              })}
            </View>
          )}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 12 }}>
            <Chips items={names} value={subject && SUBJECTS[subject].name} onChange={(n) => setSubject(subjects[names.indexOf(n)])} />
            <TextInput style={input} value={title} onChangeText={setTitle} maxLength={100} placeholder="Title" placeholderTextColor={C.mute} accessibilityLabel="Title" />
            {!quiz && (file ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Remove file" onPress={() => setFile(null)} style={[st.row, { minHeight: 48 }]}>
                <Ionicons name="document-attach" size={22} color={C.primary} />
                <T s={13} style={{ flex: 1 }} numberOfLines={1}>{file.name}</T>
                <Ionicons name="close-circle" size={22} color={C.mute} />
              </Pressable>
            ) : (
              <>
                <T s={12} c={C.mute}>Attach a PDF or photo (optional)</T>
                <Attach onFile={setFile} />
              </>
            ))}
            {!quiz && <Chips items={WHEN} value={when} onChange={(w) => { setWhen(w); setDate(null); setPicker(null); }} />}
            <Field icon="calendar-outline" open={picker === 'date'} onPress={() => toggle('date')}
              label={quiz ? 'Quiz date' : !auto ? 'Due date' : when === 'Later' ? 'Post on' : 'First post on, then every week'}
              value={date && niceDay(date)} />
            {picker === 'date' && <DatePicker value={date} min={dayIso(min)} onChange={(d) => { setDate(d); setPicker(null); }} />}
            {auto && (
              <>
                <Field icon="time-outline" label="Post at" value={niceTime(time)} open={picker === 'time'} onPress={() => toggle('time')} />
                {picker === 'time' && <ClockPicker value={time} onChange={setTime} />}
                {passed && <T s={12} c={C.warn}>That time has passed today, so it posts right away.</T>}
                <T s={12} c={C.mute}>Due after posting</T>
                <Chips items={Object.keys(DUE)} value={due} onChange={setDue} />
              </>
            )}
            {quiz && (
              <View style={st.row}>
                <T s={14} style={{ flex: 1 }}>Maximum score</T>
                <TextInput style={[input, { width: 90, textAlign: 'center' }]} value={max} onChangeText={(v) => setMax(v.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} accessibilityLabel="Maximum score" />
              </View>
            )}
          </ScrollView>
          <View style={{ padding: 16, paddingTop: 8, paddingBottom: 16 + bottom }}>
            <Button icon="paper-plane-outline" title={auto ? 'Set automation' : `Send to ${target}`} disabled={!ready || busy} onPress={send} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
