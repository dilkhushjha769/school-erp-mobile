// The moving school scene on the sign-in screen, drawn in code.
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useReduceMotion } from './motion';
import { Float } from './teacherArt';
import { C } from './theme';

const native = Platform.OS !== 'web';

// A value that runs 0 to 1 again and again. It stays at `rest` when the phone asks for less motion.
function useLoop(ms, rest = 0.5) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(rest));
  useEffect(() => {
    if (reduce) return v.setValue(rest);
    v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [v, ms, rest, reduce]);
  return v;
}

// Moves its child from one side of the scene to the other.
function Cross({ ms, rest, width, size, style, children }) {
  const v = useLoop(ms, rest);
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, width: size }, style, { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-size, width] }) }] }]}>
      {children}
    </Animated.View>
  );
}

const Cloud = ({ size, color }) => (
  <Svg width={size} height={size / 2} viewBox="0 0 80 40"><Path d="M16 36a14 14 0 0 1 2-28 20 20 0 0 1 36 2 13 13 0 0 1 10 26z" fill={color} /></Svg>
);

const Bus = () => (
  <Svg width={76} height={42} viewBox="0 0 76 42">
    <Rect x="2" y="4" width="70" height="28" rx="8" fill={C.bus} />
    {[10, 24, 38].map((x) => <Rect key={x} x={x} y="10" width="10" height="9" rx="2.500" fill="#151D45" />)}
    <Rect x="54" y="10" width="12" height="17" rx="2.500" fill="#fff" />
    <Circle cx="18" cy="33" r="7" fill="#0B1030" /><Circle cx="56" cy="33" r="7" fill="#0B1030" />
    <Circle cx="18" cy="33" r="2.500" fill="#C5CAE8" /><Circle cx="56" cy="33" r="2.500" fill="#C5CAE8" />
  </Svg>
);

export default function SchoolScene({ width }) {
  return (
    <View aria-hidden style={{ width, height: 210, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: 34, top: 8 }}>
        <Float ms={2400}><Svg width={46} height={46}><Circle cx="23" cy="23" r="22" fill={C.bus} opacity="0.22" /><Circle cx="23" cy="23" r="13" fill={C.bus} /></Svg></Float>
      </View>
      <Cross ms={26000} rest={0.2} width={width} size={80} style={{ top: 22 }}><Cloud size={80} color="#343E73" /></Cross>
      <Cross ms={38000} rest={0.7} width={width} size={56} style={{ top: 66 }}><Cloud size={56} color="#2B356A" /></Cross>
      <View style={{ position: 'absolute', left: (width - 220) / 2, bottom: 24 }}>
        <Svg width={220} height={150} viewBox="0 0 220 150">
          <Circle cx="18" cy="112" r="17" fill="#2F7D68" /><Rect x="15" y="122" width="6" height="28" rx="3" fill="#8A6B4A" />
          <Circle cx="204" cy="118" r="14" fill="#1AA579" /><Rect x="201" y="126" width="6" height="24" rx="3" fill="#8A6B4A" />
          <Rect x="34" y="72" width="152" height="78" rx="6" fill="#E9ECFC" />
          <Path d="M70 62l40-30 40 30v88H70z" fill="#fff" />
          <Path d="M62 66l48-36 48 36" stroke="#D63F35" strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Circle cx="110" cy="66" r="11" fill="#3546D0" /><Path d="M110 60v6l5 3" stroke="#fff" strokeWidth="2.500" fill="none" strokeLinecap="round" />
          <Path d="M96 150v-30a14 14 0 0 1 28 0v30z" fill="#3546D0" />
          {[44, 156].map((x) => [86, 116].map((y) => <Rect key={`${x}${y}`} x={x} y={y} width="20" height="18" rx="4" fill={C.bus} />))}
          {[78, 130].map((x) => <Rect key={x} x={x} y="90" width="12" height="16" rx="3" fill="#7C8AF0" />)}
          <Path d="M110 30V4" stroke="#C5CAE8" strokeWidth="3" strokeLinecap="round" />
        </Svg>
        <View style={{ position: 'absolute', left: 111, top: 3 }}>
          <Float ms={700} by={2}><Svg width={26} height={18}><Path d="M0 1q7-3 13 1t12 0v13q-6 4-12 0t-13-1z" fill="#1AA579" /></Svg></Float>
        </View>
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 24, backgroundColor: '#2B356A' }} />
      <Cross ms={9000} rest={0.12} width={width} size={76} style={{ bottom: 4 }}><Bus /></Cross>
    </View>
  );
}
