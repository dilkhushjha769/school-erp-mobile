// Small salary helpers shared by the teacher home and the salary screen.
import { MONTHS } from './dates';

export const money = (n) => `₹${n.toLocaleString('en-IN')}`;
const sum = (rows) => rows.reduce((a, [, v]) => a + Number(v), 0);
export const net = (s) => sum(s.earnings) - sum(s.deductions);
export const monthName = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const validUpi = (v) => /^[A-Za-z0-9._-]+@[A-Za-z0-9._-]+$/.test(v) && v.length <= 80;
