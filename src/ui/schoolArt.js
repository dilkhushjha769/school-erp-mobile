// Drawings for the academic screens. They float gently and stay still when the phone asks for less motion.
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { Float } from './teacherArt';
import { C } from './theme';

const art = {
  // school building
  school: <G><Rect x="22" y="44" width="106" height="42" rx="4" fill="#fff" /><Path d="M50 44L75 18l25 26z" fill={C.bad} /><Rect x="58" y="44" width="34" height="42" fill="#ECECF0" /><Circle cx="75" cy="40" r="6" fill="#fff" stroke={C.ink} strokeWidth="2" /><Rect x="68" y="66" width="14" height="20" rx="6" fill={C.primary} />{[30, 44, 98, 112].map((x) => <Rect key={x} x={x} y="56" width="9" height="12" rx="2" fill="#8A8A96" />)}<Path d="M75 18V5h15l-4 4 4 4H75" fill={C.bus} /></G>,
  // stack of books and a pencil
  books: <G><Rect x="30" y="66" width="80" height="16" rx="4" fill={C.primary} /><Rect x="38" y="50" width="72" height="16" rx="4" fill={C.good} /><Rect x="34" y="34" width="66" height="16" rx="4" fill="#C23A78" /><Path d="M40 42h20M44 58h24M36 74h28" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><Path d="M116 80V30l7-12 7 12v50z" fill={C.bus} /><Path d="M116 30h14L123 18z" fill="#F2C29B" /></G>,
  // a sheet of rows flying into a box
  upload: <G><Rect x="45" y="8" width="60" height="58" rx="8" fill="#fff" /><Path d="M54 22h42M54 34h42M54 46h28" stroke="#C9C9D1" strokeWidth="5" strokeLinecap="round" /><Path d="M25 54h28l8 12h28l8-12h28v26a8 8 0 0 1-8 8H33a8 8 0 0 1-8-8z" fill={C.primary} /><Circle cx="108" cy="22" r="14" fill={C.good} /><Path d="M108 29V15m-6 6l6-6 6 6" stroke="#fff" strokeWidth="3.500" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>,
  // wall clock and calendar
  clock: <G><Rect x="22" y="20" width="70" height="62" rx="10" fill="#fff" /><Path d="M22 38v-8a10 10 0 0 1 10-10h50a10 10 0 0 1 10 10v8z" fill={C.primary} />{[0, 1].map((r) => [0, 1, 2].map((c) => <Rect key={`${r}${c}`} x={31 + c * 19} y={47 + r * 16} width="13" height="11" rx="3" fill={(r + c) % 2 ? C.bus : '#ECECF0'} />))}<Circle cx="104" cy="62" r="24" fill={C.ink} /><Circle cx="104" cy="62" r="18" fill="#fff" /><Path d="M104 50v12l9 6" stroke={C.ink} strokeWidth="4" fill="none" strokeLinecap="round" /></G>,
};

export default function SchoolArt({ name, width = 150 }) {
  return (
    <View aria-hidden style={{ alignItems: 'center' }}>
      <Float by={5}>
        <Svg width={width} height={width * 0.62} viewBox="0 0 150 93">
          <Circle cx="75" cy="48" r="44" fill={C.soft} />
          {art[name]}
        </Svg>
      </Float>
    </View>
  );
}
