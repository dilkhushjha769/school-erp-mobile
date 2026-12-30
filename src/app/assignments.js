import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, Chips, Badge, Button, focused, st } from '../ui/kit';
import { C, SUBJECTS } from '../ui/theme';
import Ring from '../ui/Ring';
import Attach from '../ui/Attach';
import { useStore } from '../store';
import openHomework from '../ui/openHomework';

export default function Assignments() {
  const { assignments, submitAssignment, undoAssignment } = useStore();
  const { focus } = useLocalSearchParams();
  const [tab, setTab] = useState(() => (assignments.find((a) => a.id === focus)?.done ? 'Submitted' : 'Pending'));
  const [open, setOpen] = useState(focus ?? null);
  const [files, setFiles] = useState({}); // chosen but not yet submitted
  const done = assignments.filter((a) => a.done).length;
  const list = assignments.filter((a) => a.done === (tab === 'Submitted')).sort((a, b) => (b.id === focus) - (a.id === focus));

  return (
    <Screen title="Assignments" back right={(
      <Ring value={assignments.length ? done / assignments.length : 0} size={48} width={5} color={C.good} label={`${done} of ${assignments.length} submitted`}>
        <T s={11} w="b">{`${done}/${assignments.length}`}</T>
      </Ring>
    )}>
      <Chips items={['Pending', 'Submitted']} value={tab} onChange={setTab} />
      {list.map((a) => {
        const file = files[a.id];
        return (
          <Card key={a.id} style={[{ gap: 12 }, a.id === focus && focused]}>
            <View style={st.row}>
              <Badge subject={a.subject} />
              <View style={{ flex: 1 }}>
                <T w="m">{a.title}</T>
                <T s={12} c={C.mute} numberOfLines={1}>{a.file ? a.file.name : SUBJECTS[a.subject].name}</T>
              </View>
              {a.grade ? <T s={20} w="b" c={C.good}>{a.grade}</T> : <T s={12} w="m" c={a.due === 'Today' ? C.bad : C.mute}>{a.due}</T>}
            </View>
            {a.file_name && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Open ${a.file_name}`} onPress={() => openHomework(a)} style={[st.row, { minHeight: 44 }]}>
                <Ionicons name="document-text-outline" size={22} color={C.primary} />
                <T s={13} w="m" c={C.primary} style={{ flex: 1 }} numberOfLines={1}>{a.file_name}</T>
                <Ionicons name="open-outline" size={18} color={C.mute} />
              </Pressable>
            )}
            {!a.done && open !== a.id && <Button icon="cloud-upload-outline" title="Upload work" onPress={() => setOpen(a.id)} />}
            {!a.done && open === a.id && (file ? (
              <>
                <Pressable accessibilityLabel="Remove file" onPress={() => setFiles({ ...files, [a.id]: null })} style={[st.row, { minHeight: 44 }]}>
                  <Ionicons name="document-attach" size={22} color={C.primary} />
                  <T s={13} style={{ flex: 1 }} numberOfLines={1}>{file.name}</T>
                  <Ionicons name="close-circle" size={22} color={C.mute} />
                </Pressable>
                <Button icon="paper-plane-outline" title="Submit" onPress={async () => { if (await submitAssignment(a.id, file)) { setOpen(null); setFiles((old) => ({ ...old, [a.id]: null })); } }} />
              </>
            ) : <Attach onFile={(f) => setFiles((old) => ({ ...old, [a.id]: f }))} />)}
            {a.done && !a.grade && (
              <Pressable onPress={() => undoAssignment(a.id)} style={{ minHeight: 44, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
                <T w="m" s={14} c={C.primary}>Undo submit</T>
              </Pressable>
            )}
          </Card>
        );
      })}
      {!list.length && <Card><T c={C.mute}>{tab === 'Pending' ? 'All work is submitted.' : 'Nothing submitted yet.'}</T></Card>}
    </Screen>
  );
}
