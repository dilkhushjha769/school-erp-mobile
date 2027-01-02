// School inventory on one screen. Admin manages; teachers see their classes and report problems.
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { Loading, Soft, useLoad, niceDay, input } from '../../ui/teacher';
import { StockSheet, TaskSheet, CountSheet, DoneSheet, ItemSheet, RoomSheet } from '../../ui/inventorySheets';
import { inventory } from '../../ui/inventoryData';
import { sharePdf } from '../../ui/inventoryReport';
import { ask, say } from '../../ui/pick';
import { today } from '../../staff';
import { useStore } from '../../store';
import { C } from '../../ui/theme';
import { summarise } from '../../ui/inventoryMath';
import ItemIcon from '../../ui/inventoryIcons';
import { Classroom, Count, Clear } from '../../ui/inventoryArt';
import { Appear } from '../../ui/motion';

const TABS = [['home', 'Overview', 'grid'], ['rooms', 'Rooms', 'business'], ['items', 'Items', 'cube'], ['work', 'To do', 'construct']];
const PRIORITY = { Urgent: C.bad, Normal: C.warn, Low: C.mute };

// A small count with an icon: red wrench for damaged, amber minus for short.
const Flag = ({ icon, n, color, label }) => (n > 0 ? (
  <View accessibilityLabel={`${n} ${label}`} style={[s.flag, { backgroundColor: `${color}1A` }]}>
    <Ionicons name={icon} size={11} color={color} /><T s={11} w="b" c={color}>{n}</T>
  </View>
) : null);
const Flags = ({ damaged, short }) => (
  <View style={{ flexDirection: 'row', gap: 4, minHeight: 20 }}>
    <Flag icon="construct" n={damaged} color={C.bad} label="damaged" />
    <Flag icon="remove-circle" n={short} color={C.warn} label="short" />
  </View>
);
const Round = ({ icon, label, color = C.primary, onPress, disabled }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={6}
    style={({ pressed }) => [s.round, { backgroundColor: `${color}14` }, (pressed || disabled) && { opacity: 0.45 }]}>
    <Ionicons name={icon} size={18} color={color} />
  </Pressable>
);
const Tile = ({ n = 0, icon, name, value, of, damaged, short, onPress }) => (
  <Appear delay={n * 45} style={s.cell}>
  <Pressable accessibilityRole="button" accessibilityLabel={`${name}, ${value}`} onPress={onPress} style={({ pressed }) => [s.tile, pressed && { transform: [{ scale: 0.96 }] }]}>
    <ItemIcon name={icon} />
    <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
      <T s={22} w="b">{value}</T>
      {of > 0 && <T s={12} c={C.mute}>{`/${of}`}</T>}
    </View>
    <T s={11} c={C.mute} numberOfLines={1}>{name}</T>
    <Flags damaged={damaged} short={short} />
  </Pressable>
  </Appear>
);
const Add = ({ label, onPress }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.tile, s.cell, s.add]}>
    <Ionicons name="add" size={28} color={C.primary} />
    <T s={11} w="m" c={C.primary}>{label}</T>
  </Pressable>
);

