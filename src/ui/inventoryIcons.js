// Two-tone item icons drawn for the inventory: a soft filled shape under a clean line.
import Svg, { Path } from 'react-native-svg';
import { C } from './theme';

// [soft fill, line, colour] on a 24 x 24 grid. Keys are the `icon` values saved with each item.
const art = {
  'reorder-two': ['M3 10h18v3H3z', 'M3 10h18v3H3z M5 13v6 M19 13v6 M5 10V6 M19 10V6 M5 6h14', '#B86E00'],
  aperture: ['M12 10C10 6 11 3 14 3s3 4 0 7z M14 13c4 0 6 2 5 4.5s-5 1-6-2.5z M10 13c-2 3.500-5 5-6.500 2.500s2-5 6.500-4.500z', 'M12 10C10 6 11 3 14 3s3 4 0 7z M14 13c4 0 6 2 5 4.5s-5 1-6-2.5z M10 13c-2 3.500-5 5-6.500 2.500s2-5 6.500-4.500z M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', '#0E7C99'],
  bulb: ['M5 7h14a2 2 0 0 1 0 4H5a2 2 0 0 1 0-4z', 'M5 7h14a2 2 0 0 1 0 4H5a2 2 0 0 1 0-4z M7 14l-1 3 M12 14v4 M17 14l1 3', '#D08700'],
  easel: ['M3 4h18v12H3z', 'M3 4h18v12H3z M7 8h7 M7 11h4 M8 16l-2 4 M16 16l2 4', '#13875F'],
  'tablet-landscape': ['M2 8h20v3H2z', 'M2 8h20v3H2z M4 11v8 M20 11v8 M13 11v5h7', '#7A45C4'],
  person: ['M7 12h10v3H7z M7 3h10v6H7z', 'M7 3h10v6H7z M8 9v3 M16 9v3 M6 12h12v3H6z M7 15v6 M17 15v6', '#C23A78'],
  desktop: ['M3 4h18v12H3z', 'M4 4h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M9 20h6 M12 16v4', '#3546D0'],
  videocam: ['M3 8h18v9H3z', 'M4 8h16a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z M15.500 15a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z M6 11h3 M6 17v2 M18 17v2', '#5B4BD6'],
  water: ['M6 11h12v10H6z', 'M8 3h8l-1 8H9z M6 11h12v10H6z M10 14h4 M12 16.500v.500', '#1479C9'],
  camera: ['M4 5l15 4-2 6-15-4z', 'M4 5l15 4-2 6-15-4z M18 11l3 1-1 3-3-1 M7 12.500V18H3 M3 15v6', '#475079'],
  trash: ['M6 7h12l-1 14H7z', 'M6 7h12l-1 14H7z M4 7h16 M9 7V4h6v3 M10 11v6 M14 11v6', '#5F6B7A'],
  flame: ['M8 9h8v12H8z', 'M10 9h4a2 2 0 0 1 2 2v10H8V11a2 2 0 0 1 2-2z M12 9V5 M9 5h6 M9 5L5 9 M8 14h8', '#D63F35'],
  cube: ['M12 3l8 4.500-8 4.500-8-4.500z', 'M12 3l8 4.500v9L12 21l-8-4.500v-9z M4 7.500l8 4.500 8-4.500 M12 12v9', '#3546D0'],
};

export const itemColor = (icon) => (art[icon] ?? art.cube)[2];

export default function ItemIcon({ name, size = 44, plain }) {
  const [soft, line, color] = art[name] ?? art.cube;
  const svg = (
    <Svg width={plain ? size : size * 0.62} height={plain ? size : size * 0.62} viewBox="0 0 24 24" aria-hidden>
      <Path d={soft} fill={color} opacity={0.22} />
      <Path d={line} fill="none" stroke={color || C.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
  if (plain) return svg;
  return (
    <Svg width={size} height={size} viewBox="0 0 44 44" aria-hidden>
      <Path d="M14 0h16c10 0 14 4 14 14v16c0 10-4 14-14 14H14C4 44 0 40 0 30V14C0 4 4 0 14 0z" fill={color} opacity={0.11} />
      <Svg x={9} y={9} width={26} height={26} viewBox="0 0 24 24">
        <Path d={soft} fill={color} opacity={0.22} />
        <Path d={line} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Svg>
  );
}
