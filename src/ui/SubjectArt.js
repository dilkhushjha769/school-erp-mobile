// Illustrated subject objects with shading, drawn in code so they stay sharp at any size.
import { memo } from 'react';
import Svg, { Circle, Rect, Path, Ellipse, G, Text } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { SUBJECTS } from './theme';

const art = {
  // calculator
  math: (
    <G>
      <Rect x="12" y="5" width="40" height="55" rx="8" fill="#0B544E" />
      <Rect x="12" y="3" width="40" height="54" rx="8" fill="#178075" />
      <Rect x="17" y="9" width="30" height="13" rx="3" fill="#CFF5E3" />
      <Path d="M36 13v6M40 13h4l-3 6" stroke="#1C5B43" strokeWidth="2" fill="none" />
      {[0, 1, 2].map((r) => [0, 1, 2].map((c) => (
        <Rect key={`${r}${c}`} x={17 + c * 10.7} y={27 + r * 9} width="8.6" height="6.6" rx="2" fill={c === 2 ? '#FF8A5C' : '#fff'} />
      )))}
    </G>
  ),
  // flask with liquid and bubbles
  sci: (
    <G>
      <Ellipse cx="32" cy="58" rx="21" ry="3" fill="#000" opacity="0.1" />
      <Path d="M26 6h12v17l15 27q4 8-5 8H16q-9 0-5-8l15-27z" fill="#E6F6FB" stroke="#7BA9BC" strokeWidth="2" />
      <Path d="M19.5 36h25L53 50q4 8-5 8H16q-9 0-5-8z" fill="#22B57F" />
      <Path d="M19.5 36q6 4 12.5 0t12.5 0" fill="none" stroke="#8CE3BF" strokeWidth="2" />
      <Circle cx="27" cy="47" r="3" fill="#B7F0D6" /><Circle cx="37" cy="51" r="2" fill="#B7F0D6" /><Circle cx="34" cy="29" r="2" fill="#22B57F" />
      <Rect x="23" y="3" width="18" height="5" rx="2" fill="#7BA9BC" />
    </G>
  ),
  // stacked books
  eng: (
    <G>
      <Ellipse cx="32" cy="57" rx="25" ry="3" fill="#000" opacity="0.1" />
      <Rect x="9" y="42" width="47" height="13" rx="3" fill="#2F6FD0" /><Rect x="14" y="45" width="42" height="7" fill="#FFF3EC" />
      <Rect x="7" y="29" width="45" height="13" rx="3" fill="#C23A78" /><Rect x="7" y="32" width="39" height="7" fill="#FFF3EC" />
      <Rect x="13" y="15" width="42" height="14" rx="3" fill="#F2764E" /><Rect x="18" y="18" width="37" height="8" fill="#FFF3EC" />
      <Path d="M44 15v17l4-4 4 4V15z" fill="#D63F35" />
    </G>
  ),
  // desk globe
  sst: (
    <G>
      <Ellipse cx="32" cy="59" rx="17" ry="3" fill="#8A5A20" />
      <Path d="M32 50v8" stroke="#8A5A20" strokeWidth="5" />
      <Path d="M49 8a24 24 0 0 1-32 35" fill="none" stroke="#B86E00" strokeWidth="4" strokeLinecap="round" />
      <Circle cx="30" cy="26" r="20" fill="#3C9BE0" />
      <Path d="M18 16q8-9 17-6 2 6-5 8t-3 8q-8 3-10-2zM34 29q9-4 13 2-3 11-10 13-6-6-3-15z" fill="#57B65A" />
      <Ellipse cx="22" cy="17" rx="6" ry="4" fill="#fff" opacity="0.35" />
    </G>
  ),
  // monitor with code
  comp: (
    <G>
      <Ellipse cx="32" cy="58" rx="18" ry="3" fill="#000" opacity="0.12" />
      <Path d="M26 44h12l3 12H23z" fill="#9AA7B8" />
      <Rect x="5" y="8" width="54" height="39" rx="5" fill="#3A4357" />
      <Rect x="9" y="12" width="46" height="29" rx="2" fill="#0F2A3D" />
      <Path d="M20 20l-6 6 6 6M44 20l6 6-6 6" fill="none" stroke="#54D6F0" strokeWidth="3.5" strokeLinecap="round" />
      <Path d="M35 18l-6 17" stroke="#FF8A5C" strokeWidth="3.5" strokeLinecap="round" />
    </G>
  ),
  // open book with Gurmukhi letter
  pun: (
    <G>
      <Ellipse cx="32" cy="56" rx="27" ry="3" fill="#000" opacity="0.1" />
      <Path d="M3 17q16-7 29 2 13-9 29-2v35q-16-6-29 2-13-8-29-2z" fill="#7A45C4" />
      <Path d="M7 14q14-6 25 3v33q-11-7-25-3zM57 14q-14-6-25 3v33q11-7 25-3z" fill="#FFF3EC" />
      <Text x="19" y="37" fontSize="20" fontWeight="bold" textAnchor="middle" fill="#7A45C4">ੳ</Text>
      <Path d="M38 24q7-3 14-1M38 31q7-3 14-1M38 38q7-3 14-1" stroke="#C9B3E8" strokeWidth="2.5" fill="none" />
    </G>
  ),
};

function SubjectArt({ subject, size = 36 }) {
  if (!art[subject]) return <Ionicons name={SUBJECTS[subject].icon} size={size * 0.65} color={SUBJECTS[subject].color} />;
  return <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>{art[subject]}</Svg>;
}

// Many shapes per drawing: redraw only if the subject or size changes.
export default memo(SubjectArt);
