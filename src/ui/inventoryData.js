// Inventory data. Live: the school server. Demo: sample rooms kept in memory.
import { api, live } from '../api';
import { dayIso } from './dates';
import { today } from '../staff';

let n = 0;
const id = (p) => `${p}${++n}`;
const items = [
  ['Bench', 'reorder-two', 2, 0, 0], ['Fan', 'aperture', 0, 4, 0], ['Tube light', 'bulb', 0, 4, 0], ['Blackboard', 'easel', 0, 1, 0],
  ['Teacher table', 'tablet-landscape', 0, 1, 0], ['Chair', 'person', 0, 1, 0], ['Computer', 'desktop', 0, 0, 180], ['Water cooler', 'water', 0, 0, 90],
].map(([name, icon, seats, per_class, service_days]) => ({ id: id('i'), name, icon, seats, per_class, service_days }));
const rooms = [['Class 7 A', 'class', 36], ['Class 8 B', 'class', 40], ['Computer lab', 'lab', 0], ['Corridor', 'common', 0]]
  .map(([name, kind, students]) => ({ id: id('r'), name, kind, students }));
const stock = [];
const put = (r, i, total, damaged = 0, serviced_on = null) => stock.push({ room_id: rooms[r].id, item_id: items[i].id, total, damaged, serviced_on });
put(0, 0, 18, 1); put(0, 1, 4); put(0, 2, 4, 1); put(0, 3, 1); put(0, 4, 1); put(0, 5, 1);
put(1, 0, 18, 2); put(1, 1, 3, 1); put(1, 2, 4); put(1, 3, 1, 1); put(1, 4, 1); put(1, 5, 1);
put(2, 1, 6); put(2, 6, 24, 3, '2026-05-10'); put(3, 7, 2, 1, '2026-08-01');
const task = (r, i, kind, title, qty, priority, status = 'Open') => ({ id: id('t'), room_id: rooms[r].id, item_id: items[i].id, kind, title, qty, priority, status, cost: 0, created_on: '2026-12-18', by: 'Sample' });
let tasks = [
  task(1, 3, 'repair', 'Repaint the blackboard', 1, 'Urgent'), task(1, 1, 'repair', 'Fan not turning', 1, 'Normal', 'Working'),
  task(3, 7, 'repair', 'Water cooler leaking', 1, 'Urgent'), task(2, 6, 'repair', '3 computers will not start', 3, 'Normal'),
];
const log = [];
const note = (what) => log.unshift({ id: id('l'), who: 'You', what, on_date: dayIso(today()) });
const find = (list, key) => list.find((x) => x.id === key);
const row = (room_id, item_id) => stock.find((s) => s.room_id === room_id && s.item_id === item_id);
const unused = (list, name, self) => { if (list.some((x) => x.id !== self && x.name.toLowerCase() === name.toLowerCase())) throw new Error('That name is already used'); };

const demo = {
  load: async () => ({ rooms: [...rooms], items: [...items], stock: stock.map((s) => ({ ...s })), tasks: tasks.map((t) => ({ ...t })), log: [...log] }),
  addRoom: async (r) => { unused(rooms, r.name); rooms.push({ ...r, id: id('r'), students: 0 }); note(`Added room ${r.name}`); },
  removeRoom: async (key) => {
    const room = find(rooms, key);
    if (room.students) throw new Error('A class with students cannot be removed');
    rooms.splice(rooms.indexOf(room), 1); tasks = tasks.filter((t) => t.room_id !== key); note(`Removed room ${room.name}`);
  },
  saveItem: async (i) => {
    unused(items, i.name, i.id);
    if (i.id) Object.assign(find(items, i.id), i); else items.push({ ...i, id: id('i'), icon: 'cube' });
    note(`Saved item ${i.name}`);
  },
  removeItem: async (key) => { note(`Removed item ${find(items, key).name}`); items.splice(items.indexOf(find(items, key)), 1); },
  setStock: async (room, item, c) => {
    const s = row(room, item);
    if (s) Object.assign(s, c); else stock.push({ room_id: room, item_id: item, ...c });
    note(`${find(rooms, room).name}: ${find(items, item).name} set to ${c.total}, ${c.damaged} damaged`);
  },
  addTask: async (t) => {
    if (tasks.some((x) => x.room_id === t.room_id && x.title === t.title && x.status !== 'Done')) throw new Error('This is already on the list');
    tasks.unshift({ ...t, id: id('t'), status: 'Open', cost: 0, created_on: dayIso(today()), by: 'You' });
    const s = row(t.room_id, t.item_id);
    if (s && t.kind === 'repair') {
      const open = tasks.filter((x) => x.room_id === t.room_id && x.item_id === t.item_id && x.kind === 'repair' && x.status !== 'Done').reduce((a, x) => a + x.qty, 0);
      s.damaged = Math.min(s.total, Math.max(s.damaged, open));
    }
    note(`${find(rooms, t.room_id).name}: ${t.title}`);
  },
  moveTask: async (key, { status, cost }) => {
    const t = find(tasks, key);
    Object.assign(t, { status, cost });
    let s = row(t.room_id, t.item_id);
    if (status === 'Done' && t.item_id) {
      if (t.kind === 'buy') { if (!s) stock.push(s = { room_id: t.room_id, item_id: t.item_id, total: 0, damaged: 0, serviced_on: null }); s.total += t.qty; }
      if (t.kind === 'repair' && s) s.damaged = Math.max(0, s.damaged - t.qty);
      if (t.kind === 'service' && s) s.serviced_on = dayIso(today());
    }
    note(`${t.title}: ${status}`);
  },
  removeTask: async (key) => { note(`Deleted work: ${find(tasks, key).title}`); tasks = tasks.filter((t) => t.id !== key); },
};

export const inventory = live
  ? {
    load: () => api.inventory(),
    addRoom: (r) => api.addRoom(r),
    removeRoom: (key) => api.removeRoom(key),
    saveItem: (i) => api.saveItem(i),
    removeItem: (key) => api.removeItem(key),
    setStock: (room, item, c) => api.setStock(room, item, c),
    addTask: (t) => api.addTask(t),
    moveTask: (key, change) => api.moveTask(key, change),
    removeTask: (key) => api.removeTask(key),
  }
  : demo;
