import { useState } from 'react';
import Month from './Month';
import { C } from './theme';
import { iso } from './dates';
import { today } from '../staff';

// A month calendar. `min` is the first day that can be chosen; values are "YYYY-MM-DD".
export default function DatePicker({ value, min, onChange }) {
  const [shown, setShown] = useState(() => {
    const [y, m] = (value ?? min ?? iso(today().getFullYear(), today().getMonth(), 1)).split('-').map(Number);
    return { year: y, month: m - 1 };
  });
  const { year, month } = shown;
  const move = (by) => { const d = new Date(year, month + by, 1); setShown({ year: d.getFullYear(), month: d.getMonth() }); };
  const first = !!min && iso(year, month, 1) <= min;
  const now = today();
  return (
    <Month year={year} month={month} nav onPrev={first ? undefined : () => move(-1)} onNext={() => move(1)} selected={null}
      onSelect={(d) => { const day = iso(year, month, d); if (!min || day >= min) onChange(day); }}
      cell={(d) => {
        const day = iso(year, month, d);
        if (day === value) return { bg: C.primary, fg: '#fff', label: 'selected' };
        if (min && day < min) return { fg: C.line, label: 'not available' };
        return day === iso(now.getFullYear(), now.getMonth(), now.getDate()) ? { bg: C.soft, fg: C.primary, label: 'today' } : null;
      }} />
  );
}
