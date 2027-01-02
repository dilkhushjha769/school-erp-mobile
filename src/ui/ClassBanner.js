// The student's "now" card: the running class with a moving drawing of its subject.
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, View, StyleSheet } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { Card, T, st } from './kit';
import { Float } from './teacherArt';
import { useReduceMotion } from './motion';
import { C, SUBJECTS } from './theme';

const native = Platform.OS !== 'web';

// A drawing for each subject on a 120 x 100 grid.
const art = {
  sci: <G><Path d="M48 14h24M52 14v24L30 80q-4 10 8 10h44q12 0 8-10L68 38V14" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /><Path d="M40 62h40l10 20q2 6-6 6H36q-8 0-6-6z" fill="#3FD39B" /><Circle cx="52" cy="74" r="4" fill="#fff" /><Circle cx="68" cy="80" r="3" fill="#fff" /></G>,
  math: <G><Rect x="30" y="10" width="60" height="80" rx="12" fill="#1C8C82" /><Rect x="39" y="19" width="42" height="18" rx="5" fill="#DFF4EC" />{[0, 1, 2].map((y) => [0, 1, 2].map((x) => <Circle key={`${x}${y}`} cx={45 + x * 15} cy={51 + y * 13} r="4.500" fill={x === 2 ? '#FF8A5C' : '#fff'} />))}</G>,
  eng: <G><Path d="M60 28Q42 14 20 20v56q22-6 40 8z" fill="#fff" /><Path d="M60 28q18-14 40-8v56q-22-6-40 8z" fill="#FBE7F0" /><Path d="M30 36q10-1 19 4M30 49q10-1 19 4M71 40q9-5 19-4M71 53q9-5 19-4" stroke="#C23A78" strokeWidth="4" fill="none" strokeLinecap="round" /></G>,
  sst: <G><Circle cx="60" cy="46" r="34" fill="#4F9BE8" /><Path d="M40 30q14-8 22 2t-4 14q-14 0-12 14-12-8-6-30zM70 52q16-6 20 4-6 16-20 20z" fill="#3FD39B" /><Path d="M42 92h36M60 80v12" stroke="#FF8A5C" strokeWidth="5" strokeLinecap="round" /></G>,
  comp: <G><Rect x="18" y="16" width="84" height="56" rx="9" fill="#fff" /><Rect x="25" y="23" width="70" height="42" rx="4" fill="#0E7C99" /><Path d="M44 36l-9 8 9 8M76 36l9 8-9 8M65 34L55 54" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /><Path d="M46 86h28M60 72v14" stroke="#BFD8D2" strokeWidth="6" strokeLinecap="round" /></G>,
  pun: <G><Path d="M28 80l8-24 40-40q6-5 12 1t1 12L49 69z" fill="#FF8A5C" /><Path d="M28 80l8-24 13 13z" fill="#F2C8A0" /><Path d="M28 80l3-9 6 6z" fill="#12302C" /><Path d="M40 90q20-10 34 0t24-4" stroke="#B794F6" strokeWidth="5" fill="none" strokeLinecap="round" /></G>,
  brk: <G><Path d="M48 12q-8 9 0 18M66 8q-8 11 0 22" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" /><Path d="M28 38h60v24a24 24 0 0 1-24 24H52a24 24 0 0 1-24-24z" fill="#FF8A5C" /><Path d="M88 46h6a11 11 0 0 1 0 22h-8" stroke="#FF8A5C" strokeWidth="7" fill="none" /><Rect x="18" y="90" width="82" height="7" rx="3.500" fill="#5FB3A8" /></G>,
};

// 0 to 1, over and over. Stays still when the phone asks for less motion.
function useCycle(ms) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: native }));
    loop.start();
    return () => loop.stop();
  }, [v, ms, reduce]);
  return v;
}

// A dot that rises and fades behind the drawing.
function Bubble({ left, size, color, ms }) {
  const v = useCycle(ms);
  return (
    <Animated.View style={{ position: 'absolute', left, bottom: 8, width: size, height: size, borderRadius: size / 2, backgroundColor: color,
      opacity: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.9, 0] }),
      transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -92] }) }] }} />
  );
}

export default function ClassBanner({ now, next, day, minutes, mins, onPress }) {
  const subject = SUBJECTS[now.subject];
  const left = mins(now.end) - minutes;
  const passed = (minutes - mins(now.start)) / (mins(now.end) - mins(now.start));
  const pulse = useCycle(1600);
  return (
    <Card style={s.card} onPress={onPress}>
      <View style={[s.glow, { backgroundColor: subject.color }]} />
      <View style={st.row}>
        <View style={{ flex: 1, gap: 6 }}>
          <View style={s.pill}>
            <Animated.View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.bad, opacity: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.2, 1] }) }} />
            <T s={11} w="b">{`${left} min left`}</T>
          </View>
          <T s={28} w="b" c="#fff" numberOfLines={2}>{subject.name}</T>
          <T s={13} c="#BFD8D2">{[now.room, `till ${now.end}`].filter(Boolean).join(' · ')}</T>
        </View>
        <View style={{ width: 120, height: 100 }} aria-hidden>
          <Bubble left={14} size={8} color="#FF8A5C" ms={2600} />
          <Bubble left={60} size={6} color="#fff" ms={3400} />
          <Bubble left={96} size={10} color="#5FB3A8" ms={3000} />
          <Float ms={1500} by={7}><Svg width={120} height={100} viewBox="0 0 120 100">{art[now.subject] ?? art.eng}</Svg></Float>
        </View>
      </View>
      <View style={s.rail}>
        {day.map((p) => (
          <View key={p.start} style={[s.leg, { flex: mins(p.end) - mins(p.start), backgroundColor: mins(p.end) <= minutes ? '#7FAFA7' : '#2A4A45' }]}>
            {p === now && <View style={{ height: '100%', width: `${passed * 100}%`, backgroundColor: C.bus }} />}
          </View>
        ))}
      </View>
      {next && <T s={12} c="#BFD8D2">{`Next: ${SUBJECTS[next.subject].name} at ${next.start}`}</T>}
    </Card>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.ink, overflow: 'hidden', padding: 18, gap: 12 },
  glow: { position: 'absolute', width: 190, height: 190, borderRadius: 95, right: -45, top: -55, opacity: 0.55 },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.bus, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  leg: { height: 8, borderRadius: 4, overflow: 'hidden' },
  rail: { flexDirection: 'row', gap: 3 },
});
