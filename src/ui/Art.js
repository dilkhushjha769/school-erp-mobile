import Svg, { Circle, Rect, Path, G } from 'react-native-svg';
import { C } from './theme';

// Small flat illustrations drawn in code, so they stay sharp and need no image files.
const art = {
  docs: (
    <G>
      <Rect x="42" y="20" width="52" height="68" rx="8" fill="#C9C9D1" transform="rotate(-10 68 54)" />
      <Rect x="58" y="14" width="54" height="72" rx="8" fill="#fff" />
      <Path d="M68 32h34M68 44h34M68 56h20" stroke="#C9C9D1" strokeWidth="5" strokeLinecap="round" />
      <Circle cx="110" cy="72" r="18" fill={C.bus} />
      <Path d="M110 81V64M102 71l8-8 8 8" stroke={C.ink} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </G>
  ),
  leave: (
    <G>
      <Circle cx="112" cy="28" r="14" fill={C.bus} />
      <Path d="M10 88q40-22 80-6t60-6v24H10z" fill="#DFF4EC" />
      <Path d="M36 50q26-34 52 0z" fill={C.primary} />
      <Path d="M62 34v52" stroke={C.ink} strokeWidth="4" strokeLinecap="round" />
      <Rect x="88" y="66" width="30" height="22" rx="6" fill="#C23A78" />
      <Path d="M96 66v-5h14v5" stroke={C.ink} strokeWidth="3" fill="none" />
    </G>
  ),
  help: (
    <G>
      <Path d="M28 22h70a10 10 0 0 1 10 10v30a10 10 0 0 1-10 10H56L36 88V72h-8a10 10 0 0 1-10-10V32a10 10 0 0 1 10-10z" fill="#fff" />
      <Circle cx="44" cy="47" r="5" fill={C.primary} />
      <Circle cx="63" cy="47" r="5" fill={C.primary} />
      <Circle cx="82" cy="47" r="5" fill={C.primary} />
      <Circle cx="118" cy="66" r="20" fill={C.bus} />
      <Path d="M118 77s-11-6-11-13c0-7 8-8 11-3 3-5 11-4 11 3 0 7-11 13-11 13z" fill={C.bad} />
    </G>
  ),
  bell: (
    <G>
      <Circle cx="75" cy="52" r="42" fill={C.soft} />
      <Path d="M52 68c8-8 4-34 23-34s15 26 23 34z" fill={C.bus} />
      <Circle cx="75" cy="30" r="5" fill={C.ink} />
      <Path d="M67 74a8 8 0 0 0 16 0z" fill={C.ink} />
    </G>
  ),
};

export default function Art({ name, width = 130 }) {
  return <Svg width={width} height={width * (2 / 3)} viewBox="0 0 150 100" aria-hidden>{art[name]}</Svg>;
}
