import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { C } from './theme';
import { useGrow } from './motion';

export default function Ring({ value, size = 120, width = 12, color = C.primary, track = C.line, label, children }) {
  const r = (size - width) / 2;
  const len = 2 * Math.PI * r;
  const target = Math.min(1, Math.max(0, value));
  const v = Math.max(0, useGrow(target));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label ?? `${Math.round(target * 100)} percent`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={width} fill="none" />
        {v > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={width} fill="none" strokeLinecap="round" strokeDasharray={`${len} ${len}`} strokeDashoffset={len * (1 - v)} />}
      </Svg>
      {children}
    </View>
  );
}
