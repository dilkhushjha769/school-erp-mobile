import { useState } from 'react';
import { View, TextInput, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Check, st } from '../../ui/kit';
import { C, F } from '../../ui/theme';
import { useStore } from '../../store';

export default function Todo() {
  const { todos, toggleTodo, addTodo } = useStore();
  const [text, setText] = useState('');
  const add = () => { if (text.trim()) { addTodo(text.trim()); setText(''); } };
  const left = todos.filter((t) => !t.done).length;
  return (
    <Screen title="To-do" right={<T s={13} c={C.mute}>{left} left</T>}>
      <View style={st.row}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={add} placeholder="Add a task" placeholderTextColor={C.mute}
          style={{ flex: 1, height: 52, borderRadius: 16, backgroundColor: C.card, paddingHorizontal: 16, fontFamily: F.r, fontSize: 15, color: C.ink }} />
        <Pressable accessibilityLabel="Add task" onPress={add} style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={26} color="#fff" />
        </Pressable>
      </View>
      {[...todos].sort((a, b) => a.done - b.done).map((t) => (
        <Card key={t.id} style={st.row}>
          <Check on={t.done} label={t.text} onPress={() => toggleTodo(t.id)} />
          <T style={{ flex: 1, textDecorationLine: t.done ? 'line-through' : 'none' }} c={t.done ? C.mute : C.ink}>{t.text}</T>
        </Card>
      ))}
    </Screen>
  );
}
