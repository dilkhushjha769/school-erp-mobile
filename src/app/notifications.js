import { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Screen, Card, T, Chips, Section, st } from '../ui/kit';
import { C } from '../ui/theme';
import { Appear } from '../ui/motion';
import Icon from '../ui/Icon';
import Art from '../ui/Art';
import { useStore } from '../store';

const look = { fee: 'fees', work: 'work', doc: 'documents', event: 'calendar', leave: 'leave', help: 'help', library: 'library', exam: 'calendar' };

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
            return (
              <Appear key={n.id} delay={i * 40}>
                <Card style={[st.row, { padding: 12 }]} onPress={() => open(n)}>
                  <View style={{ width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={look[n.type]} size={30} />
                    {!n.read && <View accessibilityLabel="New" style={{ position: 'absolute', top: -3, right: -3, width: 12, height: 12, borderRadius: 6, backgroundColor: C.bad, borderWidth: 2, borderColor: C.card }} />}
                  </View>
                  <View style={{ flex: 1 }}>
                    <T s={14} w={n.read ? 'r' : 'm'}>{n.title}</T>
                    <T s={11} c={C.mute}>{n.time}</T>
                  </View>
                  <View style={{ borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: C.soft }}>
                    <T s={12} w="m" c={C.primary}>{n.action}</T>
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
