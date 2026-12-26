import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, focused, st } from '../ui/kit';
import { C } from '../ui/theme';
import Ring from '../ui/Ring';
import Art from '../ui/Art';
import Attach from '../ui/Attach';
import { docTypes } from '../data';
import { useStore } from '../store';

export default function Documents() {
  const { docs, saveDoc, removeDoc } = useStore();
  const done = docTypes.filter(([k]) => docs[k]).length;
  const { focus } = useLocalSearchParams();
  const [open, setOpen] = useState(focus ?? docTypes[0][0]);

  // After an upload, open the next missing one.
  const add = async (key, file) => {
    if (!(await saveDoc(key, file))) return;
    setOpen(docTypes.find(([k]) => k !== key && !docs[k])?.[0] ?? null);
  };

  return (
    <Screen title="Documents" back>
      <Card style={[st.row, { backgroundColor: C.soft }]}>
        <Ring value={done / docTypes.length} size={84} width={9} track="#fff" label={`${done} of ${docTypes.length} added`}>
          <T s={18} w="b">{`${done}/${docTypes.length}`}</T>
        </Ring>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Art name="docs" />
          <T s={12} c={C.mute}>PDF or photo, up to 10 MB</T>
        </View>
      </Card>

      {docTypes.map(([key, label, icon]) => {
        const file = docs[key];
        return (
          <Card key={key} style={[{ gap: 12 }, key === focus && focused]}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === key }} onPress={() => setOpen(open === key ? null : key)} style={st.row}>
              <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: file ? '#DFF4EC' : C.soft }}>
                <Ionicons name={file ? 'checkmark' : icon} size={22} color={file ? C.good : C.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <T w="m">{label}</T>
                <T s={12} c={C.mute} numberOfLines={1}>{file ? file.name : 'Not added'}</T>
              </View>
              {!file && <Ionicons name="cloud-upload-outline" size={22} color={C.primary} />}
            </Pressable>
            {file ? (
              <Pressable accessibilityLabel={`Remove ${label}`} onPress={() => { removeDoc(key); setOpen(key); }} hitSlop={10} style={{ position: 'absolute', right: 16, top: 26 }}>
                <Ionicons name="trash-outline" size={20} color={C.bad} />
              </Pressable>
            ) : open === key && <Attach onFile={(f) => add(key, f)} />}
          </Card>
        );
      })}
    </Screen>
  );
}
