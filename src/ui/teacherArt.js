// Illustrations for the teacher home, drawn in code.
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useReduceMotion } from './motion';
import { C } from './theme';

const native = Platform.OS !== 'web';

// Drifts gently up and down. Still when the phone asks for less motion.
export function Float({ ms = 1600, by = 6, children }) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return v.setValue(0);
    const to = (toValue) => Animated.timing(v, { toValue, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: native });
    const loop = Animated.loop(Animated.sequence([to(1), to(0)]));
    loop.start();
    return () => loop.stop();
  }, [v, ms, reduce]);
  return <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -by] }) }] }}>{children}</Animated.View>;
}

// A board and books for a class; a cup when the day is over.
export function Board({ done, width = 110 }) {
  return (
    <View aria-hidden style={{ width, height: width * 0.82 }}>
      <Float>
        <Svg width={width} height={width * 0.82} viewBox="0 0 110 90">
          {done ? (
            <G>
              <Path d="M42 12q-8 8 0 16M58 8q-8 9 0 19" stroke="#C5CAE8" strokeWidth="4" fill="none" strokeLinecap="round" />
              <Path d="M24 36h52v22a20 20 0 0 1-20 20H44a20 20 0 0 1-20-20z" fill={C.bus} />
              <Path d="M76 44h6a10 10 0 0 1 0 20h-8" stroke={C.bus} strokeWidth="6" fill="none" />
              <Rect x="16" y="80" width="68" height="6" rx="3" fill="#7C8AF0" />
            </G>
          ) : (
            <G>
              <Rect x="8" y="8" width="94" height="58" rx="9" fill="#2F7D68" />
              <Path d="M20 24h34M20 36h22" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
              <Circle cx="80" cy="36" r="13" fill="none" stroke={C.bus} strokeWidth="4" />
              <Rect x="22" y="72" width="46" height="8" rx="3" fill="#7C8AF0" />
              <Rect x="28" y="81" width="46" height="8" rx="3" fill="#C23A78" />
              <Circle cx="90" cy="76" r="11" fill="#D63F35" />
              <Path d="M90 66q0-7 7-8" stroke="#6FD3A8" strokeWidth="3" fill="none" strokeLinecap="round" />
            </G>
          )}
        </Svg>
      </Float>
    </View>
  );
}

// Thin line icons on a 24 x 24 grid, all one weight and one colour.
const lines = {
  attendance: 'M9 4.5H7A2 2 0 0 0 5 6.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6.5a2 2 0 0 0-2-2h-2M10 3h4a1 1 0 0 1 1 1v1.5a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8.8 13.8l2.2 2.2 4.4-4.6',
  homework: 'M5 18.5v-13A2.5 2.5 0 0 1 7.500 3H19v13H7.500a2.500 2.500 0 0 0 0 5H19v-5M9 7.500h6M9 11h4',
  grade: 'M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8.6 14l-1.4 7 4.8-2.6 4.8 2.6-1.4-7M9.6 9l1.7 1.7 3.1-3.2',
  leave: 'M7 5h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 10h16M8.5 3v4M15.5 3v4M9.5 15.5h5',
  announce: 'M4 10v4a1.5 1.5 0 0 0 1.5 1.5H8l9 4.5V4L8 8.500H5.500A1.5 1.5 0 0 0 4 10zM8 15.5l1.5 5h2.5l-1.3-3.8M20 9.5a4 4 0 0 1 0 5',
  students: 'M9 4.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM2.500 20c0-3.6 2.9-5.800 6.500-5.800s6.500 2.200 6.500 5.800M16 4.800a3.500 3.500 0 0 1 0 6.400M17.500 14.500c2.500.600 4 2.600 4 5.500',
  calendar: 'M7 5h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM4 10h16M8.500 3v4M15.500 3v4M8 14h.01M12 14h.01M16 14h.01M8 17.500h.01M12 17.500h.01',
  salary: 'M6 6h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h10v2M21 11h-4.500a2 2 0 0 0 0 4H21',
};
export const Picture = ({ name, size = 30, color = C.ink }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <Path d={lines[name]} stroke={color} strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
