// Shared state so ticking a task on one screen updates the others.
import { createContext, useCallback, useContext, useState } from 'react';
import { Success } from './ui/motion';
import { todos as t, assignments as a, fees as f, leaves as l, tickets as h, notices as n } from './data';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

export function Store({ children }) {
  const [todos, setTodos] = useState(t);
  const [assignments, setAssignments] = useState(a);
  const [fees, setFees] = useState(f);
  const [docs, setDocs] = useState({}); // keyed by document type
  const [leaves, setLeaves] = useState(l);
  const [tickets, setTickets] = useState(h);
  const [notices, setNotices] = useState(n);
  const [success, setSuccess] = useState(null);
  const closeSuccess = useCallback(() => setSuccess(null), []);
  const celebrate = (title, note) => setSuccess({ title, note });
  const notify = (type, title, href) =>
    setNotices((list) => [{ id: `n${Date.now()}`, type, title, href, action: 'View', time: 'Now', read: false }, ...list]);
  const patch = (set, id, change) => set((l) => l.map((x) => (x.id === id ? { ...x, ...change } : x)));
  return (
    <Ctx.Provider value={{
      todos, assignments, fees, docs, leaves, tickets, notices,
      toggleTodo: (id) => setTodos((l) => l.map((x) => (x.id === id ? { ...x, done: !x.done } : x))),
      addTodo: (text) => setTodos((l) => [{ id: String(Date.now()), text, done: false }, ...l]),
      // Replace these with API calls (upload the file, then save the record) so teachers can see them.
      submitAssignment: (id, file) => {
        patch(setAssignments, id, { done: true, file });
        notify('work', `${assignments.find((x) => x.id === id).title} added`, `/assignments?focus=${id}`);
        celebrate('Work added', 'Saved on this phone (demo)');
      },
      undoAssignment: (id) => patch(setAssignments, id, { done: false, file: undefined }),
      updateFee: (id, change) => {
        patch(setFees, id, change);
        const paid = change.status === 'Paid';
        notify('fee', paid ? 'Demo payment marked paid' : 'Fee receipt added', `/fees?focus=${id}`);
        celebrate(paid ? 'Payment successful' : 'Receipt added', paid ? 'Demo only, no money moved' : 'Saved on this phone (demo)');
      },
      saveDoc: (key, file) => {
        setDocs((d) => ({ ...d, [key]: file }));
        celebrate('Document added', 'Saved on this phone (demo)');
      },
      removeDoc: (key) => setDocs(({ [key]: _, ...rest }) => rest),
      addLeave: (leave) => {
        const id = `l${Date.now()}`;
        setLeaves((list) => [{ ...leave, id, status: 'Waiting' }, ...list]);
        notify('leave', 'Leave request added', `/leave?focus=${id}`);
        celebrate('Request added', 'Saved on this phone (demo)');
      },
      addTicket: (ticket) => {
        const id = `h${Date.now()}`;
        setTickets((list) => [{ ...ticket, id, status: 'Sent' }, ...list]);
        notify('help', `${ticket.kind} added`, `/help?focus=${id}`);
        celebrate(`${ticket.kind} added`, 'Saved on this phone (demo)');
      },
      readNotice: (id) => patch(setNotices, id, { read: true }),
      readAll: () => setNotices((list) => list.map((x) => ({ ...x, read: true }))),
    }}>
      {children}
      {success && <Success {...success} onDone={closeSuccess} />}
    </Ctx.Provider>
  );
}
