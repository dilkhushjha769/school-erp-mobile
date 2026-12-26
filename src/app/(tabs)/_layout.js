import { Pressable } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../../ui/theme';

const tabs = [
  ['index', 'Home', 'home'], ['timetable', 'Timetable', 'time'], ['todo', 'To-do', 'checkbox'],
  ['classes', 'Classes', 'book'], ['profile', 'Profile', 'person'],
];

// No Android ripple: the icon just dips slightly while pressed.
const TabButton = ({ children, style, ref, href, android_ripple, pressColor, pressOpacity, ...props }) => (
  <Pressable {...props} ref={ref} style={({ pressed }) => [style, pressed && { opacity: 0.6, transform: [{ scale: 0.94 }] }]}>
    {children}
  </Pressable>
);

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      lazy: false, headerShown: false, tabBarButton: (props) => <TabButton {...props} />, tabBarActiveTintColor: C.primary, tabBarInactiveTintColor: C.mute,
      tabBarLabelStyle: { fontFamily: F.m, fontSize: 11 },
      tabBarStyle: { borderTopColor: C.line, backgroundColor: C.card, height: 64 + bottom, paddingTop: 6, paddingBottom: 6 + bottom },
    }}>
      {tabs.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ color, focused }) => <Ionicons name={focused ? icon : `${icon}-outline`} size={22} color={color} />,
        }} />
      ))}
    </Tabs>
  );
}
