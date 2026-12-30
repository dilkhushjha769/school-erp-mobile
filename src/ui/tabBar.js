// The bottom bar shared by the student and teacher panels.
import { Pressable } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F } from './theme';
import TabIcon from './TabIcon';
import { InTabs } from './kit';

// Plain touch target: no ripple or dimming. The icon animation is the feedback.
const TabButton = ({ children, style, ref, href, android_ripple, pressColor, pressOpacity, ...props }) => (
  <Pressable {...props} ref={ref} style={style}>{children}</Pressable>
);

// `tabs` is a list of [route, label, icon]. The bar grows by the height of the phone's own
// navigation buttons, so the two never overlap.
export default function TabBar({ tabs }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <InTabs.Provider value>
      <Tabs screenOptions={{
        lazy: false, freezeOnBlur: true, headerShown: false, tabBarHideOnKeyboard: true,
        tabBarButton: (props) => <TabButton {...props} />, tabBarActiveTintColor: C.primary, tabBarInactiveTintColor: C.mute,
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
    </InTabs.Provider>
  );
}
