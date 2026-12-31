// The student's report card photos, shown on the marks screen.
import { useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, T, Section, st } from './kit';
import { useLoad } from './teacher';
import { say } from './pick';
import { classData } from '../classData';
import { C } from './theme';

export default function ReportCards() {
  const { data, error, load } = useLoad(classData.mine);
  const [open, setOpen] = useState(null); // { id, url }
  const show = async (id) => {
    if (open?.id === id) return setOpen(null);
    try { setOpen({ id, url: await classData.link(id) }); } catch (e) { say('Not opened', e.message); }
  };
  if (error) return <Card onPress={load}><T s={13} c={C.bad}>{`${error} Tap to try again.`}</T></Card>;
  if (!data?.length) return null;
  return (
    <>
      <Section title="Report cards" />
      {data.map((r) => (
        <Card key={r.id} style={{ gap: 12 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open?.id === r.id }} onPress={() => show(r.id)} style={st.row}>
            <Ionicons name="ribbon" size={24} color={C.warn} />
            <T w="m" style={{ flex: 1 }}>{r.term}</T>
            <Ionicons name={open?.id === r.id ? 'chevron-up' : 'chevron-down'} size={18} color={C.mute} />
          </Pressable>
          {open?.id === r.id && (
            <View style={{ gap: 8 }}>
              <Pressable accessibilityLabel="Open full photo" onPress={() => Linking.openURL(open.url)}>
                <Image source={{ uri: open.url }} resizeMode="contain" style={{ width: '100%', height: 420, borderRadius: 12, backgroundColor: C.bg }} />
              </Pressable>
            </View>
          )}
        </Card>
      ))}
    </>
  );
}
