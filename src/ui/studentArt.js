// Colourful icons for the student home, drawn in code.
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

const art = {
  attendance: <G><Rect x="10" y="12" width="44" height="44" rx="10" fill="#DFF4EC" /><Path d="M20 34l8 8 17-18" stroke="#13875F" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>,
  homework: <G><Rect x="14" y="8" width="36" height="48" rx="8" fill="#E9ECFC" /><Path d="M22 22h20M22 32h20M22 42h12" stroke="#3546D0" strokeWidth="4" strokeLinecap="round" /><Circle cx="48" cy="48" r="11" fill="#FFC629" /><Path d="M48 43v10M43 48h10" stroke="#151D45" strokeWidth="3" strokeLinecap="round" /></G>,
  grade: <G><Circle cx="32" cy="27" r="20" fill="#FFC629" /><Path d="M22 42l-5 17 15-7 15 7-5-17z" fill="#D63F35" /><Path d="M32 15l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#fff" /></G>,
  leave: <G><Path d="M8 34q24-36 48 0z" fill="#C23A78" /><Path d="M32 18v34q0 7-8 5" stroke="#151D45" strokeWidth="4" fill="none" strokeLinecap="round" /></G>,
  calendar: <G><Rect x="9" y="13" width="46" height="43" rx="9" fill="#FFF0D6" /><Path d="M9 25v-3a9 9 0 0 1 9-9h28a9 9 0 0 1 9 9v3z" fill="#B86E00" /><Circle cx="23" cy="37" r="4" fill="#B86E00" /><Circle cx="39" cy="37" r="4" fill="#D63F35" /><Circle cx="23" cy="48" r="4" fill="#B86E00" /></G>,
  fees: <G><Rect x="8" y="20" width="48" height="34" rx="9" fill="#13875F" /><Circle cx="32" cy="22" r="14" fill="#FFC629" /><Path d="M26 16h12M26 21h12M28 16c9 0 9 11 0 11l8 8" stroke="#151D45" strokeWidth="3" fill="none" strokeLinecap="round" /><Rect x="8" y="34" width="48" height="20" rx="9" fill="#1AA579" /></G>,
  documents: <G><Path d="M8 18a6 6 0 0 1 6-6h12l6 7h18a6 6 0 0 1 6 6v23a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z" fill="#FFC629" /><Rect x="18" y="24" width="28" height="22" rx="4" fill="#fff" /><Path d="M24 31h16M24 38h10" stroke="#3546D0" strokeWidth="3" strokeLinecap="round" /></G>,
  library: <G><Rect x="9" y="12" width="13" height="44" rx="4" fill="#3546D0" /><Rect x="24" y="18" width="13" height="38" rx="4" fill="#13875F" /><Path d="M40 16l11-3 10 40-11 3z" fill="#FFC629" /><Path d="M13 22h5M28 27h5" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></G>,
  help: <G><Path d="M10 12h44v32H30L18 54V44h-8z" fill="#3546D0" /><Path d="M25 23q1-7 8-7t7 6c0 5-7 5-7 10" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" /><Circle cx="33" cy="38" r="3" fill="#FFC629" /></G>,
};
export default function StudentIcon({ name, size = 52 }) {
  return <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>{art[name]}</Svg>;
}
