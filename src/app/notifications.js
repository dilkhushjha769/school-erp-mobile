import { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Screen, Card, T, Chips, Section, st } from '../ui/kit';
import { C } from '../ui/theme';
import { Appear } from '../ui/motion';
import Art from '../ui/Art';
import { useStore } from '../store';

// One colour and icon per type, so students know what it is before reading.
const look = {
  fee: ['wallet', C.warn, '#FFF0D6'], work: ['cloud-upload', C.primary, C.soft], doc: ['folder-open', '#7A45C4', '#F0E8FB'],
  event: ['trophy', '#C23A78', '#FBE7F0'], leave: ['airplane', C.good, '#DFF4EC'], help: ['chatbubbles', '#0E7C99', '#DCF2F7'],
};

export default function Notifications() {
  const { notices, readNotice, readAll, reload } = useStore();
  useEffect(() => { reload(); }, [reload]);
  const [tab, setTab] = useState('All');
  const unread = notices.filter((n) => !n.read).length;
  const list = tab === 'New' ? notices.filter((n) => !n.read) : notices;
  const groups = [['Today', list.filter((n) => ['Now', 'Today'].includes(n.time))], ['Earlier', list.filter((n) => !['Now', 'Today'].includes(n.time))]];
  const open = (n) => { readNotice(n.id); router.push(n.href); };

  return (
    <Screen title="Notifications" back right={unread > 0 && (
      <Pressable accessibilityLabel="Mark all read" onPress={readAll} hitSlop={12}><Ionicons name="checkmark-done" size={24} color={C.primary} /></Pressable>
    )}>
      <Chips items={['All', 'New']} value={tab} onChange={setTab} />
      {groups.map(([title, items]) => items.length > 0 && (
        <View key={title} style={{ gap: 10 }}>
          <Section title={title} />
          {items.map((n, i) => {
            const [icon, color, tint] = look[n.type];
            return (
              <Appear key={n.id} delay={i * 40}>
                <Card style={[st.row, { padding: 12 }]} onPress={() => open(n)}>
                  <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={icon} size={24} color={color} />
                    {!n.read && <View accessibilityLabel="New" style={{ position: 'absolute', top: -3, right: -3, width: 12, height: 12, borderRadius: 6, backgroundColor: C.bad, borderWidth: 2, borderColor: C.card }} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T s={14} w={n.read ? 'r' : 'm'}>{n.title}</T>
                    <T s={11} c={C.mute}>{n.time}</T>
                  </View>
                  <View style={{ borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: tint }}>
                    <T s={12} w="m" c={color}>{n.action}</T>
                  </View>
                </Card>
              </Appear>
            );
          })}
        </View>
      ))}
      {!list.length && (
        <View style={{ alignItems: 'center', gap: 8, paddingTop: 40 }}>
          <Art name="bell" width={180} />
          <T c={C.mute}>All caught up</T>
        </View>
      )}
    </Screen>
  );
}