export default function Inventory() {
  const { role } = useStore();
  const office = role === 'admin';
  const [tab, setTab] = useState('home');
  const [open, setOpen] = useState(null); // room id
  const [find, setFind] = useState('');
  const [done, setDone] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [history, setHistory] = useState(false);
  const { data, error, busy, load, run } = useLoad(inventory.load);

  if (role !== 'admin' && role !== 'teacher') return <Redirect href="/teacher" />;

  const close = () => setSheet(null);
  const save = async (action) => { if (!busy && (await run(action))) close(); };
  const sum = data && summarise(data, today());
  const room = data?.rooms.find((r) => r.id === open);
  const roomName = (id) => data.rooms.find((r) => r.id === id)?.name ?? '';
  const q = find.trim().toLowerCase();
  const report = (start = {}) => (data.rooms.length ? setSheet({ type: 'task', start }) : say('No rooms', 'Add a room first.'));

  const Task = ({ t }) => (
    <Card style={[st.row, { padding: 12, gap: 10 }]}>
      <ItemIcon name={data.items.find((i) => i.id === t.item_id)?.icon} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <T s={13} w="m" numberOfLines={2}>{t.title}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View accessibilityLabel={t.priority} style={[s.dot, { backgroundColor: t.status === 'Done' ? C.good : PRIORITY[t.priority] }]} />
          <T s={11} c={C.mute} numberOfLines={1}>{roomName(t.room_id)}</T>
        </View>
      </View>
      {office && t.status !== 'Done' && (
        <>
          <Round icon={t.status === 'Open' ? 'play' : 'hourglass'} label={t.status === 'Open' ? 'Start' : 'In progress'} disabled={t.status !== 'Open' || busy}
            onPress={() => run(() => inventory.moveTask(t.id, { status: 'Working', cost: 0 }))} />
          <Round icon="checkmark" label="Done" color={C.good} onPress={() => setSheet({ type: 'done', task: t })} />
        </>
      )}
      {office && <Round icon="trash-outline" label="Delete" color={C.mute} onPress={async () => { if (await ask('Delete this work?', t.title, 'Delete')) run(() => inventory.removeTask(t.id)); }} />}
    </Card>
  );

  return (
    <Screen title={room ? room.name : 'Inventory'} back={!room}
      right={(
        <>
          {room && <Round icon="close" label="All rooms" onPress={() => setOpen(null)} />}
          {data && !room && <Round icon="download-outline" label="PDF report" onPress={() => sharePdf(data, sum).catch((e) => say('Report not made', e.message))} />}
        </>
      )}
      footer={data && !room && (
        <View style={s.bar}>
          {TABS.map(([id, label, icon]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => { setTab(id); setFind(''); }} style={s.tab}>
              <Ionicons name={tab === id ? icon : `${icon}-outline`} size={22} color={tab === id ? C.primary : C.mute} />
              <T s={11} w="m" c={tab === id ? C.primary : C.mute}>{label}</T>
            </Pressable>
          ))}
        </View>
      )}>
      <Loading data={data} error={error} onRetry={load} />

      {room && (() => {
        const counted = data.items.filter((i) => sum.row(room.id, i.id) && (sum.row(room.id, i.id).total || sum.need(room, i)));
        return (
          <>
            {room.kind === 'class' && (
              <View style={s.meta}><Ionicons name="people" size={16} color={C.mute} /><T s={13} c={C.mute}>{`${room.students} students`}</T></View>
            )}
            {!counted.length && <Clear text="Not counted yet" />}
            {counted.length > 0 && (
              <Card style={{ paddingVertical: 4 }}>
                {counted.map((i, n) => {
                  const row = sum.row(room.id, i.id);
                  const short = Math.max(0, sum.need(room, i) - (row.total - row.damaged));
                  return (
                    <Pressable key={i.id} accessibilityRole="button" onPress={() => (office ? setSheet({ type: 'stock', item: i, row }) : report({ room: room.id, item: i.id }))}
                      style={[s.line, n > 0 && s.divider]}>
                      <ItemIcon name={i.icon} size={36} />
                      <View style={{ flex: 1 }}>
                        <T s={14} w="m">{i.name}</T>
                        {(row.damaged > 0 || short > 0) && (
                          <T s={11} c={row.damaged ? C.bad : C.warn}>{[row.damaged > 0 && `${row.damaged} broken`, short > 0 && `need ${short} more`].filter(Boolean).join(' · ')}</T>
                        )}
                      </View>
                      {!row.damaged && !short && <Ionicons name="checkmark-circle" size={16} color={C.good} />}
                      <T s={18} w="b" style={{ minWidth: 32, textAlign: 'right' }}>{row.total}</T>
                    </Pressable>
                  );
                })}
              </Card>
            )}
            {office && <Button title={counted.length ? 'Update count' : 'Count this room'} icon="list" onPress={() => setSheet({ type: 'count' })} />}
            <Soft title="Report a problem" onPress={() => report({ room: room.id })} />
            {data.tasks.filter((t) => t.room_id === room.id && t.status !== 'Done').map((t) => <Task key={t.id} t={t} />)}
            {office && !room.students && (
              <Soft title="Remove room" color={C.bad} onPress={async () => { if (await ask(`Remove ${room.name}?`, 'Its counts and work list are deleted.', 'Remove') && await run(() => inventory.removeRoom(room.id))) setOpen(null); }} />
            )}
          </>
        );
      })()}

      {data && !room && tab === 'home' && (
        <>
          <Card style={s.hero}>
            <View style={[st.row, { justifyContent: 'space-between' }]}>
              <View>
                <T s={12} c="#C9C9D1">Items in school</T>
                <Count value={sum.total} s={40} w="b" c="#fff" />
              </View>
              <Classroom />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[['construct', sum.damaged, 'Damaged', 'items'], ['remove-circle', sum.short, 'Short', 'rooms'], ['time', sum.pending, 'To do', 'work']].map(([icon, value, label, to]) => (
                <Pressable key={label} accessibilityRole="button" onPress={() => setTab(to)} style={s.heroStat}>
                  <Ionicons name={icon} size={18} color={C.bus} />
                  <Count value={value} s={20} w="b" c="#fff" />
                  <T s={11} c="#C9C9D1">{label}</T>
                </Pressable>
              ))}
            </View>
          </Card>
          {sum.due.length > 0 && (
            <>
              <T s={15} w="b">Service due</T>
              <View style={s.grid}>
                {sum.due.map((d) => (
                  <Pressable key={`${d.room.id}${d.item.id}`} accessibilityRole="button" accessibilityLabel={`${d.item.name} service due, ${d.room.name}`} onPress={() => setOpen(d.room.id)} style={s.due}>
                    <ItemIcon name={d.item.icon} size={36} />
                    <T s={12} w="m" numberOfLines={1} style={{ flex: 1 }}>{d.room.name}</T>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          {!data.tasks.some((t) => t.priority === 'Urgent' && t.status !== 'Done') && <Clear done text="Nothing urgent" />}
          {data.tasks.some((t) => t.priority === 'Urgent' && t.status !== 'Done') && <T s={15} w="b">Urgent</T>}
          {data.tasks.filter((t) => t.priority === 'Urgent' && t.status !== 'Done').map((t) => <Task key={t.id} t={t} />)}
          {data.log.length > 0 && <Soft title={history ? 'Hide history' : 'History'} onPress={() => setHistory(!history)} />}
          {history && (
            <Card style={{ gap: 10 }}>
              {data.log.slice(0, 15).map((l) => (
                <View key={l.id}><T s={12}>{l.what}</T><T s={11} c={C.mute}>{`${l.who} · ${niceDay(l.on_date)}`}</T></View>
              ))}
            </Card>
          )}
        </>
      )}

      {data && !room && (tab === 'rooms' || tab === 'items') && (
        <TextInput style={[input, { backgroundColor: C.card }]} value={find} onChangeText={setFind} placeholder="Search" placeholderTextColor={C.mute} accessibilityLabel="Search" />
      )}

      {data && !room && tab === 'rooms' && (
        <>
          {!data.rooms.length && <Clear text={office ? 'No rooms yet' : 'No class is assigned to you yet'} />}
          {data.rooms.filter((r) => r.name.toLowerCase().includes(q)).map((r, n) => {
            const x = sum.rooms[r.id];
            const has = data.items.filter((i) => sum.row(r.id, i.id)?.total);
            return (
              <Appear key={r.id} delay={n * 60}>
              <Card style={{ gap: 12 }} onPress={() => setOpen(r.id)}>
                <View style={st.row}>
                  <T s={16} w="b" style={{ flex: 1 }}>{r.name}</T>
                  <Flags damaged={x.damaged} short={x.short} />
                  <Ionicons name="chevron-forward" size={18} color={C.mute} />
                </View>
                {!has.length && <T s={12} c={C.mute}>Not counted yet</T>}
                {has.length > 0 && (
                  <View style={s.strip}>
                    {has.slice(0, 6).map((i) => (
                      <View key={i.id} accessibilityLabel={`${sum.row(r.id, i.id).total} ${i.name}`} style={s.mini}>
                        <ItemIcon name={i.icon} size={24} plain />
                        <T s={12} w="b">{sum.row(r.id, i.id).total}</T>
                      </View>
                    ))}
                  </View>
                )}
              </Card>
              </Appear>
            );
          })}
          {office && <Soft title="+ New room" onPress={() => setSheet({ type: 'room' })} />}
        </>
      )}

      {data && !room && tab === 'items' && (
        <View style={s.grid}>
          {data.items.filter((i) => i.name.toLowerCase().includes(q)).map((i, n) => (
            <Tile key={i.id} n={n} icon={i.icon} name={i.name} value={sum.items[i.id].total} damaged={sum.items[i.id].damaged} short={sum.items[i.id].short}
              onPress={office ? () => setSheet({ type: 'item', item: i }) : undefined} />
          ))}
          {office && <Add label="New item" onPress={() => setSheet({ type: 'item' })} />}
        </View>
      )}

      {data && !room && tab === 'work' && (
        <>
          <Button title={office ? 'New work' : 'Report a problem'} icon="add" onPress={() => report()} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[[false, 'Pending'], [true, 'Done']].map(([v, label]) => (
              <Pressable key={label} accessibilityState={{ selected: done === v }} onPress={() => setDone(v)} style={[st.chip, done === v && { backgroundColor: C.ink }]}>
                <T s={13} w="m" c={done === v ? '#fff' : C.mute}>{label}</T>
              </Pressable>
            ))}
          </View>
          {!data.tasks.some((t) => (t.status === 'Done') === done) && <Clear done={!done} text={done ? 'Nothing finished yet' : 'All caught up'} />}
          {data.tasks.filter((t) => (t.status === 'Done') === done).map((t, n) => <Appear key={t.id} delay={n * 50}><Task t={t} /></Appear>)}
        </>
      )}

      {sheet?.type === 'stock' && room && <StockSheet room={room} item={sheet.item} row={sheet.row} onClose={close} save={(c) => save(() => inventory.setStock(room.id, sheet.item.id, c))} />}
      {sheet?.type === 'count' && room && (
        <CountSheet room={room} items={data.items} row={sum.row} need={sum.need} onClose={close}
          save={(changes) => save(async () => { for (const [item, c] of changes) await inventory.setStock(room.id, item, c); })} />
      )}
      {sheet?.type === 'task' && <TaskSheet rooms={data.rooms} items={data.items} start={sheet.start} office={office} onClose={close} save={(t) => save(() => inventory.addTask(t))} />}
      {sheet?.type === 'done' && <DoneSheet task={sheet.task} onClose={close} save={(cost) => save(() => inventory.moveTask(sheet.task.id, { status: 'Done', cost }))} />}
      {sheet?.type === 'item' && (
        <ItemSheet item={sheet.item} onClose={close} save={(i) => save(() => inventory.saveItem(i))}
          remove={async () => { if (await ask(`Remove ${sheet.item.name}?`, 'It leaves every room’s list.', 'Remove')) save(() => inventory.removeItem(sheet.item.id)); }} />
      )}
      {sheet?.type === 'room' && <RoomSheet onClose={close} save={(r) => save(() => inventory.addRoom(r))} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '31%' },
  tile: { flexGrow: 1, backgroundColor: C.card, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 6, alignItems: 'center', gap: 4 },
  add: { justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, backgroundColor: 'transparent' },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  round: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hero: { backgroundColor: C.ink, gap: 8, padding: 20, borderRadius: 26 },
  heroStat: { flex: 1, backgroundColor: '#FFFFFF14', borderRadius: 16, paddingVertical: 10, alignItems: 'center', gap: 2 },
  due: { width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 18, padding: 10 },
  strip: { flexDirection: 'row', justifyContent: 'flex-start', gap: 8 },
  mini: { width: 44, alignItems: 'center', gap: 4, backgroundColor: C.bg, borderRadius: 14, paddingVertical: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divider: { borderTopWidth: 1, borderColor: C.line },
  bar: { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line, paddingVertical: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
});
