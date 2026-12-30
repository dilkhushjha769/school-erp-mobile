// Bus illustrations drawn in code, with the moving street scene.
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useReduceMotion } from './motion';
import { C } from './theme';

const native = Platform.OS !== 'web';

function useLoop(ms, yoyo) {
  const reduce = useReduceMotion();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return v.setValue(0);
    const to = (toValue) => Animated.timing(v, { toValue, duration: ms, easing: yoyo ? Easing.inOut(Easing.sin) : Easing.linear, useNativeDriver: native });
    const loop = Animated.loop(yoyo ? Animated.sequence([to(1), to(0)]) : to(1));
    loop.start();
    return () => loop.stop();
  }, [v, ms, yoyo, reduce]);
  return v;
}

const BusShape = () => (
  <Svg width={150} height={82} viewBox="0 0 150 82">
    <Rect x="4" y="8" width="138" height="58" rx="14" fill={C.bus} />
    <Path d="M4 46h138v6H4z" fill={C.ink} />
    {[14, 40, 66, 92].map((x) => <Rect key={x} x={x} y="17" width="21" height="21" rx="5" fill="#DCEBFF" />)}
    <Rect x="118" y="17" width="18" height="40" rx="5" fill="#DCEBFF" />
    <Circle cx="50" cy="31" r="6" fill="#C23A78" />
    <Circle cx="102" cy="31" r="6" fill="#13875F" />
    <Rect x="138" y="54" width="8" height="7" rx="2" fill="#fff" />
    {[36, 108].map((x) => (
      <G key={x}>
        <Circle cx={x} cy="66" r="13" fill={C.ink} />
        <Circle cx={x} cy="66" r="5" fill="#C5CAE8" />
      </G>
    ))}
  </Svg>
);

const TILE = 120;
const Skyline = ({ width }) => (
  <Svg width={width} height={70}>
    {Array.from({ length: Math.ceil(width / TILE) }, (_, i) => (
      <G key={i} x={i * TILE}>
        <Rect x="8" y="30" width="26" height="40" rx="4" fill="#2A3566" />
        <Rect x="40" y="44" width="22" height="26" rx="4" fill="#343E73" />
        <Circle cx="86" cy="50" r="13" fill="#1F6B5C" />
        <Rect x="83" y="56" width="6" height="14" fill="#343E73" />
        <Rect x="15" y="38" width="5" height="6" rx="1" fill={C.bus} />
      </G>
    ))}
  </Svg>
);

// The bus stays in place while the street moves past it.
export function Scene() {
  const [width, setWidth] = useState(360);
  const street = useLoop(5000);
  const road = useLoop(600);
  const bounce = useLoop(350, true);
  const glow = useLoop(1800, true);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: 150, overflow: 'hidden' }} aria-hidden>
      <Animated.View style={{ position: 'absolute', right: 26, top: 14, width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFE9A8',
        transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }] }} />
      <Animated.View style={{ position: 'absolute', left: 0, bottom: 34, transform: [{ translateX: street.interpolate({ inputRange: [0, 1], outputRange: [0, -TILE] }) }] }}>
        <Skyline width={width + TILE * 2} />
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 34, backgroundColor: '#0E1433' }} />
      <Animated.View style={{ position: 'absolute', left: 0, bottom: 10, flexDirection: 'row', gap: 20,
        transform: [{ translateX: road.interpolate({ inputRange: [0, 1], outputRange: [0, -44] }) }] }}>
        {Array.from({ length: Math.ceil(width / 44) + 2 }, (_, i) => <View key={i} style={{ width: 24, height: 4, borderRadius: 2, backgroundColor: '#5A639C' }} />)}
      </Animated.View>
      <Animated.View style={{ position: 'absolute', alignSelf: 'center', bottom: 15, transform: [{ translateY: bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -2.5] }) }] }}>
        <BusShape />
      </Animated.View>
    </View>
  );
}

// One small drawing for each tile, on a 64 x 64 grid.
const art = {
  map: <G><Path d="M8 16l14-6 20 8 14-6v36l-14 6-20-8-14 6z" fill="#DFF4EC" /><Path d="M22 10v36M42 18v36" stroke="#B7E3D2" strokeWidth="2" /><Path d="M32 40s-11-10-11-18a11 11 0 0 1 22 0c0 8-11 18-11 18z" fill="#D63F35" /><Circle cx="32" cy="22" r="4" fill="#fff" /></G>,
  skip: <G><Rect x="10" y="12" width="44" height="42" rx="10" fill="#E9ECFC" /><Path d="M10 22a10 10 0 0 1 10-10h24a10 10 0 0 1 10 10v2H10z" fill={C.primary} /><Path d="M24 32l16 16M40 32L24 48" stroke="#D63F35" strokeWidth="5" strokeLinecap="round" /></G>,
  pass: <G><Rect x="8" y="14" width="48" height="36" rx="8" fill={C.primary} /><Circle cx="22" cy="29" r="7" fill="#fff" /><Path d="M13 44c2-10 16-10 18 0z" fill="#fff" /><Path d="M36 26h14M36 34h10" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><Circle cx="46" cy="44" r="5" fill={C.bus} /></G>,
  driver: <G><Circle cx="32" cy="28" r="14" fill="#F2C8A0" /><Path d="M17 24c0-20 30-20 30 0z" fill={C.ink} /><Rect x="15" y="22" width="34" height="5" rx="2" fill={C.bus} /><Path d="M10 58c2-22 42-22 44 0z" fill={C.primary} /><Circle cx="27" cy="31" r="2" fill={C.ink} /><Circle cx="37" cy="31" r="2" fill={C.ink} /></G>,
  stops: <G><Path d="M18 12v40" stroke="#C5CAE8" strokeWidth="5" strokeLinecap="round" /><Circle cx="18" cy="14" r="7" fill="#13875F" /><Circle cx="18" cy="32" r="7" fill={C.bus} /><Circle cx="18" cy="50" r="7" fill="#C5CAE8" /><Path d="M32 14h22M32 32h18M32 50h14" stroke={C.ink} strokeWidth="4" strokeLinecap="round" /></G>,
  change: <G><Circle cx="32" cy="32" r="26" fill="#F0E8FB" /><Path d="M18 26h26l-7-7M46 38H20l7 7" stroke="#7A45C4" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></G>,
  report: <G><Path d="M10 14h44v30H30L18 54V44h-8z" fill="#FFF0D6" /><Path d="M32 21v11" stroke="#B86E00" strokeWidth="6" strokeLinecap="round" /><Circle cx="32" cy="39" r="3.5" fill="#B86E00" /></G>,
  sos: <G><Circle cx="32" cy="32" r="26" fill="#FCE5E3" /><Path d="M32 10l18 7v14c0 12-8 19-18 23-10-4-18-11-18-23V17z" fill="#D63F35" /><Path d="M32 22v20M22 32h20" stroke="#fff" strokeWidth="5" strokeLinecap="round" /></G>,
};
export const BusIcon = ({ name, size = 56 }) => <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>{art[name]}</Svg>;
