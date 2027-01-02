// Colourful icons for the office, drawn in the same style as the student home.
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

const person = (x, y, r, body) => <G><Path d={`M${x - r * 1.7} ${y + r * 3}a${r * 1.7} ${r * 2.1} 0 0 1 ${r * 3.4} 0z`} fill={body} /><Circle cx={x} cy={y} r={r} fill="#F2C29B" /></G>;

const art = {
  school: <G><Rect x="10" y="30" width="44" height="26" rx="4" fill="#E9ECFC" /><Path d="M6 32L32 10l26 22z" fill="#D63F35" /><Rect x="26" y="40" width="12" height="16" rx="5" fill="#3546D0" /><Rect x="15" y="38" width="7" height="8" rx="2" fill="#7C8AF0" /><Rect x="42" y="38" width="7" height="8" rx="2" fill="#7C8AF0" /></G>,
  import: <G><Rect x="14" y="6" width="36" height="34" rx="7" fill="#E9ECFC" /><Path d="M21 16h22M21 25h15" stroke="#7C8AF0" strokeWidth="4" strokeLinecap="round" /><Path d="M8 34h14l5 8h10l5-8h14v16a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="#13875F" /></G>,
  students: <G><Path d="M12 56a20 22 0 0 1 40 0z" fill="#3546D0" /><Circle cx="32" cy="29" r="11" fill="#F2C29B" /><Path d="M8 17l24-10 24 10-24 10z" fill="#151D45" /><Path d="M52 19v13" stroke="#FFC629" strokeWidth="3" strokeLinecap="round" /><Circle cx="52" cy="34" r="3.500" fill="#FFC629" /></G>,
  teachers: <G><Rect x="6" y="8" width="44" height="32" rx="7" fill="#13875F" /><Path d="M14 19h18M14 28h11" stroke="#fff" strokeWidth="4" strokeLinecap="round" />{person(45, 34, 8, '#7A45C4')}</G>,
  classes: <G><Rect x="8" y="8" width="22" height="22" rx="7" fill="#3546D0" /><Rect x="34" y="8" width="22" height="22" rx="7" fill="#FFC629" /><Rect x="8" y="34" width="22" height="22" rx="7" fill="#13875F" /><Rect x="34" y="34" width="22" height="22" rx="7" fill="#C23A78" /></G>,
  finance: <G><Rect x="7" y="18" width="50" height="38" rx="10" fill="#13875F" /><Path d="M14 18l28-9a5 5 0 0 1 6 5v4z" fill="#6FD3A8" /><Rect x="36" y="29" width="21" height="16" rx="6" fill="#DFF4EC" /><Circle cx="45" cy="37" r="4" fill="#FFC629" /></G>,
  cameras: <G><Path d="M8 20l38-9 6 22-38 9z" fill="#3546D0" /><Circle cx="43" cy="24" r="7" fill="#fff" /><Circle cx="43" cy="24" r="3.500" fill="#151D45" /><Path d="M22 40v10h-10M12 42v16" stroke="#151D45" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" /><Circle cx="19" cy="25" r="3" fill="#D63F35" /></G>,
  bus: <G><Rect x="6" y="14" width="52" height="34" rx="10" fill="#FFC629" /><Rect x="12" y="21" width="11" height="11" rx="3" fill="#fff" /><Rect x="27" y="21" width="11" height="11" rx="3" fill="#fff" /><Rect x="42" y="21" width="10" height="20" rx="3" fill="#E9ECFC" /><Circle cx="19" cy="49" r="7" fill="#151D45" /><Circle cx="45" cy="49" r="7" fill="#151D45" /></G>,
  complaints: <G><Path d="M8 10h38a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8H28L14 55V44h-6z" fill="#D63F35" /><Path d="M31 18v11" stroke="#fff" strokeWidth="6" strokeLinecap="round" /><Circle cx="31" cy="37" r="3.500" fill="#fff" /></G>,
  notify: <G><Path d="M10 24v14h11l25 14V10L21 24z" fill="#C23A78" /><Rect x="17" y="38" width="9" height="18" rx="4" fill="#151D45" /><Path d="M52 22q7 9 0 18" stroke="#FFC629" strokeWidth="5" fill="none" strokeLinecap="round" /></G>,
  leaves: <G><Path d="M8 32q24-34 48 0z" fill="#0E7C99" /><Path d="M32 17v34q0 7-8 5" stroke="#151D45" strokeWidth="4" fill="none" strokeLinecap="round" /></G>,
  inventory: <G><Path d="M32 7l23 11-23 11L9 18z" fill="#B99CE8" /><Path d="M9 18l23 11v28L9 46z" fill="#7A45C4" /><Path d="M55 18L32 29v28l23-11z" fill="#9567D6" /></G>,
  library: <G><Rect x="9" y="12" width="13" height="44" rx="4" fill="#3546D0" /><Rect x="24" y="18" width="13" height="38" rx="4" fill="#13875F" /><Path d="M40 16l11-3 10 40-11 3z" fill="#FFC629" /><Path d="M13 22h5M28 27h5" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></G>,
  cover: <G>{person(20, 22, 9, '#C23A78')}{person(45, 32, 9, '#13875F')}<Path d="M34 12q16-4 19 10M53 22l-7-3M53 22l3-7" stroke="#3546D0" strokeWidth="4" fill="none" strokeLinecap="round" /></G>,
  exams: <G><Rect x="12" y="7" width="40" height="50" rx="8" fill="#3546D0" /><Rect x="19" y="18" width="11" height="9" rx="3" fill="#FFC629" /><Rect x="34" y="18" width="11" height="9" rx="3" fill="#fff" /><Rect x="19" y="32" width="11" height="9" rx="3" fill="#fff" /><Rect x="34" y="32" width="11" height="9" rx="3" fill="#FFC629" /><Path d="M21 49h22" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></G>,
  calendar: <G><Rect x="9" y="13" width="46" height="43" rx="9" fill="#FFF0D6" /><Path d="M9 27v-5a9 9 0 0 1 9-9h28a9 9 0 0 1 9 9v5z" fill="#B86E00" /><Circle cx="23" cy="38" r="4" fill="#B86E00" /><Circle cx="39" cy="38" r="4" fill="#D63F35" /><Circle cx="23" cy="48" r="4" fill="#B86E00" /></G>,
};

export default function AdminIcon({ name, size = 44 }) {
  return <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>{art[name]}</Svg>;
}
