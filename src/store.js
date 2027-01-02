// Shared state. Demo mode keeps it in memory; live mode saves through the Rust API and reloads.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, View } from 'react-native';
import * as data from './data';
import { api, keep, live, onSignOut, restore, signIn, signOut } from './api';
import { Success } from './ui/motion';
import { say } from './ui/pick';
import { notifyLocal, registerForPush } from './ui/push';
import { C } from './ui/theme';
import { T, Button } from './ui/kit';
import Login from './ui/Login';
import NewPassword from './ui/NewPassword';

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const today = () => new Date().toDateString();
const shortDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

// Server rows -> the shapes the screens use.
const fromServer = (s) => ({
  role: 'student',
  attendance: s.attendance ?? {},
  profile: s.profile,
  fees: s.fees,
  docs: s.docs,
  leaves: s.leaves.map((l) => ({ ...l, label: l.from_date === l.to_date ? shortDate(l.from_date) : `${shortDate(l.from_date)} to ${shortDate(l.to_date)}` })),
  tickets: s.tickets,
  notices: s.notices.map((n) => ({ ...n, time: new Date(n.created_at).toDateString() === today() ? 'Today' : shortDate(n.created_at) })),
  classes: s.classes ?? [],
  classmates: s.classmates ?? [],
  timetable: s.timetable ?? [],
  quizzes: (s.quizzes ?? []).map((q) => ({ ...q, date: shortDate(q.held_on), score: q.score ?? undefined })),
  // Before migration 0003 the server sends no homework, so the sample list stays.
  assignments: (s.homework?.map((h) => ({ ...h, due: new Date(h.due_on).toDateString() === today() ? 'Today' : shortDate(h.due_on) })) ?? data.assignments).map((a) => {
    const w = s.submissions[a.id];
    return { ...a, done: !!w, file: w ?? undefined, grade: w?.grade ?? undefined };
  }),
});

const demo = () => ({
  role: 'student',
  attendance: Object.fromEntries(Object.entries(data.attendance).map(([d, v]) => [`2026-12-${d.padStart(2, '0')}`, v])),
  profile: data.student, fees: data.fees, docs: {}, leaves: data.leaves,
  tickets: data.tickets, notices: data.notices, assignments: data.assignments,
  classes: data.classes.map((c) => ({ ...c, room: c.id === 'sci' ? 'Lab 1' : c.id === 'comp' ? 'Lab 2' : 'Room 12' })), quizzes: data.quizzes, classmates: data.classmates,
});
const empty = () => ({ role: 'student', attendance: {}, profile: null, fees: [], docs: {}, leaves: [], tickets: [], notices: [], assignments: [], classes: [], quizzes: [], classmates: [], timetable: [] });

