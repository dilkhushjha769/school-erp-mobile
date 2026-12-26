import { useState } from 'react';
import { View } from 'react-native';
import { Screen, Card, T, Badge, st } from '../../ui/kit';
import { C, SUBJECTS } from '../../ui/theme';
import { classes } from '../../data';

export default function Classes() {
  const [open, setOpen] = useState(null);
  return (
    <Screen title="Classes">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {classes.map((c) => (
          <Card key={c.id} style={{ width: '48%', gap: 8 }} onPress={() => setOpen(open === c.id ? null : c.id)}>
            <Badge subject={c.id} />
            <View>
              <T w="b" numberOfLines={1}>{SUBJECTS[c.id].name}</T>
              <T s={12} c={C.mute}>{c.teacher}</T>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line }}>
              <View style={{ height: 6, borderRadius: 3, width: `${(c.done / c.total) * 100}%`, backgroundColor: SUBJECTS[c.id].color }} />
            </View>
            <T s={11} c={C.mute}>{open === c.id ? `Now: ${c.topic}` : `${c.done} of ${c.total} chapters`}</T>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
