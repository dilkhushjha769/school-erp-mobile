// The bottom sheets of the inventory screen.
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T, Button, Chips } from './kit';
import { Soft, input } from './teacher';
import { Sheet } from './financeSheets';
import { dayIso } from './dates';
import { today } from '../staff';
import { C } from './theme';

const num = (v) => Number(v.replace(/\D/g, '').slice(0, 5)) || 0;

const Stepper = ({ label, value, onChange, max = 10000 }) => {
  const set = (v) => onChange(Math.min(max, Math.max(0, v)));
  return (
    <View style={s.stepper}>
      <T w="m" style={{ flex: 1 }}>{label}</T>
      <Pressable accessibilityLabel={`Less ${label}`} onPress={() => set(value - 1)} style={s.round}><Ionicons name="remove" size={20} color={C.primary} /></Pressable>
      <TextInput accessibilityLabel={label} value={String(value)} onChangeText={(v) => set(num(v))} keyboardType="number-pad" selectTextOnFocus style={[input, s.number]} />
      <Pressable accessibilityLabel={`More ${label}`} onPress={() => set(value + 1)} style={s.round}><Ionicons name="add" size={20} color={C.primary} /></Pressable>
    </View>
  );
};

export function StockSheet({ room, item, row, onClose, save }) {
  const [total, setTotal] = useState(row?.total ?? 0);
  const [damaged, setDamaged] = useState(row?.damaged ?? 0);
  const [serviced, setServiced] = useState(row?.serviced_on ?? null);
  return (
    <Sheet title={`${item.name} · ${room.name}`} onClose={onClose}>
      <Stepper label="Total" value={total} onChange={(v) => { setTotal(v); setDamaged((d) => Math.min(d, v)); }} />
      <Stepper label="Damaged" value={damaged} onChange={setDamaged} max={total} />
      {item.service_days > 0 && (
        <Soft title={serviced ? `Last serviced ${serviced}. Mark serviced today` : 'Mark serviced today'} onPress={() => setServiced(dayIso(today()))} />
      )}
      <Button title="Save" icon="checkmark" onPress={() => save({ total, damaged, serviced_on: serviced })} />
    </Sheet>
  );
}

const KINDS = { Repair: 'repair', Buy: 'buy', Service: 'service', Other: 'other' };

// A teacher reports repairs and other problems; only the office orders or services.
export function TaskSheet({ rooms, items, start, office, onClose, save }) {
  const [room, setRoom] = useState((rooms.find((r) => r.id === start.room) ?? rooms[0]).name);
  const [item, setItem] = useState(items.find((i) => i.id === start.item)?.name ?? 'None');
  const [kind, setKind] = useState('Repair');
  const [priority, setPriority] = useState('Normal');
  const [qty, setQty] = useState(1);
  const [title, setTitle] = useState('');
  const auto = item === 'None' ? '' : `${kind} ${qty} ${item.toLowerCase()}`;
  return (
    <Sheet title={office ? 'New work' : 'Report a problem'} onClose={onClose}>
      <T s={12} c={C.mute}>Where</T>
      <Chips items={rooms.map((r) => r.name)} value={room} onChange={setRoom} />
      <T s={12} c={C.mute}>Item</T>
      <Chips items={['None', ...items.map((i) => i.name)]} value={item} onChange={setItem} />
      <Chips items={office ? Object.keys(KINDS) : ['Repair', 'Other']} value={kind} onChange={setKind} />
      <Chips items={['Low', 'Normal', 'Urgent']} value={priority} onChange={setPriority} />
      <Stepper label="How many" value={qty} onChange={(v) => setQty(Math.max(1, v))} max={1000} />
      <TextInput style={input} value={title} onChangeText={setTitle} maxLength={80} placeholder={auto || 'What needs to be done?'} placeholderTextColor={C.mute} accessibilityLabel="What needs to be done" />
      <Button title="Add to list" icon="add" disabled={!(title.trim() || auto)}
        onPress={() => save({ room_id: rooms.find((r) => r.name === room).id, item_id: items.find((i) => i.name === item)?.id ?? null, kind: KINDS[kind], priority, qty, title: title.trim() || auto })} />
    </Sheet>
  );
}

export function DoneSheet({ task, onClose, save }) {
  const [cost, setCost] = useState('');
  return (
    <Sheet title="Finish work" onClose={onClose}>
      <T>{task.title}</T>
      <TextInput style={input} value={cost} onChangeText={(v) => setCost(v.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" placeholder="Cost in ₹ (optional)" placeholderTextColor={C.mute} accessibilityLabel="Cost in rupees" />
      <T s={12} c={C.mute}>A cost is added to Finance under Repairs, as cash.</T>
      <Button title="Mark done" icon="checkmark-done" onPress={() => save(Number(cost) || 0)} />
    </Sheet>
  );
}

export function ItemSheet({ item, onClose, save, remove }) {
  const [name, setName] = useState(item?.name ?? '');
  const [seats, setSeats] = useState(item?.seats ?? 0);
  const [per, setPer] = useState(item?.per_class ?? 0);
  const [days, setDays] = useState(item?.service_days ?? 0);
  return (
    <Sheet title={item ? 'Edit item' : 'New item'} onClose={onClose}>
      <TextInput style={input} value={name} onChangeText={setName} maxLength={30} placeholder="Item name" placeholderTextColor={C.mute} accessibilityLabel="Item name" />
      <Stepper label="Students per item" value={seats} onChange={setSeats} max={20} />
      {!seats && <Stepper label="Needed in each class" value={per} onChange={setPer} max={500} />}
      <Stepper label="Service every (days)" value={days} onChange={setDays} max={1825} />
      <T s={12} c={C.mute}>Use “students per item” for benches. 0 switches a rule off.</T>
      <Button title="Save item" icon="checkmark" disabled={!name.trim()} onPress={() => save({ id: item?.id ?? null, name: name.trim(), seats, per_class: per, service_days: days })} />
      {item && <Soft title="Remove item" color={C.bad} onPress={remove} />}
    </Sheet>
  );
}

const ROOMS = { Class: 'class', Lab: 'lab', Office: 'office', Common: 'common' };
export function RoomSheet({ onClose, save }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState('Class');
  return (
    <Sheet title="New room" onClose={onClose}>
      <TextInput style={input} value={name} onChangeText={setName} maxLength={40} placeholder="e.g. Class 9 A, Library" placeholderTextColor={C.mute} accessibilityLabel="Room name" />
      <Chips items={Object.keys(ROOMS)} value={kind} onChange={setKind} />
      <Button title="Add room" icon="add" disabled={!name.trim()} onPress={() => save({ name: name.trim(), kind: ROOMS[kind] })} />
    </Sheet>
  );
}

const s = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 40, height: 40, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  number: { width: 76, textAlign: 'center' },
});
