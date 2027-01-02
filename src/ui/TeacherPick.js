// A short list of teachers to tap, with search once there are many.
import { useState } from 'react';
import { View } from 'react-native';
import { Chips } from './kit';
import { Search } from './adminKit';

const NONE = 'None';

export default function TeacherPick({ teachers, value, onChange }) {
  const [find, setFind] = useState('');
  // Two teachers may share a name, so the ID is added when needed.
  const label = (t) => (teachers.filter((x) => x.name === t.name).length > 1 ? `${t.name} · ${t.emp_id}` : t.name);
  const current = teachers.find((t) => t.id === value);
  const q = find.trim().toLowerCase();
  const shown = teachers.filter((t) => t.id === value || `${t.name} ${t.emp_id}`.toLowerCase().includes(q)).slice(0, 12);
  return (
    <View style={{ gap: 8 }}>
      {teachers.length > 12 && <Search value={find} onChange={setFind} />}
      <Chips items={[NONE, ...shown.map(label)]} value={current ? label(current) : NONE}
        onChange={(v) => onChange(teachers.find((t) => label(t) === v)?.id ?? null)} />
    </View>
  );
}
