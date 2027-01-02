// The bottom sheets of the finance screen. Each one saves with `save` and then closes.
import { useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, Rect } from 'react-native-svg';
import qrcode from 'qrcode-generator';
import { T, Button, Chips } from './kit';
import { Soft, input, niceDay } from './teacher';
import { rupees } from './financeArt';
import { say } from './pick';
import { dayIso } from './dates';
import { today } from '../staff';
import { C } from './theme';

export function Sheet({ title, onClose, children }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" style={s.back} onPress={onClose} />
        <View style={s.sheet}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16 }}>
            <T s={18} w="b" style={{ flex: 1 }} numberOfLines={1}>{title}</T>
            <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={12}><Ionicons name="close" size={24} color={C.mute} /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 20 + bottom, gap: 12 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const digits = (v) => v.replace(/\D/g, '').slice(0, 8);

const Money = ({ value, onChange }) => (
  <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 }}>
    <T s={34} w="b" c={C.mute}>₹</T>
    <TextInput accessibilityLabel="Amount in rupees" value={value} onChangeText={(v) => onChange(digits(v))} keyboardType="number-pad"
      placeholder="0" placeholderTextColor={C.line} style={[input, s.money]} />
  </View>
);

const Field = ({ label, ...p }) => (
  <TextInput style={input} placeholder={label} accessibilityLabel={label} placeholderTextColor={C.mute} {...p} />
);

const METHODS = [['UPI', 'qr-code'], ['Cash', 'cash'], ['Bank', 'business'], ['Cheque', 'document-text']];
const Methods = ({ value, onChange }) => (
  <View style={{ flexDirection: 'row', gap: 8 }}>
    {METHODS.map(([name, icon]) => {
      const on = name === value;
      return (
        <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(name)} style={[s.method, on && { backgroundColor: C.ink }]}>
          <Ionicons name={icon} size={22} color={on ? C.bus : C.primary} />
          <T s={11} w="m" c={on ? '#fff' : C.ink}>{name}</T>
        </Pressable>
      );
    })}
  </View>
);

export function Qr({ text, size = 188, label = 'UPI payment code' }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return (
    <View style={{ alignSelf: 'center' }}>
      <Svg width={size} height={size} viewBox={`-3 -3 ${n + 6} ${n + 6}`} accessibilityLabel={label}>
        <Rect x={-3} y={-3} width={n + 6} height={n + 6} fill="#fff" />
        <Path d={d} fill={C.ink} />
      </Svg>
    </View>
  );
}

const upiLink = (id, name, amount, note) =>
  `upi://pay?pa=${encodeURIComponent(id)}&pn=${encodeURIComponent(name)}&am=${amount}&cu=INR&tn=${encodeURIComponent(note.slice(0, 60))}`;

// Collect a fee (the parent scans the school's code) or pay a salary (opens a UPI app).
export function PaySheet({ collect, name, note, amount, upi, onClose, save }) {
  const [method, setMethod] = useState('UPI');
  const [reference, setReference] = useState('');
  const open = async () => {
    try { await Linking.openURL(upiLink(upi, name, amount, note)); }
    catch { say('No UPI app', `Pay ${rupees(amount)} to ${upi} from any UPI app.`); }
  };
  return (
    <Sheet title={name} onClose={onClose}>
      <View style={{ alignItems: 'center' }}>
        <T s={36} w="b">{rupees(amount)}</T>
        <T s={13} c={C.mute}>{note}</T>
      </View>
      <Methods value={method} onChange={setMethod} />
      {method === 'UPI' && !upi && <T s={13} c={C.warn} style={{ textAlign: 'center' }}>{collect ? 'Add the school UPI ID to show a code.' : 'No UPI ID saved for this person.'}</T>}
      {method === 'UPI' && !!upi && collect && <Qr text={upiLink(upi.id ?? upi, upi.name ?? 'School', amount, `${name} ${note}`)} />}
      {method === 'UPI' && !!upi && !collect && <Soft title={`Open UPI app · ${upi}`} onPress={open} />}
      {method !== 'Cash' && <Field label={method === 'Cheque' ? 'Cheque number' : 'Transaction ID (optional)'} value={reference} onChangeText={setReference} maxLength={60} />}
      <Button icon="checkmark-circle" title={collect ? 'Money received' : 'Money sent'} onPress={() => save({ method, reference })} />
    </Sheet>
  );
}

export function ExpenseSheet({ categories, chosen, onClose, save }) {
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(chosen ?? categories[0]?.id);
  const [method, setMethod] = useState('Cash');
  const [note, setNote] = useState('');
  // One id for this entry, so a repeated tap is saved once.
  const [requestId] = useState(() => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)));
  return (
    <Sheet title="New expense" onClose={onClose}>
      <Money value={amount} onChange={setAmount} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {categories.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityState={{ selected: c.id === category }} onPress={() => setCategory(c.id)}
            style={[s.pill, c.id === category && { backgroundColor: c.color }]}>
            <Ionicons name={c.icon} size={16} color={c.id === category ? '#fff' : c.color} />
            <T s={13} w="m" c={c.id === category ? '#fff' : C.ink}>{c.name}</T>
          </Pressable>
        ))}
      </View>
      <Methods value={method} onChange={setMethod} />
      <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={80} />
      <Button title="Save expense" disabled={!Number(amount) || !category} onPress={() => save({ amount: Number(amount), category_id: category, method, note: note.trim(), request_id: requestId })} />
    </Sheet>
  );
}

