// Totals, shortages and service reminders from the raw lists.
export function summarise({ rooms, items, stock, tasks }, now) {
  const rows = new Map(stock.map((s) => [`${s.room_id}|${s.item_id}`, s]));
  const row = (room, item) => rows.get(`${room}|${item}`);
  const need = (room, item) => (room.kind !== 'class' ? 0 : item.seats ? Math.ceil(room.students / item.seats) : item.per_class);
  const blank = () => ({ total: 0, damaged: 0, short: 0 });
  const byRoom = Object.fromEntries(rooms.map((r) => [r.id, blank()]));
  const byItem = Object.fromEntries(items.map((i) => [i.id, blank()]));
  const all = blank();
  const due = [];
  rooms.forEach((r) => items.forEach((i) => {
    const s = row(r.id, i.id);
    const total = s?.total ?? 0;
    const damaged = s?.damaged ?? 0;
    const short = s ? Math.max(0, need(r, i) - (total - damaged)) : 0;
    [byRoom[r.id], byItem[i.id], all].forEach((x) => { x.total += total; x.damaged += damaged; x.short += short; });
    if (i.service_days && total && (!s.serviced_on || (now - new Date(`${s.serviced_on}T00:00:00`)) / 86400000 >= i.service_days)) {
      due.push({ room: r, item: i, last: s.serviced_on });
    }
  }));
  return { row, need, rooms: byRoom, items: byItem, ...all, due, pending: tasks.filter((t) => t.status !== 'Done').length };
}
