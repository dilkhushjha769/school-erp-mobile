// Illustrations for the library, drawn in code: shaded icons, book covers, a living bookshelf and small motions.
import { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, View, Image } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { T } from './kit';
import { C } from './theme';
import { useGrow, useReduceMotion } from './motion';
import { Float } from './teacherArt';

const native = Platform.OS !== 'web';
const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' };
const shadow = <Ellipse cx="32" cy="59" rx="20" ry="3" fill="#000" opacity="0.08" />;

// A closed book seen from the front, used inside several icons.
const book = (x, y, dark, main) => (
  <G>
    <Rect x={x} y={y + 2} width="30" height="38" rx="5" fill={dark} />
    <Rect x={x} y={y} width="30" height="36" rx="5" fill={main} />
    <Rect x={x + 5} y={y} width="3" height="36" fill={dark} opacity="0.5" />
    <Path d={`M${x + 13} ${y + 10}h11M${x + 13} ${y + 16}h7`} stroke="#fff" strokeWidth="3" {...line} />
  </G>
);
const badge = (fill, path) => (
  <G>
    <Circle cx="46" cy="45" r="13" fill="#fff" />
    <Circle cx="46" cy="45" r="11" fill={fill} />
    <Path d={path} stroke="#fff" strokeWidth="3.5" {...line} />
  </G>
);

const art = {
  issue: <G>{book(11, 9, '#26348F', '#4356E0')}{badge('#13875F', 'M40 45h11M47 40l5 5-5 5')}</G>,
  back: <G>{book(11, 9, '#0D6647', '#1AA579')}{badge('#3546D0', 'M52 45H41M45 40l-5 5 5 5')}</G>,
  add: <G>{book(11, 9, '#8F2559', '#D64D8A')}{badge('#B86E00', 'M46 39v12M40 45h12')}</G>,
  lost: <G>{book(11, 9, '#8F2A24', '#E0574E')}{badge('#151D45', 'M42 41q1-4 5-3t2 5l-3 3M46 51v.5')}</G>,
  damaged: <G>{book(11, 9, '#8A5200', '#E39A22')}<Path d="M30 9l-6 13 9 6-7 17" stroke="#fff" strokeWidth="3.5" {...line} />{badge('#D63F35', 'M46 39v7M46 51v.5')}</G>,
  good: <G>{book(11, 9, '#0D6647', '#1AA579')}{badge('#13875F', 'M40 45l4 4 8-8')}</G>,
  books: <G><Rect x="9" y="14" width="13" height="42" rx="4" fill="#3546D0" /><Rect x="23" y="20" width="13" height="36" rx="4" fill="#13875F" /><Path d="M39 17l11-3 10 40-11 3z" fill="#FFC629" /><Path d="M12 23h7M26 29h7M12 47h7M26 47h7" stroke="#fff" strokeWidth="3" {...line} /></G>,
  copies: <G><Rect x="12" y="40" width="40" height="13" rx="4" fill="#C23A78" /><Rect x="16" y="27" width="38" height="13" rx="4" fill="#FFC629" /><Rect x="10" y="14" width="40" height="13" rx="4" fill="#3546D0" /><Path d="M43 17v7M47 30v7M44 43v7" stroke="#fff" strokeWidth="3" {...line} /></G>,
  clock: <G><Circle cx="32" cy="33" r="23" fill="#FCE5E3" /><Circle cx="32" cy="33" r="17" fill="#fff" stroke="#D63F35" strokeWidth="4" /><Path d="M32 23v11l8 5" stroke="#151D45" strokeWidth="4" {...line} /><Path d="M11 17l8-8M53 17l-8-8" stroke="#D63F35" strokeWidth="5" {...line} /></G>,
  coin: <G><Ellipse cx="32" cy="37" rx="23" ry="21" fill="#C98F00" /><Circle cx="32" cy="32" r="22" fill="#FFC629" /><Circle cx="32" cy="32" r="16" fill="#FFD85C" /><Path d="M25 23h15M25 29h15M28 23c9 0 9 12 0 12l9 9" stroke="#7A5200" strokeWidth="3.5" {...line} /></G>,
  bag: <G><Path d="M22 20q-14 16-12 27 2 11 22 11t22-11q2-11-12-27z" fill="#1AA579" /><Path d="M22 20l-4-10q7 4 14 0 7 4 14 0l-4 10z" fill="#0D6647" /><Path d="M24 40l6 6 11-12" stroke="#fff" strokeWidth="4.5" {...line} /></G>,
  notice: <G><Path d="M10 27h10l24-13v38L20 39H10z" fill="#4356E0" /><Rect x="10" y="27" width="10" height="12" rx="2" fill="#26348F" /><Path d="M17 39l4 15h8l-4-14z" fill="#FFC629" /><Path d="M50 24q6 9 0 18M55 18q11 15 0 30" stroke="#C23A78" strokeWidth="4" {...line} /></G>,
  remind: <G><Path d="M14 46c7-7 2-32 18-32s11 25 18 32z" fill="#FFC629" /><Rect x="12" y="44" width="40" height="7" rx="3.5" fill="#C98F00" /><Circle cx="32" cy="55" r="5" fill="#151D45" /><Circle cx="32" cy="11" r="4" fill="#151D45" /><Path d="M8 22q2-9 9-12M56 22q-2-9-9-12" stroke="#D63F35" strokeWidth="4" {...line} /></G>,
  rules: <G><Rect x="14" y="10" width="36" height="46" rx="7" fill="#E9ECFC" /><Rect x="23" y="5" width="18" height="10" rx="4" fill="#3546D0" /><Path d="M21 27l3 3 5-6M21 43l3 3 5-6" stroke="#13875F" strokeWidth="4" {...line} /><Path d="M34 28h10M34 44h10" stroke="#3546D0" strokeWidth="4" {...line} /></G>,
  request: <G><Path d="M10 12h44v32H30L18 54V44h-8z" fill="#7A45C4" /><Path d="M32 17l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#FFC629" /></G>,
  web: <G><Circle cx="32" cy="32" r="24" fill="#6DB7F2" /><Path d="M19 17q11 0 9 8t-13 6q-2 10 10 11t3 13q14-2 13-13t8-9q-3-12-13-15z" fill="#22B57F" /><Circle cx="32" cy="32" r="24" stroke="#1B5E96" strokeWidth="3" fill="none" /></G>,
  report: <G><Rect x="13" y="7" width="38" height="50" rx="7" fill="#fff" stroke="#C5CAE8" strokeWidth="2" /><Rect x="20" y="36" width="6" height="13" rx="2" fill="#3546D0" /><Rect x="29" y="27" width="6" height="22" rx="2" fill="#13875F" /><Rect x="38" y="18" width="6" height="31" rx="2" fill="#FFC629" /></G>,
  history: <G><Circle cx="32" cy="32" r="23" fill="#DCF2F7" /><Path d="M17 32a15 15 0 1 0 5-11M22 12v10h10" stroke="#0E7C99" strokeWidth="4.5" {...line} /><Path d="M32 24v9l7 4" stroke="#151D45" strokeWidth="4" {...line} /></G>,
  exit: <G><Rect x="12" y="8" width="28" height="48" rx="6" fill="#B86E00" /><Circle cx="32" cy="33" r="3" fill="#FFC629" /><Path d="M34 33h22M48 25l8 8-8 8" stroke="#D63F35" strokeWidth="5" {...line} /></G>,
  pages: <G><Path d="M32 18q-11-9-25-5v36q14-4 25 5 11-9 25-5V13q-14-4-25 5z" fill="#3546D0" /><Path d="M32 20q-9-7-20-5v29q11-2 20 5 9-7 20-5V15q-11-2-20 5z" fill="#fff" /><Path d="M32 20v29M18 23h8M18 30h8M38 23h8M38 30h8" stroke="#C5CAE8" strokeWidth="3" {...line} /></G>,
  scan: <G><Path d="M9 20V10h10M45 10h10v10M55 44v10H45M19 54H9V44" stroke="#3546D0" strokeWidth="5" {...line} /><Path d="M19 21v22M26 21v22M31 21v22M39 21v22M45 21v22" stroke="#151D45" strokeWidth="3" {...line} /><Path d="M12 32h40" stroke="#D63F35" strokeWidth="3" {...line} /></G>,
};