const ICONS = ['flash', 'bus', 'pencil', 'construct', 'water', 'wifi', 'fast-food', 'football', 'medkit', 'people', 'home', 'gift'];
const COLORS = ['#3546D0', '#13875F', '#C23A78', '#B86E00', '#0E7C99', '#7A45C4', '#D63F35'];

export function CategorySheet({ onClose, save }) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(ICONS[4]);
  const [color, setColor] = useState(COLORS[0]);
  return (
    <Sheet title="New category" onClose={onClose}>
      <View style={[s.preview, { backgroundColor: color }]}><Ionicons name={icon} size={34} color="#fff" /></View>
      <Field label="Name" value={name} onChangeText={setName} maxLength={30} />
      <View style={s.wrap}>
        {ICONS.map((i) => (
          <Pressable key={i} accessibilityLabel={i} accessibilityState={{ selected: i === icon }} onPress={() => setIcon(i)} style={[s.dot, i === icon && { backgroundColor: C.soft }]}>
            <Ionicons name={i} size={22} color={i === icon ? C.primary : C.mute} />
          </Pressable>
        ))}
      </View>
      <View style={s.wrap}>
        {COLORS.map((c) => (
          <Pressable key={c} accessibilityLabel={`Colour ${c}`} accessibilityState={{ selected: c === color }} onPress={() => setColor(c)}
            style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: 4, borderColor: c === color ? C.line : c }} />
        ))}
      </View>
      <Button title="Create" disabled={!name.trim()} onPress={() => save({ name: name.trim(), icon, color })} />
    </Sheet>
  );
}

const inDays = (n) => { const d = today(); d.setDate(d.getDate() + n); return dayIso(d); };

export function FeeSheet({ classes, students, onClose, save }) {
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [cls, setCls] = useState(classes[0]);
  const [student, setStudent] = useState(null);
  const [days, setDays] = useState(15);
  const inClass = students.filter((x) => x.cls === cls);
  return (
    <Sheet title="New fee" onClose={onClose}>
      <Money value={amount} onChange={setAmount} />
      <Field label="Fee name, e.g. Term 3" value={title} onChangeText={setTitle} maxLength={60} />
      <Chips items={classes} value={cls} onChange={(v) => { setCls(v); setStudent(null); }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[{ id: null, name: 'Whole class' }, ...inClass].map((x) => (
          <Pressable key={x.id ?? 'all'} accessibilityState={{ selected: x.id === student }} onPress={() => setStudent(x.id)} style={[s.pill, x.id === student && { backgroundColor: C.ink }]}>
            <T s={13} w="m" c={x.id === student ? '#fff' : C.mute}>{x.name}</T>
          </Pressable>
        ))}
      </ScrollView>
      <View style={s.wrap}>
        {[7, 15, 30].map((n) => (
          <Pressable key={n} accessibilityState={{ selected: n === days }} onPress={() => setDays(n)} style={[s.pill, n === days && { backgroundColor: C.ink }]}>
            <T s={13} w="m" c={n === days ? '#fff' : C.mute}>{`Due ${niceDay(inDays(n))}`}</T>
          </Pressable>
        ))}
      </View>
      <Button title="Add fee" disabled={!Number(amount) || !title.trim() || !cls}
        onPress={() => save({ title: title.trim(), amount: Number(amount), due_on: inDays(days), ...(student ? { student_id: student } : { cls }) })} />
    </Sheet>
  );
}

export function StaffSheet({ person, onClose, save }) {
  const [salary, setSalary] = useState(person.salary ? String(person.salary) : '');
  const [upi, setUpi] = useState(person.upi_id);
  return (
    <Sheet title={person.name} onClose={onClose}>
      <Money value={salary} onChange={setSalary} />
      <T s={12} c={C.mute} style={{ textAlign: 'center' }}>Monthly salary</T>
      <Field label="UPI ID" value={upi} onChangeText={setUpi} autoCapitalize="none" maxLength={80} />
      <Button title="Save" disabled={!Number(salary)} onPress={() => save({ salary: Number(salary), upi_id: upi.trim() })} />
    </Sheet>
  );
}

export function SchoolSheet({ school, onClose, save }) {
  const [name, setName] = useState(school.name);
  const [upi, setUpi] = useState(school.upi_id);
  return (
    <Sheet title="Receive by UPI" onClose={onClose}>
      <Field label="Name shown to payer" value={name} onChangeText={setName} maxLength={60} />
      <Field label="School UPI ID" value={upi} onChangeText={setUpi} autoCapitalize="none" maxLength={80} />
      <Button title="Save" disabled={!name.trim()} onPress={() => save({ name: name.trim(), upi_id: upi.trim() })} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(21,29,69,0.45)' },
  sheet: { backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '88%' },
  money: { minWidth: 150, fontSize: 34, height: 60, textAlign: 'center' },
  method: { flex: 1, minHeight: 66, borderRadius: 16, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 38, borderRadius: 19, backgroundColor: C.bg },
  preview: { alignSelf: 'center', width: 76, height: 76, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  dot: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
