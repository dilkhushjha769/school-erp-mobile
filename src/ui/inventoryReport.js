// A printable inventory report: print dialog on web, a PDF to share on a phone.
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const table = (head, rows) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;

export async function sharePdf({ rooms, items, tasks }, sum) {
  const html = `<style>body{font-family:sans-serif;color:#151D45}table{width:100%;border-collapse:collapse;margin-bottom:24px}th,td{border:1px solid #E4E7F2;padding:6px;text-align:left;font-size:12px}</style>
    <h2>School inventory</h2><h3>All items</h3>
    ${table(['Item', 'Total', 'Damaged', 'Short'], items.map((i) => [i.name, sum.items[i.id].total, sum.items[i.id].damaged, sum.items[i.id].short]))}
    <h3>Room by room</h3>
    ${table(['Room', 'Item', 'Total', 'Damaged'], rooms.flatMap((r) => items.filter((i) => sum.row(r.id, i.id)).map((i) => [r.name, i.name, sum.row(r.id, i.id).total, sum.row(r.id, i.id).damaged])))}
    <h3>Work pending</h3>
    ${table(['Room', 'Work', 'Priority', 'Status'], tasks.filter((t) => t.status !== 'Done').map((t) => [rooms.find((r) => r.id === t.room_id)?.name ?? '', t.title, t.priority, t.status]))}`;
  if (Platform.OS === 'web') {
    const w = window.open('', '_blank');
    if (!w) throw new Error('Allow pop-ups to print the report.');
    w.document.write(html);
    w.document.close();
    w.print();
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf' });
}
