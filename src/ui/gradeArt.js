// A different drawing for each class, 1 to 12, with the colours of its card.
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

const K = '#141418';
const Y = '#FFC629';
const R = '#E0574E';
const GR = '#1AA579';
const P = '#7A45C4';
const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };

// [colour, tint, drawing on a 66 x 66 grid]
export const GRADE_LOOK = [
  // 1: building blocks
  ['#C23A78', '#FBE7F0', <G key="1"><Rect x="8" y="36" width="24" height="22" rx="5" fill={Y} /><Rect x="35" y="36" width="24" height="22" rx="5" fill={GR} /><Path d="M21 34l12-22 13 22z" fill={R} /><Circle cx="20" cy="47" r="5" fill="#fff" /><Rect x="42" y="42" width="10" height="10" rx="2" fill="#fff" /></G>],
  // 2: crayons
  ['#B86E00', '#FFF0D6', <G key="2">{[[12, R], [27, GR], [42, P]].map(([x, c], i) => <G key={x}><Rect x={x} y={22 + (i % 2) * 5} width="12" height={36 - (i % 2) * 5} rx="3" fill={c} /><Path d={`M${x} ${22 + (i % 2) * 5}l6-13 6 13z`} fill="#F2C29B" /><Path d={`M${x + 4} ${13 + (i % 2) * 5}l2-4 2 4z`} fill={c} /><Rect x={x} y="44" width="12" height="5" fill="#fff" opacity="0.6" /></G>)}</G>],
  // 3: paint palette
  ['#7A45C4', '#F0E8FB', <G key="3"><Path d="M33 8C17 8 7 19 7 33s11 25 26 25c7 0 7-5 5-9s0-8 6-8h7c6 0 9-4 8-10C57 17 47 8 33 8z" fill="#fff" stroke={P} strokeWidth="3" /><Circle cx="21" cy="25" r="5" fill={R} /><Circle cx="35" cy="19" r="5" fill={Y} /><Circle cx="47" cy="27" r="5" fill={GR} /><Circle cx="19" cy="40" r="5" fill={P} /></G>],
  // 4: kite
  ['#0E7C99', '#DCF2F7', <G key="4"><Path d="M38 5l19 19-19 23-19-23z" fill={R} /><Path d="M38 5v42L19 24z" fill={Y} /><Path d="M19 24h38M38 5v42" stroke="#fff" strokeWidth="2" /><Path d="M38 47c-2 9-14 2-18 13" stroke={K} strokeWidth="2.5" {...line} /><Path d="M30 51l7 5v-9zM22 56l-7 0 5 6z" fill={P} /></G>],
  // 5: globe on a stand
  ['#13875F', '#DFF4EC', <G key="5"><Circle cx="33" cy="29" r="21" fill="#6DB7F2" /><Path d="M21 16q10-6 14 2t-3 9q-9 0-8 9-8-6-3-20zM39 33q11-4 13 2-4 10-13 12z" fill={GR} /><Path d="M53 15a26 26 0 0 1-6 35M33 55v5M21 61h24" stroke={K} strokeWidth="3.5" {...line} /></G>],
  // 6: flask
  ['#0F766E', '#DCF3F0', <G key="6"><Path d="M26 8h14M28 8v16L15 48q-4 9 5 9h26q9 0 5-9L38 24V8" stroke={K} strokeWidth="3.5" fill="#fff" strokeLinecap="round" strokeLinejoin="round" /><Path d="M22 39h22l6 12q2 3-3 3H19q-5 0-3-3z" fill={GR} /><Circle cx="30" cy="46" r="3" fill="#fff" /><Circle cx="39" cy="49" r="2" fill="#fff" /><Circle cx="47" cy="15" r="3" fill={Y} /></G>],
  // 7: growing plant
  ['#4D7C0F', '#ECF6DA', <G key="7"><Path d="M33 40V20" stroke="#4D7C0F" strokeWidth="4" {...line} /><Path d="M33 28C19 30 13 22 14 14c10-2 19 3 19 14zM33 22c0-11 8-17 19-15 1 9-6 17-19 15z" fill={GR} /><Path d="M19 39h28l-4 20H23z" fill="#C8713F" /><Rect x="16" y="36" width="34" height="7" rx="3" fill="#A95A2D" /></G>],
  // 8: rocket
  ['#C2410C', '#FFEBDD', <G key="8"><Path d="M33 6c11 8 14 22 10 36H23C19 28 22 14 33 6z" fill="#fff" stroke={K} strokeWidth="3" /><Circle cx="33" cy="23" r="6" fill="#6DB7F2" stroke={K} strokeWidth="2.5" /><Path d="M23 32L12 46l11-2zM43 32l11 14-11-2z" fill={R} /><Path d="M26 44q7 22 14 0z" fill={Y} /><Circle cx="12" cy="16" r="2.5" fill={Y} /><Circle cx="55" cy="22" r="2" fill={P} /></G>],
  // 9: atom
  ['#6D28D9', '#EFE7FC', <G key="9">{[0, 60, 120].map((a) => <Ellipse key={a} cx="33" cy="33" rx="27" ry="10" fill="none" stroke={P} strokeWidth="2.5" transform={`rotate(${a} 33 33)`} />)}<Circle cx="33" cy="33" r="7" fill={R} /><Circle cx="60" cy="33" r="4" fill={Y} /><Circle cx="19" cy="10" r="4" fill={GR} /></G>],
  // 10: board exam trophy
  ['#A16207', '#FBF0D2', <G key="10"><Path d="M20 10h26v14a13 13 0 0 1-26 0z" fill={Y} /><Path d="M20 14h-9q0 14 12 15M46 14h9q0 14-12 15" stroke="#D99A00" strokeWidth="4" {...line} /><Path d="M33 37v12" stroke="#D99A00" strokeWidth="6" /><Rect x="19" y="49" width="28" height="10" rx="3" fill={K} /><Path d="M33 15l2.500 5 5.500 .800-4 4 1 5.500-5-2.600-5 2.600 1-5.500-4-4 5.500-.800z" fill="#fff" /></G>],
  // 11: microscope
  ['#9F1239', '#FBE3E8', <G key="11"><Path d="M29 8l12 7-11 20-12-7z" fill={K} /><Path d="M21 34l-3 6" stroke={K} strokeWidth="6" {...line} /><Path d="M37 22c14 6 15 25 1 33" stroke={R} strokeWidth="6" {...line} /><Path d="M11 46h24" stroke={K} strokeWidth="4" {...line} /><Rect x="10" y="54" width="46" height="7" rx="3" fill={K} /></G>],
  // 12: graduation cap and scroll
  ['#141418', '#ECECF0', <G key="12"><Path d="M17 29v13q16 12 32 0V29" fill="#3A3A44" /><Path d="M3 24L33 10l30 14-30 14z" fill={K} /><Path d="M55 28v17" stroke={Y} strokeWidth="3" {...line} /><Circle cx="55" cy="47" r="4" fill={Y} /><Rect x="13" y="51" width="34" height="10" rx="5" fill="#fff" stroke={K} strokeWidth="2.5" /><Rect x="26" y="51" width="7" height="10" fill={R} /></G>],
];

export default function GradeArt({ grade, size = 62 }) {
  return <Svg width={size} height={size} viewBox="0 0 66 66" aria-hidden>{GRADE_LOOK[grade - 1][2]}</Svg>;
}
