// Pictures for substitute lectures and exams: the hall, the search, and a classroom seen from above.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { T } from './kit';
import { C } from './theme';
import { useReduceMotion } from './motion';

const native = Platform.OS !== 'web';
const PALETTE = ['#3546D0', '#13875F', '#C23A78', '#B86E00', '#0E7C99', '#7A45C4', '#D63F35', '#5D6B2F'];
export const classColors = (classes) => Object.fromEntries([...classes].sort().map((c, i) => [c, PALETTE[i % PALETTE.length]]));
export const short = (cls) => cls.replace(/^class\s*/i, '');

// Runs from 0 to 1 again and again; stays still when the phone asks for less motion.
function useLoop(ms) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return undefined;
    const run = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: native }));
    run.start();
    return () => run.stop();
  }, [v, ms, reduce]);
  return v;
}

const Float = ({ children, by = 5 }) => {
  const v = useLoop(2400);
  return <Animated.View style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -by, 0] }) }] }}>{children}</Animated.View>;
};

const person = (x, y, body) => <G><Path d={`M${x - 16} ${y + 30}a16 20 0 0 1 32 0z`} fill={body} /><Circle cx={x} cy={y} r="9" fill="#F2C29B" /></G>;

export const ExamHall = ({ width = 220 }) => (
  <Float>
    <Svg width={width} height={width * 0.56} viewBox="0 0 220 123" aria-hidden>
      <Rect x="40" y="4" width="140" height="42" rx="8" fill="#151D45" />
      <Path d="M56 19h60M56 31h38" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <Circle cx="154" cy="25" r="12" fill="#FFC629" /><Path d="M154 18v8h6" stroke="#151D45" strokeWidth="3" fill="none" strokeLinecap="round" />
      {[[34, '#3546D0'], [74, '#13875F'], [146, '#3546D0'], [186, '#13875F']].map(([x, c]) => <G key={x}>{person(x, 72, c)}</G>)}
      <Rect x="12" y="96" width="84" height="13" rx="6" fill="#C98B4B" /><Rect x="124" y="96" width="84" height="13" rx="6" fill="#C98B4B" />
      <Path d="M22 109v12M86 109v12M134 109v12M198 109v12" stroke="#9A6532" strokeWidth="5" strokeLinecap="round" />
    </Svg>
  </Float>
);

export const SwapTeachers = ({ width = 220 }) => (
  <Float>
    <Svg width={width} height={width * 0.5} viewBox="0 0 220 110" aria-hidden>
      {person(44, 44, '#C23A78')}{person(176, 44, '#13875F')}
      <Path d="M78 40q32-26 62 0M140 40l-2-14M140 40l-14 2" stroke="#3546D0" strokeWidth="5" fill="none" strokeLinecap="round" />
      <Path d="M142 70q-32 26-62 0M80 70l2 14M80 70l14-2" stroke="#FFC629" strokeWidth="5" fill="none" strokeLinecap="round" />
      <Rect x="14" y="80" width="60" height="9" rx="4" fill="#E4E7F2" /><Rect x="146" y="80" width="60" height="9" rx="4" fill="#E4E7F2" />
    </Svg>
  </Float>
);

// Rings spreading from a magnifying glass while the computer looks.
export function Working({ text }) {
  const v = useLoop(1300);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={text} style={s.working}>
      <View style={s.lens}>
        <Animated.View style={[s.ring, { opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.8] }) }] }]} />
        <Svg width={40} height={40} viewBox="0 0 24 24"><Circle cx="10" cy="10" r="6" stroke={C.primary} strokeWidth="2.500" fill="none" /><Path d="M15 15l5 5" stroke={C.primary} strokeWidth="3" strokeLinecap="round" /></Svg>
      </View>
      <T w="m" c={C.primary}>{text}</T>
    </View>
  );
}

function Pulse({ children }) {
  const v = useLoop(1100);
  return <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.18, 1] }) }] }}>{children}</Animated.View>;
}

// One bench drops into place, a little after the one in front.
function Drop({ delay, children }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, delay: reduce ? 0 : delay, friction: 7, useNativeDriver: native }).start();
  }, [v, delay, reduce]);
  return <Animated.View style={[s.cell, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>{children}</Animated.View>;
}

// A classroom from above. `mine` = { bench, side } marks the student's own place.
export function SeatMap({ benches, per, seats, colors, columns = 3, mine }) {
  const [picked, setPicked] = useState(null);
  const at = Object.fromEntries(seats.map((x) => [`${x.bench}.${x.side}`, x]));
  // Empty benches after the last one in use are not drawn.
  const used = Math.min(benches, Math.ceil((Math.max(0, ...seats.map((x) => x.bench)) + 1) / columns) * columns);
  return (
    <View style={{ gap: 10 }}>
      <View style={s.board}><T s={11} w="m" c="#fff">Blackboard · front</T></View>
      <View style={s.grid}>
        {Array.from({ length: used }, (_, b) => (
          <Drop key={b} delay={Math.floor(b / columns) * 90}>
            <View style={s.bench}>
              {Array.from({ length: per }, (_, side) => {
                const x = at[`${b}.${side}`];
                const me = mine && mine.bench === b && mine.side === side;
                const seat = (
                  <Pressable disabled={!x?.name} onPress={() => setPicked(x)} accessibilityLabel={`Bench ${b + 1}, seat ${side + 1}, ${me ? 'you' : x ? `${x.name ?? ''} ${x.cls}` : 'empty'}`}
                    style={[s.seat, { backgroundColor: x ? colors[x.cls] : '#F3E7D8' }, me && s.me, picked && picked === x && s.me]}>
                    {x && <T s={9} w="m" c={me ? C.ink : '#fff'} numberOfLines={1}>{me ? 'YOU' : short(x.cls)}</T>}
                    {!!x?.roll && <T s={15} w="b" c={me ? C.ink : '#fff'} numberOfLines={1} adjustsFontSizeToFit>{x.roll}</T>}
                  </Pressable>
                );
                return <View key={side} style={{ flex: 1 }}>{me ? <Pulse>{seat}</Pulse> : seat}</View>;
              })}
            </View>
            <T s={9} c={C.mute}>{b + 1}</T>
          </Drop>
        ))}
      </View>
      {picked && <View style={s.picked}><T w="b" s={14}>{picked.name}</T><T s={12} c={C.mute}>{`${picked.cls} · Roll ${picked.roll} · Bench ${picked.bench + 1}`}</T></View>}
    </View>
  );
}

export const Legend = ({ colors }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
    <T s={12} c={C.mute}>Big number = roll no.</T>
    {Object.entries(colors).map(([cls, color]) => (
      <View key={cls} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: color }} />
        <T s={12} c={C.mute}>{cls}</T>
      </View>
    ))}
  </View>
);

const s = StyleSheet.create({
  working: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  lens: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 70, height: 70, borderRadius: 35, borderWidth: 3, borderColor: C.primary },
  board: { backgroundColor: C.ink, borderRadius: 8, alignItems: 'center', paddingVertical: 5, marginHorizontal: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  cell: { width: '33.33%', paddingHorizontal: 4, alignItems: 'center' },
  bench: { alignSelf: 'stretch', flexDirection: 'row', gap: 3, padding: 4, borderRadius: 10, backgroundColor: '#C98B4B' },
  seat: { minHeight: 46, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  me: { backgroundColor: C.bus, borderWidth: 2, borderColor: C.ink },
  picked: { backgroundColor: C.soft, borderRadius: 12, padding: 10, alignItems: 'center' },
});
