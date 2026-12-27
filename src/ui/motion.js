import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C, F } from './theme';
import { playSuccess } from './sound';

const native = Platform.OS !== 'web';

export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

// Fade and rise once when something first appears.
export function Appear({ delay = 0, style, children }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: reduce ? 0 : 180, delay: reduce ? 0 : delay, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [v, delay, reduce]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>{children}</Animated.View>;
}

// Counts from the old value to the new one, used to fill progress rings.
export function useGrow(target, ms = 600) {
  const reduce = useReduceMotion();
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (reduce) { from.current = target; setV(target); return; }
    const start = from.current;
    let frame, t0;
    const tick = (t) => {
      t0 ??= t;
      const p = Math.min(1, (t - t0) / ms);
      from.current = start + (target - start) * (1 - (1 - p) ** 3);
      setV(from.current);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, ms, reduce]);
  return v;
}

const dots = Array.from({ length: 12 }, (_, i) => ({
  x: Math.cos((i / 12) * 2 * Math.PI) * 100, y: Math.sin((i / 12) * 2 * Math.PI) * 100,
  color: [C.bus, C.primary, C.good, '#C23A78'][i % 4],
}));

// Full-screen "done" moment: tick pops in, confetti bursts, closes by itself.
export function Success({ title, note, onDone }) {
  const reduce = useReduceMotion();
  const pop = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  useEffect(() => { playSuccess(); }, []);
  useEffect(() => {
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: native }),
      Animated.timing(burst, { toValue: 1, duration: 800, easing: Easing.out(Easing.quad), useNativeDriver: native }),
    ]).start();
    const id = setTimeout(onDone, 1800);
    return () => clearTimeout(id);
  }, [pop, burst, onDone]);
  return (
    <Pressable accessibilityRole="alert" accessibilityLabel={`${title}. ${note}`} onPress={onDone} style={s.back}>
      <View style={s.stage}>
        {!reduce && dots.map((d, i) => (
          <Animated.View key={i} style={[s.dot, { backgroundColor: d.color, opacity: burst.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
            transform: [{ translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, d.x] }) }, { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, d.y] }) }] }]} />
        ))}
        <Animated.View style={[s.tick, { transform: [{ scale: reduce ? 1 : pop }] }]}>
          <Svg width={60} height={60} viewBox="0 0 24 24"><Path d="M5 13l4.5 4.5L19 7" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
        </Animated.View>
      </View>
      <Text style={s.title}>{title}</Text>
      <Text style={s.note}>{note}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  back: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 10, backgroundColor: 'rgba(255,255,255,0.97)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  stage: { width: 220, height: 220, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5 },
  tick: { width: 110, height: 110, borderRadius: 55, backgroundColor: C.good, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: F.b, fontSize: 22, color: C.ink, textAlign: 'center' },
  note: { fontFamily: F.r, fontSize: 14, color: C.mute, textAlign: 'center', marginTop: 4 },
});
