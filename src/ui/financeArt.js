// Finance illustrations and charts, drawn in code.
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, Pressable, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { T } from './kit';
import { useGrow, useReduceMotion } from './motion';
import { C } from './theme';

const native = Platform.OS !== 'web';

// Goes back and forth between 0 and 1. Stays still when the phone asks for less motion.
function useFloat(ms) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return v.setValue(0);
    const step = (toValue) => Animated.timing(v, { toValue, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: native });
    const loop = Animated.loop(Animated.sequence([step(1), step(0)]));
    loop.start();
    return () => loop.stop();
  }, [v, ms, reduce]);
  return v;
}

const Coin = ({ size }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx="12" cy="12" r="11" fill={C.bus} />
    <Circle cx="12" cy="12" r="7.5" fill="none" stroke="#E0A800" strokeWidth="1.5" />
    <Path d="M9 8h6M9 11h6M10 8c4 0 4 6 0 6l4 3.5" stroke={C.ink} strokeWidth="1.6" fill="none" strokeLinecap="round" />
  </Svg>
);

// A wallet with coins floating out of it.
export function Wallet({ width = 120 }) {
  const a = useFloat(1500);
  const b = useFloat(1900);
  const height = width * 0.82;
  const coin = (value, left, top, size) => (
    <Animated.View style={{ position: 'absolute', left: width * left, top: height * top,
      transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.1] }) }] }}>
      <Coin size={width * size} />
    </Animated.View>
  );
  return (
    <View style={{ width, height }} aria-hidden>
      {coin(a, 0.18, 0.12, 0.3)}
      {coin(b, 0.55, 0.1, 0.22)}
      <Svg width={width} height={height} viewBox="0 0 100 82">
        <Rect x="10" y="34" width="80" height="46" rx="11" fill="#5FB3A8" />
        <Rect x="10" y="42" width="80" height="38" rx="11" fill="#1C8C82" />
        <Rect x="62" y="51" width="32" height="20" rx="8" fill="#fff" />
        <Circle cx="72" cy="61" r="4" fill={C.bus} />
      </Svg>
    </View>
  );
}

// Shown when a list is empty: everything is settled.
export function AllClear({ text }) {
  const v = useFloat(1600);
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, gap: 10 }}>
      <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }] }}>
        <Svg width={120} height={96} viewBox="0 0 120 96" aria-hidden>
          <Circle cx="60" cy="48" r="42" fill="#DFF4EC" />
          <Path d="M42 49l12 12 25-27" stroke={C.good} strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx="14" cy="24" r="5" fill={C.bus} />
          <Circle cx="108" cy="66" r="6" fill={C.primary} />
          <Circle cx="102" cy="18" r="3" fill="#C23A78" />
        </Svg>
      </Animated.View>
      <T s={14} c={C.mute}>{text}</T>
    </View>
  );
}

export const rupees = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const short = (n) => {
  const a = Math.abs(n);
  const [v, unit] = a >= 1e7 ? [n / 1e7, 'Cr'] : a >= 1e5 ? [n / 1e5, 'L'] : a >= 1e3 ? [n / 1e3, 'K'] : [n, ''];
  return `₹${Number(v.toFixed(1))}${unit}`;
};

export function Amount({ value, format = rupees, ...p }) {
  const v = useGrow(value);
  return <T {...p}>{format(v)}</T>;
}

// Money in and out for six months. Tap a month to read it.
export function Bars({ data, value, onChange, label }) {
  const grow = useGrow(1, 700);
  const top = Math.max(1, ...data.flatMap((d) => [d.in, d.out]));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 130 }}>
      {data.map((d) => (
        <Pressable key={d.month} accessibilityRole="button" accessibilityLabel={`${label(d.month)}, in ${rupees(d.in)}, out ${rupees(d.out)}`}
          accessibilityState={{ selected: d.month === value }} onPress={() => onChange(d.month)}
          style={{ flex: 1, alignItems: 'center', gap: 6, opacity: d.month === value ? 1 : 0.45 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 104 }}>
            {[[d.in, C.primary], [d.out, C.bus]].map(([n, color]) => (
              <View key={color} style={{ width: 11, borderRadius: 5, backgroundColor: color, height: Math.max(n ? 6 : 2, (n / top) * 104 * grow) }} />
            ))}
          </View>
          <T s={11} w="m" c={C.mute}>{label(d.month)}</T>
        </Pressable>
      ))}
    </View>
  );
}

// Where the money went. `parts` is [{ value, color }].
export function Donut({ parts, size = 168, children }) {
  const grow = useGrow(1, 800);
  const total = parts.reduce((a, p) => a + p.value, 0);
  const r = 40;
  const round = 2 * Math.PI * r;
  let at = 0;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <G rotation={-90} origin="50, 50">
          <Circle cx="50" cy="50" r={r} stroke={C.line} strokeWidth="12" fill="none" />
          {total > 0 && parts.filter((p) => p.value > 0).map((p) => {
            const length = (p.value / total) * round;
            const start = at;
            at += length;
            return <Circle key={p.color + start} cx="50" cy="50" r={r} stroke={p.color} strokeWidth="12" fill="none"
              strokeDasharray={`${Math.max(0, length - 1) * grow} ${round}`} strokeDashoffset={-start * grow} />;
          })}
        </G>
      </Svg>
      {children}
    </View>
  );
}
