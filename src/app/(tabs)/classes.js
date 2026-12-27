import { View } from 'react-native';
import { router } from 'expo-router';
import { Screen, Card, T } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import Ring from '../../ui/Ring';
import SubjectArt from '../../ui/SubjectArt';
import { useStore } from '../../store';

export default function Classes() {
  const { classes, assignments } = useStore();
  return (
    <Screen title="Classes">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {classes.map((c) => {
          const s = SUBJECTS[c.id];
          const due = assignments.filter((a) => a.subject === c.id && !a.done).length;
          return (
            <Card key={c.id} style={{ width: '48%', padding: 0, overflow: 'hidden' }} onPress={() => router.push(`/class?id=${c.id}`)}>
              <View style={{ backgroundColor: s.tint, alignItems: 'center', paddingVertical: 14 }}>
                <SubjectArt subject={c.id} size={84} />
                {due > 0 && (
                  <View style={{ position: 'absolute', top: 8, right: 8, backgroundColor: C.card, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
                    <T s={11} w="b" c={C.bad}>{`${due} due`}</T>
                  </View>
                )}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', padding: 10, gap: 6 }}>
                <View style={{ flex: 1 }}>
                  <T w="b" s={14} numberOfLines={1}>{s.name}</T>
                  <T s={11} c={C.mute} numberOfLines={1}>{c.teacher}</T>
                </View>
                <Ring value={c.done / c.total} size={34} width={4} color={s.color} label={`${c.done} of ${c.total} chapters`}>
                  <T s={9} w="b">{`${Math.round((c.done / c.total) * 100)}`}</T>
                </Ring>
              </View>
            </Card>
          );
        })}
      </View>
      {!classes.length && <Card><T c={C.mute}>Your classes are not added yet.</T></Card>}
    </Screen>
  );
}
