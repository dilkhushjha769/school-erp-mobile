// One small drawing for each stage of school: blocks, a flask, books and a graduation cap.
import Svg, { Circle, G, Path, Rect, Text } from 'react-native-svg';

const art = [
  <G key="primary"><Rect x="10" y="34" width="22" height="22" rx="5" fill="#FF8A5C" /><Rect x="34" y="34" width="22" height="22" rx="5" fill="#13875F" /><Rect x="22" y="11" width="22" height="22" rx="5" fill="#C23A78" /><Text x="21" y="50" fontSize="14" fontWeight="bold" fill="#fff" textAnchor="middle">B</Text><Text x="45" y="50" fontSize="14" fontWeight="bold" fill="#fff" textAnchor="middle">C</Text><Text x="33" y="27" fontSize="14" fontWeight="bold" fill="#fff" textAnchor="middle">A</Text></G>,
  <G key="middle"><Path d="M25 8h16M28 8v16L14 48q-4 9 5 9h28q9 0 5-9L38 24V8" stroke="#0F766E" strokeWidth="4" fill="#fff" strokeLinecap="round" strokeLinejoin="round" /><Path d="M21 40h24l6 11q2 3-3 3H18q-5 0-3-3z" fill="#5FB3A8" /><Circle cx="29" cy="46" r="3" fill="#fff" /><Circle cx="38" cy="50" r="2" fill="#fff" /></G>,
  <G key="secondary"><Rect x="9" y="42" width="48" height="12" rx="3" fill="#C23A78" /><Rect x="13" y="30" width="44" height="12" rx="3" fill="#0F766E" /><Rect x="11" y="18" width="38" height="12" rx="3" fill="#FF8A5C" /><Path d="M16 24h12M19 36h18M15 48h16" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></G>,
  <G key="senior"><Path d="M18 31v13q15 12 30 0V31" fill="#7A45C4" /><Path d="M4 24L33 10l29 14-29 14z" fill="#12302C" /><Path d="M54 28v18" stroke="#FF8A5C" strokeWidth="3" strokeLinecap="round" /><Circle cx="54" cy="49" r="4" fill="#FF8A5C" /></G>,
];

export default function StageArt({ stage, size = 58 }) {
  return <Svg width={size} height={size} viewBox="0 0 66 66" aria-hidden>{art[stage]}</Svg>;
}
