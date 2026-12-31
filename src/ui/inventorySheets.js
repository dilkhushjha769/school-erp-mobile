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
import ItemIcon from './inventoryIcons';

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

const KINDS = { Repair: 'repair', Buy: 'buy', Service: 'service' };
const VERB = { Repair: 'to repair', Buy: 'to buy', Service: 'to service' };

const Pick = ({ icon, label, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.pick, pressed && { opacity: 0.6 }]}>
    <ItemIcon name={icon} size={52} />
    <T s={11} c={C.ink} numberOfLines={2} style={{ textAlign: 'center' }}>{label}</T>
  </Pressable>
);

// Two steps: tap the item, then say how many. A teacher only reports; the office can also order or service.
export function TaskSheet({ rooms, items, start, office, onClose, save }) {
  const [room, setRoom] = useState((rooms.find((r) => r.id === start.room) ?? rooms[0]).name);
  const [item, setItem] = useState(items.find((i) => i.id === start.item)); // null = something else
  const [kind, setKind] = useState('Repair');
  const [urgent, setUrgent] = useState(false);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  if (item === undefined) {
    return (
      <Sheet title="What is the problem with?" onClose={onClose}>
        <View style={s.picks}>
          {items.map((i) => <Pick key={i.id} icon={i.icon} label={i.name} onPress={() => setItem(i)} />)}
          <Pick icon="cube" label="Something else" onPress={() => setItem(null)} />
        </View>
      </Sheet>
    );
  }
  const title = note.trim() || (item ? `${item.name}: ${qty} ${VERB[kind]}` : '');
  return (
    <Sheet title={item?.name ?? 'Something else'} onClose={onClose}>
      <Pressable accessibilityRole="button" accessibilityLabel="Change item" onPress={() => setItem(undefined)} style={{ alignItems: 'center', gap: 4 }}>
        <ItemIcon name={item?.icon ?? 'cube'} size={72} />
        <T s={12} w="m" c={C.primary}>Change</T>
      </Pressable>
      {rooms.length > 1 && !start.room && <Chips items={rooms.map((r) => r.name)} value={room} onChange={setRoom} />}
      {office && item && <Chips items={Object.keys(KINDS)} value={kind} onChange={setKind} />}
      {item && <Stepper label="How many" value={qty} onChange={(v) => setQty(Math.max(1, v))} max={1000} />}
      <TextInput style={input} value={note} onChangeText={setNote} maxLength={80} placeholder={item ? 'Add a note (optional)' : 'What is wrong?'} placeholderTextColor={C.mute} accessibilityLabel="Note" />
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: urgent }} onPress={() => setUrgent(!urgent)} style={[s.urgent, urgent && { backgroundColor: '#FCE5E3' }]}>
        <Ionicons name={urgent ? 'flash' : 'flash-outline'} size={20} color={urgent ? C.bad : C.mute} />
        <T w="m" c={urgent ? C.bad : C.mute} style={{ flex: 1 }}>Urgent</T>
        <Ionicons name={urgent ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={urgent ? C.bad : C.mute} />
      </Pressable>
      <Button title="Send" icon="send" disabled={!title}
        onPress={() => save({ room_id: rooms.find((r) => r.name === room).id, item_id: item?.id ?? null, kind: item ? KINDS[kind] : 'other', priority: urgent ? 'Urgent' : 'Normal', qty: item ? qty : 1, title })} />
    </Sheet>
  );
}

// Count a whole room in one go.
export function CountSheet({ room, items, row, need, onClose, save }) {
  const [counts, setCounts] = useState(() => Object.fromEntries(items.map((i) => [i.id, row(room.id, i.id)?.total ?? 0])));
  const changes = items.flatMap((i) => {
    const old = row(room.id, i.id);
    const total = counts[i.id];
    if (old ? old.total === total : !total && !need(room, i)) return [];
    return [[i.id, { total, damaged: Math.min(old?.damaged ?? 0, total), serviced_on: old?.serviced_on ?? null }]];
  });
  return (
    <Sheet title={`Count ${room.name}`} onClose={onClose}>
      {items.map((i) => (
        <View key={i.id} style={s.stepper}>
          <ItemIcon name={i.icon} size={36} />
          <View style={{ flex: 1 }}>
            <Stepper label={i.name} value={counts[i.id]} onChange={(v) => setCounts((c) => ({ ...c, [i.id]: v }))} />
          </View>
        </View>
      ))}
      <Button title="Save count" icon="checkmark" onPress={() => save(changes)} />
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
  number: { width: 60, textAlign: 'center', paddingHorizontal: 4 },
  picks: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  pick: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  urgent: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: 14, backgroundColor: C.bg, paddingHorizontal: 14 },
});
