// Moving illustrations for the inventory: a live classroom, spinning fans and empty states.
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { T } from './kit';
import { C } from './theme';
import { useGrow, useReduceMotion } from './motion';
import { Float } from './teacherArt';

const native = Platform.OS !== 'web';

// Turns for ever. Still when the phone asks for less motion.
function Spin({ ms = 1400, size, children }) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [v, ms, reduce]);
  return <Animated.View style={{ width: size, height: size, transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>{children}</Animated.View>;
}

const Fan = ({ size }) => (
  <Spin size={size}>
    <Svg width={size} height={size} viewBox="-20 -20 40 40">
      {[0, 120, 240].map((a) => <Ellipse key={a} cx="0" cy="-10" rx="5" ry="10" fill="#8FD3E6" transform={`rotate(${a})`} />)}
      <Circle r="4" fill="#fff" />
    </Svg>
  </Spin>
);

// A classroom with a turning fan, a board, a bench and a water cooler.
export function Classroom() {
  return (
    <View aria-hidden style={{ width: 150, height: 112 }}>
      <Svg width={150} height={112} viewBox="0 0 150 112">
        <Path d="M75 0v12" stroke="#5FB3A8" strokeWidth="3" />
        <Rect x="14" y="36" width="78" height="42" rx="7" fill="#2F7D68" />
        <Path d="M24 50h36M24 61h22" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        <Rect x="20" y="88" width="66" height="7" rx="3" fill={C.bus} />
        <Path d="M27 95v14M79 95v14" stroke={C.bus} strokeWidth="4" strokeLinecap="round" />
        <Rect x="111" y="66" width="28" height="42" rx="6" fill="#E0F2EE" />
        <Path d="M115 66l3-24h14l3 24z" fill="#6DB7F2" />
        <Rect x="119" y="78" width="12" height="7" rx="2" fill="#0F766E" />
        <Path d="M6 109h138" stroke="#2A4A45" strokeWidth="3" strokeLinecap="round" />
      </Svg>
      <View style={{ position: 'absolute', left: 55, top: -4 }}><Fan size={40} /></View>
    </View>
  );
}

// A number that counts up.
export function Count({ value, ...p }) {
  return <T {...p}>{Math.round(useGrow(value))}</T>;
}

// Shown when a list has nothing in it.
export function Clear({ text, done }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 20, gap: 8 }}>
      <Float>
        <Svg width={120} height={100} viewBox="0 0 120 100" aria-hidden>
          <Circle cx="60" cy="50" r="42" fill={done ? '#DFF4EC' : C.soft} />
          <G>
            <Rect x="38" y="24" width="44" height="56" rx="8" fill="#fff" />
            <Rect x="49" y="19" width="22" height="10" rx="4" fill={C.primary} />
            {done
              ? <Path d="M48 52l8 8 16-17" stroke={C.good} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              : <Path d="M48 45h24M48 56h24M48 67h14" stroke={C.line} strokeWidth="5" strokeLinecap="round" />}
          </G>
          <Circle cx="100" cy="24" r="5" fill={C.bus} />
          <Circle cx="18" cy="68" r="4" fill="#C23A78" />
        </Svg>
      </Float>
      <T w="m" c={C.mute}>{text}</T>
    </View>
  );
}
