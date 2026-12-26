// Outline icons in the style of payment apps: dark line drawing with one blue accent.
import Svg, { Path } from 'react-native-svg';
import { C } from './theme';

// [dark strokes, accent strokes] on a 24 x 24 grid
const icons = {
  attendance: ['M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M4 10h16 M8 3v4 M16 3v4', 'M8.5 15l2.5 2.5 4.5-4.5'],
  work: ['M13 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9z M13 3v6h6', 'M12 18v-6 M9.5 14.5L12 12l2.5 2.5'],
  marks: ['M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M8.5 14L7 21l5-2.5 5 2.5-1.5-7', 'M9.5 9l2 2 3.5-3.5'],
  calendar: ['M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M4 10h16 M8 3v4 M16 3v4', 'M8 14h1 M12 14h1 M16 14h.5 M8 17h1 M12 17h1'],
  fees: ['M6 3h12v18l-3-2-3 2-3-2-3 2z', 'M9 8h6 M9 11h6 M10 8c4 0 4 6 0 6l4 3'],
  documents: ['M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z', 'M12 17v-5 M9.5 14l2.5-2.5 2.5 2.5'],
  leave: ['M14 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h9', 'M10 12h11 M17 8l4 4-4 4'],
  help: ['M4 5h16v11H10l-5 4v-4H4z', 'M8 10.5h.5 M12 10.5h.5 M16 10.5h.5'],
};

// Screen title -> icon
export const FEATURES = {
  Attendance: 'attendance', Assignments: 'work', Marks: 'marks', 'Academic calendar': 'calendar',
  Fees: 'fees', Documents: 'documents', Leave: 'leave', Help: 'help',
};

export default function Icon({ name, size = 32 }) {
  const [base, accent] = icons[name];
  const line = { fill: 'none', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d={base} stroke={C.ink} {...line} />
      <Path d={accent} stroke={C.primary} {...line} />
    </Svg>
  );
}
