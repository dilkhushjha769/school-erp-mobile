import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Chips, st } from '../../ui/kit';
import { C, F } from '../../ui/theme';
import Ring from '../../ui/Ring';
import { Appear, useReduceMotion } from '../../ui/motion';
import { useStore } from '../../store';

const IDEAS = ['Finish homework', 'Pack school bag', 'Revise for quiz', 'Read 20 minutes'];
const FILTERS = ['To do', 'Done', 'All'];

// One task: tick it (it pops), star it to move it up, or delete it.
function Task({ todo, onToggle, onStar, onRemove }) {
  const reduce = useReduceMotion();
  const pop = useRef(new Animated.Value(1)).current;
  const was = useRef(todo.done);
  useEffect(() => {
    if (todo.done === was.current) return;
    was.current = todo.done;
    if (reduce) return;
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [todo.done, reduce, pop]);
  return (
    <Appear>
      <Card style={[st.row, { gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderLeftWidth: 4, borderLeftColor: todo.star && !todo.done ? C.bus : C.card }]}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: todo.done }} accessibilityLabel={todo.text} onPress={onToggle}
          style={[st.row, { flex: 1, minHeight: 44, gap: 10 }]}>
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <Ionicons name={todo.done ? 'checkmark-circle' : 'ellipse-outline'} size={28} color={todo.done ? C.good : C.mute} />
          </Animated.View>
          <T style={{ flex: 1, textDecorationLine: todo.done ? 'line-through' : 'none' }} c={todo.done ? C.mute : C.ink}>{todo.text}</T>
        </Pressable>
        {!todo.done && (
          <Pressable accessibilityRole="button" accessibilityLabel={todo.star ? 'Remove star' : 'Mark important'} hitSlop={8} onPress={onStar}>
            <Ionicons name={todo.star ? 'star' : 'star-outline'} size={22} color={todo.star ? C.warn : C.mute} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${todo.text}`} hitSlop={8} onPress={onRemove}>
          <Ionicons name="trash-outline" size={20} color={C.mute} />
        </Pressable>
      </Card>
    </Appear>
  );
}

export default function Todo() {
  const { todos, toggleTodo, addTodo, removeTodo, restoreTodo, starTodo, clearDone, celebrate } = useStore();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState('To do');
  const [deleted, setDeleted] = useState(null);

  useEffect(() => {
    if (!deleted) return;
    const id = setTimeout(() => setDeleted(null), 5000);
    return () => clearTimeout(id);
  }, [deleted]);

  const add = (value) => { if (value.trim()) { addTodo(value.trim()); setText(''); setFilter('To do'); } };
  const toggle = (todo) => {
    toggleTodo(todo.id);
    if (!todo.done && todos.every((t) => t.done || t.id === todo.id)) celebrate('All done!', 'Great work today');
  };
  const done = todos.filter((t) => t.done).length;
  const left = todos.length - done;
  const ideas = IDEAS.filter((i) => !todos.some((t) => t.text === i && !t.done));
  const shown = todos
    .filter((t) => (filter === 'All' ? true : filter === 'Done' ? t.done : !t.done))
    .sort((a, b) => a.done - b.done || !!b.star - !!a.star);

  return (
    <Screen title="To-do" footer={deleted ? (
      <View accessibilityLiveRegion="polite" style={[st.row, { margin: 12, padding: 14, borderRadius: 16, backgroundColor: C.ink }]}>
        <T s={13} c="#fff" style={{ flex: 1 }} numberOfLines={1}>{`Deleted "${deleted.text}"`}</T>
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { restoreTodo(deleted); setDeleted(null); }}>
          <T s={13} w="b" c={C.bus}>Undo</T>
        </Pressable>
      </View>
    ) : null}>
      <Card style={[st.row, { backgroundColor: C.ink, gap: 16 }]}>
        <Ring value={todos.length ? done / todos.length : 0} size={64} width={7} color={C.bus} label={`${done} of ${todos.length} done`}>
          <T s={13} w="b" c="#fff">{`${done}/${todos.length}`}</T>
        </Ring>
        <View style={{ flex: 1 }}>
          <T s={18} w="b" c="#fff">{!todos.length ? 'Start your list' : left ? `${left} to go` : 'All done'}</T>
          <T s={13} c="#C9C9D1">{left ? 'Tick a task when you finish it' : 'Add the next thing below'}</T>
        </View>
      </Card>

      <View style={st.row}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={() => add(text)} maxLength={80} placeholder="Add a task" placeholderTextColor={C.mute}
          style={{ flex: 1, height: 52, borderRadius: 16, backgroundColor: C.card, paddingHorizontal: 16, fontFamily: F.r, fontSize: 15, color: C.ink }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Add task" onPress={() => add(text)}
          style={({ pressed }) => ({ width: 52, height: 52, borderRadius: 16, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
          <Ionicons name="add" size={26} color="#fff" />
        </Pressable>
      </View>
      {!!ideas.length && (
        <View style={st.chips}>
          {ideas.map((i) => (
            <Pressable key={i} accessibilityRole="button" onPress={() => add(i)} style={[st.chip, { backgroundColor: C.soft }]}>
              <T s={12} w="m" c={C.primary}>{`+ ${i}`}</T>
            </Pressable>
          ))}
        </View>
      )}

      <Chips items={FILTERS} value={filter} onChange={setFilter} />
      {shown.map((t) => (
        <Task key={t.id} todo={t} onToggle={() => toggle(t)} onStar={() => starTodo(t.id)} onRemove={() => { removeTodo(t.id); setDeleted(t); }} />
      ))}
      {!shown.length && <Card><T c={C.mute}>{filter === 'Done' ? 'Nothing finished yet.' : 'Nothing here.'}</T></Card>}
      {filter !== 'To do' && done > 0 && (
        <Pressable accessibilityRole="button" onPress={clearDone} style={{ alignSelf: 'center', padding: 8 }}>
          <T s={13} w="m" c={C.bad}>Clear finished</T>
        </Pressable>
      )}
    </Screen>
  );
}
