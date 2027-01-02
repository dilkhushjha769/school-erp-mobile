// The picture at the top of each tab in the exams and substitutes panel. A small part of each one moves.
import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { T } from './kit';
import { C } from './theme';
import { useReduceMotion } from './motion';

const SKIN = '#F2C29B';
const HAIR = '#3B2A26';

// A person standing or sitting: feet at y + 62.
const Person = ({ x, y, body }) => (
  <G x={x} y={y}>
    <Path d="M-17 62v-16a17 19 0 0 1 34 0v16z" fill={body} />
    <Circle cy="15" r="11" fill={SKIN} />
    <Path d="M-11 14a11 11 0 0 1 22-2q-9 1-14-5q-2 6-8 7z" fill={HAIR} />
  </G>
);

// A teacher going from the staff room to a waiting class.
const Cover = () => (
  <>
    <Rect x="150" y="16" width="150" height="66" rx="8" fill="#13875F" />
    <Path d="M166 34h62M166 48h92M166 62h44" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    <Person x={132} y={52} body="#C23A78" />
    <Path d="M146 84l30-26" stroke={SKIN} strokeWidth="7" strokeLinecap="round" />
    {[190, 232, 274].map((x, i) => <Person key={x} x={x} y={72} body={['#3546D0', '#FFC629', '#0E7C99'][i]} />)}
    <Rect x="166" y="118" width="134" height="12" rx="6" fill="#C98B4B" />
    <Person x={50} y={68} body="#3546D0" />
    <Rect x="60" y="100" width="22" height="26" rx="4" fill="#FFC629" />
    <Path d="M74 84q14-14 30-4M104 80l-2-11M104 80l-11 2" stroke="#151D45" strokeWidth="3.500" fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </>
);

// A wall calendar with the exam days marked.
const Sheet = () => (
  <>
    <Rect x="86" y="18" width="148" height="112" rx="14" fill="#fff" />
    <Path d="M86 46V32a14 14 0 0 1 14-14h120a14 14 0 0 1 14 14v14z" fill="#D63F35" />
    <Path d="M116 10v18M204 10v18" stroke="#151D45" strokeWidth="7" strokeLinecap="round" />
    {[0, 1, 2].flatMap((r) => [0, 1, 2, 3, 4].map((c) => (
      <Rect key={`${r}.${c}`} x={98 + c * 26} y={56 + r * 23} width="20" height="16" rx="5" fill={(r === 0 && c === 2) || (r === 1 && c === 4) || (r === 2 && c === 1) ? '#3546D0' : '#E9ECFC'} />
    )))}
    <Person x={44} y={68} body="#13875F" />
    <G x="258" y="40" rotation="28">
      <Rect width="18" height="70" rx="3" fill="#FFC629" />
      <Path d="M0 70l9 20 9-20z" fill={SKIN} /><Path d="M5 81l4 9 4-9z" fill="#151D45" />
      <Rect y="-12" width="18" height="14" rx="4" fill="#C23A78" />
    </G>
  </>
);

// An exam hall: board, clock and benches with two classes mixed.
const Seats = () => (
  <>
    <Rect x="84" y="8" width="152" height="42" rx="8" fill="#151D45" />
    <Path d="M100 23h70M100 36h44" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    <Circle cx="268" cy="28" r="18" fill="#fff" /><Path d="M268 17v11l8 5" stroke="#151D45" strokeWidth="3.500" fill="none" strokeLinecap="round" />
    <Person x={40} y={32} body="#7A45C4" />
    {[50, 160, 270].map((x) => (
      <G key={x}>
        <Person x={x - 20} y={62} body="#3546D0" /><Person x={x + 20} y={62} body="#C23A78" />
        <Rect x={x - 45} y="108" width="90" height="13" rx="6" fill="#C98B4B" />
        <Path d={`M${x - 35} 121v11M${x + 35} 121v11`} stroke="#9A6532" strokeWidth="5" strokeLinecap="round" />
        <Rect x={x - 30} y="103" width="18" height="6" rx="2" fill="#fff" /><Rect x={x + 12} y="103" width="18" height="6" rx="2" fill="#fff" />
      </G>
    ))}
  </>
);

const SCENES = {
  cover: [Cover, '#E9ECFC', 'No class left alone'],
  sheet: [Sheet, '#FFF0D6', 'Plan the exam days'],
  seats: [Seats, '#DFF4EC', 'A fair seat for everyone'],
};

// The same picture, small and still, for a link to that tab.
export const Mini = ({ name }) => {
  const [Art, tint] = SCENES[name];
  return (
    <View style={{ width: 104, height: 64, borderRadius: 14, backgroundColor: tint, padding: 4 }}>
      <Svg width="100%" height="100%" viewBox="0 0 320 136" aria-hidden><Art /></Svg>
    </View>
  );
};

export default function Scene({ name }) {
  const [Art, tint, line] = SCENES[name];
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  // The picture settles in each time the tab changes.
  useEffect(() => {
    v.setValue(reduce ? 1 : 0);
    if (!reduce) Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(1.4)), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [name, reduce, v]);
  return (
    <View style={[s.scene, { backgroundColor: tint }]}>
      <T w="b" s={15} style={{ textAlign: 'center' }}>{line}</T>
      <Animated.View style={{ width: '100%', aspectRatio: 320 / 136, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
        <Svg width="100%" height="100%" viewBox="0 0 320 136" aria-hidden>
          <Path d="M8 132h304" stroke={C.ink} strokeOpacity="0.12" strokeWidth="4" strokeLinecap="round" />
          <Art />
        </Svg>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  scene: { borderRadius: 24, paddingTop: 12, paddingHorizontal: 8, paddingBottom: 4, gap: 4 },
});
