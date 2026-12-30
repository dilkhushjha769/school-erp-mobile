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

const art = {
  attendance: <G><Rect x="10" y="12" width="44" height="44" rx="10" fill="#DFF4EC" /><Path d="M20 34l8 8 17-18" stroke="#13875F" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>,
  homework: <G><Rect x="14" y="8" width="36" height="48" rx="8" fill="#E9ECFC" /><Path d="M22 22h20M22 32h20M22 42h12" stroke="#3546D0" strokeWidth="4" strokeLinecap="round" /><Circle cx="48" cy="48" r="11" fill="#FFC629" /><Path d="M48 43v10M43 48h10" stroke="#151D45" strokeWidth="3" strokeLinecap="round" /></G>,
  grade: <G><Circle cx="32" cy="27" r="20" fill="#FFC629" /><Path d="M22 42l-5 17 15-7 15 7-5-17z" fill="#D63F35" /><Path d="M32 15l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#fff" /></G>,
  leave: <G><Path d="M8 34q24-36 48 0z" fill="#C23A78" /><Path d="M32 18v34q0 7-8 5" stroke="#151D45" strokeWidth="4" fill="none" strokeLinecap="round" /></G>,
  announce: <G><Path d="M10 26h10l24-14v40L20 38H10z" fill="#3546D0" /><Path d="M18 40l4 16h9l-4-15z" fill="#151D45" /><Path d="M50 24q7 8 0 16" stroke="#FFC629" strokeWidth="5" fill="none" strokeLinecap="round" /></G>,
  students: <G><Circle cx="24" cy="24" r="11" fill="#F2C8A0" /><Path d="M6 54c2-24 34-24 36 0z" fill="#3546D0" /><Circle cx="44" cy="28" r="9" fill="#D9A273" /><Path d="M32 55c1-20 27-20 28 0z" fill="#13875F" /></G>,
  calendar: <G><Rect x="9" y="13" width="46" height="43" rx="9" fill="#FFF0D6" /><Path d="M9 25v-3a9 9 0 0 1 9-9h28a9 9 0 0 1 9 9v3z" fill="#B86E00" /><Circle cx="23" cy="37" r="4" fill="#B86E00" /><Circle cx="39" cy="37" r="4" fill="#D63F35" /><Circle cx="23" cy="48" r="4" fill="#B86E00" /></G>,
  salary: <G><Rect x="8" y="18" width="48" height="36" rx="9" fill="#7A45C4" /><Rect x="36" y="29" width="22" height="14" rx="6" fill="#fff" /><Circle cx="43" cy="36" r="3" fill="#FFC629" /><Circle cx="24" cy="15" r="9" fill="#FFC629" /></G>,
};
export const Picture = ({ name, size = 44 }) => <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>{art[name]}</Svg>;
