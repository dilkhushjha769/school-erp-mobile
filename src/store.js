// Shared state so ticking a task on one screen updates the others.
import { createContext, useContext, useState } from 'react';
import { todos as t, assignments as a } from './data';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function Store({ children }) {
  const [todos, setTodos] = useState(t);
  const [assignments, setAssignments] = useState(a);
  const flip = (set) => (id) => set((l) => l.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
  return (
    <Ctx.Provider value={{
      todos, assignments,
      toggleTodo: flip(setTodos),
      toggleAssignment: flip(setAssignments),
      addTodo: (text) => setTodos((l) => [{ id: String(Date.now()), text, done: false }, ...l]),
    }}>{children}</Ctx.Provider>
  );
}