export const LibIcon = ({ name, size = 44 }) => (
  <Svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>{shadow}{art[name]}</Svg>
);

const COVERS = [['#4356E0', '#26348F'], ['#1AA579', '#0D6647'], ['#D64D8A', '#8F2559'], ['#E39A22', '#8A5200'], ['#1894B5', '#0A5A70'], ['#8B56D6', '#522A8C'], ['#E0574E', '#8F2A24']];
const pick = (text, list) => list[[...String(text)].reduce((a, c) => a + c.charCodeAt(0), 0) % list.length];

// A cover made from the title, so each book is known by its colour and shape.
export function Cover({ title, url, width = 52 }) {
  const [broken, setBroken] = useState(null);
  const [main, dark] = pick(title, COVERS);
  const motif = pick(`${title}!`, [
    <Circle key="a" cx="33" cy="52" r="12" fill="#fff" opacity="0.3" />,
    <Path key="b" d="M33 39l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#fff" opacity="0.35" />,
    <Path key="c" d="M14 64l14-22 8 12 5-7 11 17z" fill="#fff" opacity="0.3" />,
    <Path key="d" d="M33 40q14 10 0 26-14-16 0-26z" fill="#fff" opacity="0.32" />,
  ]);
  return (
    <View aria-hidden style={{ width, height: width * 1.36 }}>
      <Svg width={width} height={width * 1.36} viewBox="0 0 60 82">
        <Rect x="4" y="5" width="55" height="76" rx="7" fill="#000" opacity="0.1" />
        <Rect x="1" y="4" width="55" height="76" rx="7" fill="#fff" />
        <Rect x="1" y="1" width="55" height="75" rx="7" fill={main} />
        <Rect x="1" y="1" width="10" height="75" rx="5" fill={dark} />
        <Rect x="18" y="12" width="30" height="5" rx="2.5" fill="#fff" />
        <Rect x="18" y="22" width="20" height="4" rx="2" fill="#fff" opacity="0.7" />
        {motif}
      </Svg>
      {!!url && broken !== url && (
        <Image source={{ uri: url }} onError={() => setBroken(url)} resizeMode="cover"
          style={{ position: 'absolute', top: 0, left: 0, width: width * 0.94, height: width * 1.27, borderRadius: width * 0.1 }} />
      )}
    </View>
  );
}

