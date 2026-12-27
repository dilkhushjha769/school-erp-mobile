import { useEffect, useRef } from 'react';
import { Animated, Platform, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useReduceMotion } from './motion';
import { C } from './theme';

const native = Platform.OS !== 'web';

// The selected tab gets a soft pill that grows in, and its icon springs up once.
export default function TabIcon({ icon, color, focused }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return v.setValue(focused ? 1 : 0);
    Animated.spring(v, { toValue: focused ? 1 : 0, speed: 18, bounciness: 9, useNativeDriver: native }).start();
  }, [focused, reduce, v]);
  return (
    <View style={{ width: 56, height: 30, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 56, height: 30, borderRadius: 15, backgroundColor: C.soft,
        opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} />
      <Animated.View style={{ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) }] }}>
        <Ionicons name={focused ? icon : `${icon}-outline`} size={22} color={color} />
      </Animated.View>
    </View>
  );
}
