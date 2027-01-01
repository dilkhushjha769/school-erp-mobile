// Moving illustrations for the office, drawn in code. All stay still when the phone asks for less motion.
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { Float } from './teacherArt';
import { useGrow, useReduceMotion } from './motion';
import { T } from './kit';
import { C } from './theme';

const native = Platform.OS !== 'web';

// Goes from 0 to 1 again and again.
function useLoop(ms) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return v.setValue(0.5);
    v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [v, ms, reduce]);
  return v;
}

const Bus = ({ width = 54 }) => (
  <Svg width={width} height={width * 0.6} viewBox="0 0 60 36">
    <Rect x="2" y="3" width="56" height="25" rx="7" fill={C.bus} />
    {[8, 20, 32].map((x) => <Rect key={x} x={x} y="8" width="9" height="9" rx="2" fill="#fff" />)}
    <Rect x="45" y="8" width="8" height="14" rx="2" fill="#fff" />
    <Circle cx="15" cy="29" r="5" fill={C.ink} />
    <Circle cx="46" cy="29" r="5" fill={C.ink} />
  </Svg>
);

const Cloud = ({ width }) => (
  <Svg width={width} height={width * 0.5} viewBox="0 0 40 20">
    <Path d="M8 18a7 7 0 0 1 1-14 10 10 0 0 1 19-1 8 8 0 0 1 4 15z" fill="#fff" opacity="0.18" />
  </Svg>
);

// The school with a bus going past.
export function Campus({ width }) {
  const drive = useLoop(7000);
  const drift = useLoop(16000);
  const h = 120;
  return (
    <View aria-hidden style={{ width, height: h, overflow: 'hidden' }}>
      <Animated.View style={{ position: 'absolute', top: 8, transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-60, width] }) }] }}>
        <Cloud width={52} />
      </Animated.View>
      <View style={{ position: 'absolute', right: 20, top: 8 }}><Float><Svg width={28} height={28}><Circle cx="14" cy="14" r="11" fill={C.bus} /></Svg></Float></View>
      <View style={{ position: 'absolute', bottom: 18, left: width / 2 - 85 }}>
        <Svg width={170} height={92} viewBox="0 0 170 92">
          <Rect x="14" y="40" width="142" height="52" rx="4" fill="#E9ECFC" />
          <Path d="M52 38L85 14l33 24z" fill="#D63F35" />
          <Rect x="58" y="38" width="54" height="54" fill="#fff" />
          <Circle cx="85" cy="50" r="7" fill="none" stroke={C.ink} strokeWidth="2.5" />
          <Rect x="76" y="68" width="18" height="24" rx="8" fill={C.primary} />
          {[24, 40, 122, 138].map((x) => <G key={x}><Rect x={x} y="50" width="9" height="11" rx="2" fill="#7C8AF0" /><Rect x={x} y="70" width="9" height="11" rx="2" fill="#7C8AF0" /></G>)}
          <Path d="M85 14V2h14l-4 4 4 4H85" fill={C.bus} stroke={C.bus} strokeWidth="1.5" />
        </Svg>
      </View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 18, backgroundColor: '#2B356A' }} />
      <Animated.View style={{ position: 'absolute', bottom: 4, transform: [{ translateX: drive.interpolate({ inputRange: [0, 1], outputRange: [-60, width] }) }] }}>
        <Bus />
      </Animated.View>
    </View>
  );
}

// A letter floating up, for "login sent" and "new password".
export function Envelope({ width = 140, lock }) {
  return (
    <View aria-hidden>
      <Float by={8}>
        <Svg width={width} height={width * 0.75} viewBox="0 0 120 90">
          <Rect x="14" y="20" width="92" height="62" rx="10" fill={C.primary} />
          <Rect x="28" y="6" width="64" height="50" rx="6" fill="#fff" stroke={C.line} strokeWidth="2" />
          <Path d="M40 20h40M40 30h28" stroke="#C5CAE8" strokeWidth="4" strokeLinecap="round" />
          <Path d="M14 30l46 32 46-32v42a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10z" fill="#5563DD" />
          <Circle cx="98" cy="22" r="15" fill={lock ? C.bus : C.good} />
          {lock ? <G><Rect x="92" y="21" width="12" height="9" rx="2" fill={C.ink} /><Path d="M94 21v-3a4 4 0 0 1 8 0v3" stroke={C.ink} strokeWidth="2.5" fill="none" /></G>
            : <Path d="M91 22l5 5 9-9" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        </Svg>
      </Float>
    </View>
  );
}

// Drawings for empty lists and page tops: 'students', 'teachers', 'calm', 'bus', 'announce'.
export function Scene({ name, width = 150 }) {
  const heads = name === 'teachers' ? ['#7A45C4', '#0E7C99', '#C23A78'] : ['#3546D0', C.bus, '#13875F'];
  return (
    <View aria-hidden style={{ alignItems: 'center' }}>
      <Float by={5}>
        <Svg width={width} height={width * 0.62} viewBox="0 0 150 93">
          <Circle cx="75" cy="48" r="44" fill={C.soft} />
          {(name === 'students' || name === 'teachers') && [[38, 44], [112, 44], [75, 36]].map(([x, y], i) => (
            <G key={x}>
              <Circle cx={x} cy={y} r={i === 2 ? 14 : 11} fill="#F2C29B" />
              <Path d={`M${x - (i === 2 ? 21 : 17)} 88a${i === 2 ? 21 : 17} ${i === 2 ? 30 : 25} 0 0 1 ${i === 2 ? 42 : 34} 0z`} fill={heads[i]} />
              <Path d={`M${x - 13} ${y - 5}q13-17 26 0q-13-5-26 0`} fill={C.ink} />
            </G>
          ))}
          {name === 'calm' && <G><Circle cx="75" cy="46" r="26" fill={C.good} /><Path d="M62 46l9 9 17-18" stroke="#fff" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>}
          {name === 'announce' && <G><Path d="M44 40v18h14l34 18V22L58 40z" fill={C.primary} /><Rect x="54" y="58" width="12" height="24" rx="5" fill={C.ink} /><Path d="M102 36q10 13 0 26M112 28q18 21 0 42" stroke={C.bus} strokeWidth="6" fill="none" strokeLinecap="round" /></G>}
          {name === 'bus' && <G><Path d="M10 78h130" stroke="#C5CAE8" strokeWidth="4" strokeDasharray="12 8" /><Rect x="34" y="28" width="84" height="38" rx="10" fill={C.bus} />{[42, 60, 78].map((x) => <Rect key={x} x={x} y="36" width="13" height="13" rx="3" fill="#fff" />)}<Rect x="98" y="36" width="12" height="22" rx="3" fill="#fff" /><Circle cx="54" cy="68" r="8" fill={C.ink} /><Circle cx="98" cy="68" r="8" fill={C.ink} /></G>}
        </Svg>
      </Float>
    </View>
  );
}

// A number that counts up.
export function Count({ value, ...p }) {
  const v = useGrow(value ?? 0, 800);
  return <T {...p}>{value == null ? '-' : Math.round(v)}</T>;
}

// One class as a bar that fills.
export function Bar({ part, color = C.primary }) {
  const v = useGrow(part, 700);
  return (
    <View style={{ height: 10, borderRadius: 5, backgroundColor: C.soft, overflow: 'hidden' }}>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: color, width: `${Math.max(0, Math.min(1, v)) * 100}%` }} />
    </View>
  );
}