// A bookshelf with a reading lamp; one book floats down to be picked.
export function Shelf({ width = 150 }) {
  return (
    <View aria-hidden style={{ width, height: width * 0.76 }}>
      <Svg width={width} height={width * 0.76} viewBox="0 0 150 114">
        <Circle cx="96" cy="52" r="48" fill="#2B356A" />
        <Path d="M22 100h124" stroke="#7C8AF0" strokeWidth="5" {...line} />
        <Rect x="58" y="50" width="12" height="48" rx="3" fill="#4356E0" />
        <Rect x="72" y="40" width="14" height="58" rx="3" fill="#22B57F" />
        <Rect x="88" y="56" width="11" height="42" rx="3" fill="#D64D8A" />
        <Path d="M103 52l12-3 12 47-12 3z" fill="#FFC629" />
        <Path d="M61 60h6M75 52h8M91 66h5" stroke="#fff" strokeWidth="3" {...line} />
        <Path d="M30 98V66l14-14" stroke="#C5CAE8" strokeWidth="4" {...line} />
        <Path d="M36 44l18 18 4-12-10-10z" fill="#FFC629" />
        <Circle cx="138" cy="20" r="4" fill="#FFC629" /><Circle cx="44" cy="20" r="3" fill="#8FD3E6" />
      </Svg>
      <View style={{ position: 'absolute', right: width * 0.28, top: 0 }}>
        <Float by={7}>
          <Svg width={width * 0.24} height={width * 0.18} viewBox="0 0 40 30">
            <Path d="M20 6Q12 0 2 3v22q10-3 18 3 8-6 18-3V3q-10-3-18 3z" fill="#fff" />
            <Path d="M20 7v20M7 10h8M7 16h8M25 10h8M25 16h8" stroke="#3546D0" strokeWidth="2" {...line} />
          </Svg>
        </Float>
      </View>
    </View>
  );
}

// Shown where a list is empty.
export const Nothing = ({ text, icon = 'pages' }) => (
  <View style={{ alignItems: 'center', paddingVertical: 24, gap: 10 }}>
    <Float>
      <View style={{ width: 110, height: 110, borderRadius: 55, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
        <LibIcon name={icon} size={70} />
      </View>
    </Float>
    <T w="m" c={C.mute} style={{ textAlign: 'center' }}>{text}</T>
  </View>
);

// Springs in when touched or shown.
export function Bounce({ onPress, label, style, children, delay = 0 }) {
  const reduce = useReduceMotion();
  const [show] = useState(() => new Animated.Value(0));
  const [down] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduce) return show.setValue(1);
    Animated.spring(show, { toValue: 1, delay, speed: 14, bounciness: 9, useNativeDriver: native }).start();
  }, [show, delay, reduce]);
  const press = (toValue) => !reduce && Animated.spring(down, { toValue, speed: 40, bounciness: 8, useNativeDriver: native }).start();
  return (
    <Animated.View style={[style, { opacity: show.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ scale: Animated.multiply(down, show.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] })) }] }]}>
      <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={label} disabled={!onPress} onPress={onPress}
        onPressIn={() => press(0.92)} onPressOut={() => press(1)} style={{ flexGrow: 1 }}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

export const Count = ({ value, prefix = '', ...p }) => <T {...p}>{`${prefix}${Math.round(useGrow(value, 700))}`}</T>;

// A round initial for a person.
export function Face({ name, size = 44 }) {
  const [main] = pick(name, COVERS);
  return (
    <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: `${main}22`, alignItems: 'center', justifyContent: 'center' }}>
      <T s={size * 0.38} w="b" c={main}>{String(name).split(' ').map((w) => w[0]).slice(0, 2).join('')}</T>
    </View>
  );
}

// One dot for each copy: filled means on the shelf.
export function Dots({ free, total }) {
  if (total > 8) return <T s={12} w="m" c={free ? C.good : C.bad}>{`${free}/${total}`}</T>;
  return (
    <View accessible accessibilityLabel={`${free} of ${total} free`} style={{ flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: total }, (_, i) => <View key={i} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: i < free ? C.good : C.line }} />)}
    </View>
  );
}