export function Store({ children }) {
  const [todos, setTodos] = useState(data.todos);
  const loaded = useRef(false); // do not save the list before the saved one is read
  const [school, setSchool] = useState(live ? empty : demo);
  const [auth, setAuth] = useState(live ? 'checking' : 'in');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState(null);
  const closeSuccess = useCallback(() => setSuccess(null), []);
  const version = useRef(0); // ignore answers that arrive after sign out
  const seen = useRef(null); // notice ids already on this phone
  const pushToken = useRef(null);
  const last = useRef(''); // last server answer, to skip redraws when nothing changed
  const who = useRef(null); // { name, role, cls } of the signed-in person

  useEffect(() => { keep.get('todos').then((l) => { if (l) setTodos(l); loaded.current = true; }); }, []);
  useEffect(() => { if (loaded.current) keep.set('todos', todos); }, [todos]);

  const reload = useCallback(async () => {
    if (!live) return;
    const v = version.current;
    try {
      // Servers from before the teacher panel have no /me; they only serve students.
      // Staff details are read each time, so a new photo or phone number shows at once.
      if (who.current?.role !== 'student' || who.current.must_change) who.current = await api.me().catch((e) => { if (e.status === 404) return { role: 'student' }; throw e; });
      if (v !== version.current) return;
      // A first password opens nothing but the screen that replaces it.
      if (who.current.role !== 'student' || who.current.must_change) {
        const me = who.current;
        setSchool((old) => {
          if (old.role !== me.role) return { ...empty(), role: me.role, profile: me };
          // The photo link is re-signed every time; keep the old one while the photo is the same.
          const next = me.photo_key && me.photo_key === old.profile?.photo_key ? { ...me, photo: old.profile.photo } : me;
          return JSON.stringify(next) === JSON.stringify(old.profile) ? old : { ...old, profile: next };
        });
        // Teachers have no notice list, so new lecture and exam news is raised on the phone when there is no push.
        if (me.role === 'teacher' && !me.must_change && !pushToken.current) {
          const { news = [] } = await api.duties().catch(() => ({}));
          if (v !== version.current) return;
          if (seen.current) news.filter((n) => !seen.current.has(n.id)).forEach((n) => notifyLocal(n.title, n.href));
          seen.current = new Set(news.map((n) => n.id));
        }
        return setError(null);
      }
      const raw = await api.state();
      if (v !== version.current) return;
      // The photo link is re-signed every time, so it is left out of the comparison.
      const same = JSON.stringify({ ...raw, profile: { ...raw.profile, photo: undefined } });
      if (same === last.current) return setError(null);
      last.current = same;
      const next = fromServer(raw);
      // Without remote push, raise a phone notification for anything new.
      if (seen.current && !pushToken.current) {
        next.notices.filter((n) => !n.read && !seen.current.has(n.id)).forEach((n) => notifyLocal(n.title, n.href));
      }
      seen.current = new Set(next.notices.map((n) => n.id));
      // Keep the same photo link while the photo is unchanged, so it is not downloaded again.
      setSchool((old) => {
        if (next.profile.photo_key && old.profile?.photo_key === next.profile.photo_key) next.profile.photo = old.profile.photo;
        return next;
      });
      setError(null);
    } catch (e) {
      if (v === version.current) setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (!live) return;
    onSignOut(() => { version.current += 1; seen.current = null; pushToken.current = null; last.current = ''; who.current = null; setTodos([]); setSchool(empty()); setError(null); setSuccess(null); setAuth('out'); });
    restore().then((ok) => { setAuth(ok ? 'in' : 'out'); if (ok) reload(); })
      .catch(() => { setAuth('in'); setError('No internet connection'); });
    const sub = AppState.addEventListener('change', (state) => state === 'active' && reload());
    return () => sub.remove();
  }, [reload]);

  const ready = auth === 'in' && !!school.profile && !school.profile.must_change;
  useEffect(() => {
    if (!ready) return;
    registerForPush().then((token) => {
      if (live && token) api.savePushToken(token).then(() => { pushToken.current = token; }).catch(() => {});
    });
    if (!live) return;
    // Check for news every 30 seconds while the app is open.
    const id = setInterval(() => AppState.currentState === 'active' && reload(), 30_000);
    return () => clearInterval(id);
  }, [ready, reload]);

  const celebrate = (title, note) => setSuccess({ title, note });

  // Demo: change memory. Live: call the API, then reload what the server saved.
  // Resolves false on failure so screens keep what the student typed.
  const act = async (local, remote, done, demoNote = 'Saved on this phone (demo)', liveNote = 'Sent to school') => {
    if (live) {
      setBusy(true);
      try { await remote(); await reload(); }
      catch (e) { say('Not sent', e.message); return false; }
      finally { setBusy(false); }
    } else local();
    if (done) celebrate(done, live ? liveNote : demoNote);
    return true;
  };

  const set = (key, fn) => setSchool((s) => ({ ...s, [key]: fn(s[key]) }));
  const patch = (key, id, change) => set(key, (l) => l.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const notify = (type, title, href) => {
    set('notices', (l) => [{ id: `n${Date.now()}`, type, title, href, action: 'View', time: 'Now', read: false }, ...l]);
    notifyLocal(title, href);
  };

  const actions = {
    saveStaffPhone: (phone) => act(() => set('profile', (p) => ({ ...p, staffPhone: phone })), () => api.saveStaffContact(phone), 'Phone saved', 'Saved on this phone (demo)', 'Updated in school records'),
    // Phone and blood group only; the server enforces the same.
    saveContact: (contact) => act(() => set('profile', (p) => ({ ...p, ...contact })), () => api.saveContact(contact), 'Details saved', 'Saved on this phone (demo)', 'Updated in school records'),
    savePhoto: (file) => act(() => set('profile', (p) => ({ ...p, photo: file.uri })), () => api.savePhoto(file), 'Photo updated'),
    removePhoto: () => act(() => set('profile', (p) => ({ ...p, photo: undefined })), () => api.removePhoto()),
    logout: async () => {
      // Stop pushes to this phone before the session goes.
      if (pushToken.current) await api.removePushToken(pushToken.current).catch(() => {});
      await signOut();
    },
    celebrate,
    // Demo only: try the teacher panel without a server.
    setDemoRole: (role) => { if (!live) set('role', () => role); },
    demoMark: (date, status) => { if (!live) set('attendance', (a) => ({ ...a, [date]: status })); },
    removeTodo: (id) => setTodos((l) => l.filter((x) => x.id !== id)),
    restoreTodo: (todo) => setTodos((l) => [todo, ...l]),
    starTodo: (id) => setTodos((l) => l.map((x) => (x.id === id ? { ...x, star: !x.star } : x))),
    clearDone: () => setTodos((l) => l.filter((x) => !x.done)),
    toggleTodo: (id) => setTodos((l) => l.map((x) => (x.id === id ? { ...x, done: !x.done } : x))),
    addTodo: (text) => setTodos((l) => [{ id: String(Date.now()), text: text.slice(0, 80), done: false }, ...l].slice(0, 30)),
    submitAssignment: (id, file) => act(() => {
      patch('assignments', id, { done: true, file });
      notify('work', `${school.assignments.find((x) => x.id === id).title} added`, `/assignments?focus=${id}`);
    }, () => api.submitWork(id, file), 'Work added'),
    undoAssignment: (id) => act(() => patch('assignments', id, { done: false, file: undefined }), () => api.undoWork(id)),
    // Demo only: a real payment must be confirmed by a gateway on the server.
    payDemo: (id, method) => {
      if (live) return;
      patch('fees', id, { status: 'Paid', date: `Demo, ${method}` });
      notify('fee', 'Demo payment marked paid', `/fees?focus=${id}`);
      celebrate('Payment successful', 'Demo only, no money moved');
    },
    addReceipt: (id, file) => act(() => {
      patch('fees', id, { status: 'Checking', receipt: file });
      notify('fee', 'Fee receipt added', `/fees?focus=${id}`);
    }, () => api.addReceipt(id, file), 'Receipt added'),
    saveDoc: (key, file) => act(() => set('docs', (d) => ({ ...d, [key]: file })), () => api.saveDoc(key, file), 'Document added'),
    removeDoc: (key) => act(() => set('docs', ({ [key]: _, ...rest }) => rest), () => api.removeDoc(key)),
    addLeave: (leave) => act(() => {
      const id = `l${Date.now()}`;
      set('leaves', (l) => [{ ...leave, id, status: 'Waiting' }, ...l]);
      notify('leave', 'Leave request added', `/leave?focus=${id}`);
    }, () => api.addLeave({ ...leave, from: `2026-12-${String(leave.from).padStart(2, '0')}`, to: `2026-12-${String(leave.to).padStart(2, '0')}` }), 'Request added'),
    addTicket: (ticket) => act(() => {
      const id = `h${Date.now()}`;
      set('tickets', (l) => [{ ...ticket, id, status: 'Sent' }, ...l]);
      notify('help', `${ticket.kind} added`, `/help?focus=${id}`);
    }, () => api.addTicket(ticket), `${ticket.kind} added`),
    readNotice: (id) => { patch('notices', id, { read: true }); if (live) api.readNotice(id).catch(() => {}); },
    readAll: () => { set('notices', (l) => l.map((x) => ({ ...x, read: true }))); if (live) api.readAll().catch(() => {}); },
    reload,
    // Changing the password can end the old session, so sign in again with the new one.
    passwordChanged: async (password) => {
      const me = who.current;
      await api.setPassword(password);
      await signIn(me.email, password).catch(() => {});
      who.current = null;
      last.current = '';
      setSchool(empty());
      await reload();
    },
  };

  // Screens redraw only when their data changes, not when a spinner or tick appears.
  const value = useMemo(() => ({ todos, ...school, ...actions }), [todos, school, reload]);

  const loading = auth === 'checking' || (auth === 'in' && !school.profile);
  return (
    <Ctx.Provider value={value}>
      {auth === 'out' ? <Login onSignedIn={() => { setAuth('in'); reload(); }} /> : loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32, backgroundColor: C.bg }}>
          {error ? (
            <>
              <T w="m" style={{ textAlign: 'center' }}>{error}</T>
              <View style={{ alignSelf: 'stretch', gap: 10 }}>
                <Button title="Try again" onPress={() => { setError(null); reload(); }} />
                <Button title="Sign out" onPress={signOut} />
              </View>
            </>
          ) : <ActivityIndicator size="large" color={C.primary} />}
        </View>
      ) : school.profile.must_change ? <NewPassword onSave={actions.passwordChanged} onSignOut={signOut} /> : children}
      {busy && (
        <View accessibilityLabel="Sending" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.8)' }}>
          <ActivityIndicator size="large" color={C.primary} />
        </View>
      )}
      {success && <Success {...success} onDone={closeSuccess} />}
    </Ctx.Provider>
  );
}
