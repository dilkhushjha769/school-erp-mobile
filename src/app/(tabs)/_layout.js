import { Pressable } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { Redirect } from 'expo-router';
import { useStore } from '../../store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from '../../ui/theme';
import TabIcon from '../../ui/TabIcon';

const tabs = [
  ['index', 'Home', 'home'], ['timetable', 'Timetable', 'time'], ['todo', 'To-do', 'checkbox'],
  ['classes', 'Classes', 'book'], ['profile', 'Profile', 'person'],
];

// Plain touch target: no ripple or dimming. The icon animation is the feedback.
const TabButton = ({ children, style, ref, href, android_ripple, pressColor, pressOpacity, ...props }) => (
  <Pressable {...props} ref={ref} style={style}>{children}</Pressable>
);

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  const { role } = useStore();
  if (role !== 'student') return <Redirect href="/teacher" />;
  return (
    <Tabs screenOptions={{
      lazy: false, freezeOnBlur: true, headerShown: false, tabBarButton: (props) => <TabButton {...props} />, tabBarActiveTintColor: C.primary, tabBarInactiveTintColor: C.mute,
      tabBarLabelStyle: { fontFamily: F.m, fontSize: 11, marginTop: 2 },
      tabBarStyle: { borderTopColor: C.line, backgroundColor: C.card, height: 68 + bottom, paddingTop: 6, paddingBottom: 6 + bottom },
    }}>
      {tabs.map(([name, title, icon]) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ color, focused }) => <TabIcon icon={icon} color={color} focused={focused} />,
        }} />
      ))}
    </Tabs>
  );
}
