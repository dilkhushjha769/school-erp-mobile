// Add or edit one student or teacher. Saving a new one makes the login and mails it.
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, Button, Chips, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, Soft, useLoad } from '../../ui/teacher';
import { Field, LoginCard } from '../../ui/adminKit';
import { Scene } from '../../ui/adminArt';
import { ask, say } from '../../ui/pick';
import { office } from '../../adminData';

const NONE = 'None';
const blank = { name: '', dob: '', adm: '', emp_id: '', cls: '', roll: '', parent: '', phone: '', email: '', blood: '', route: '' };

// Typed as DD/MM/YYYY, saved as YYYY-MM-DD.
const typed = (text) => {
  const d = text.replace(/\D/g, '').slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
};
const toIso = (text) => {
  const m = text.match(/^(\d\d)\/(\d\d)\/(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m.map(Number);
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d && y >= 1930 && date <= new Date() ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

export default function Person() {
  const { kind = 'student', id, cls } = useLocalSearchParams();
  const student = kind === 'student';
  const job = useCallback(async () => {
    const [overview, routes, people] = await Promise.all([office.overview(), office.routes(), id ? office.people(kind) : null]);
    return { classes: overview.classes.map((c) => c.cls), routes: routes.map((r) => r.name), old: people?.find((p) => p.id === id) ?? null };
  }, [kind, id]);
  const { data, error, load } = useLoad(job);
  const [form, setForm] = useState({ ...blank, cls: cls ?? '' });
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [filled, setFilled] = useState(false);
  const old = data?.old;

  // Fill the form once; coming back to the screen must not undo typing.
  if (old && !filled) {
    const copy = Object.fromEntries(Object.keys(blank).map((k) => [k, old[k] ?? '']));
    setForm({ ...copy, dob: old.dob ? old.dob.split('-').reverse().join('/') : '' });
    setFilled(true);
  }

  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const dob = toIso(form.dob);
  const ready = form.name.trim() && dob && (!student || form.cls) && !busy;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/admin'));

  const act = async (job) => {
    setBusy(true);
    try { await job(); } catch (e) { say('Not saved', e.message); }
    setBusy(false);
  };
  const save = () => act(async () => {
    const person = { ...form, dob };
    if (id) { await office.update(id, person); back(); }
    else setResult(await office.add(kind, person));
  });
  const resend = async () => {
    const who = student ? 'admission no.' : 'employee ID';
    if (await ask('Reset and email login?', `The login becomes the ${who} and date of birth again.`, 'Send')) act(async () => setResult(await office.sendLogin(id)));
  };
  const remove = async () => {
    if (await ask(`Remove ${old.name}?`, 'They cannot sign in any more. You can restore them later.', 'Remove')) act(async () => { await office.remove(id); back(); });
  };

  const title = id ? (student ? 'Student' : 'Teacher') : `New ${kind}`;
  if (result) {
    return (
      <Screen title={title} back>
        <LoginCard result={result} />
        <Button icon="checkmark" title="Done" onPress={back} />
        {!id && <Soft title="Add another" onPress={() => { setResult(null); setForm({ ...blank, cls: form.cls }); }} />}
      </Screen>
    );
  }
  return (
    <Screen title={title} back>
      <Loading data={data} error={error} onRetry={load} />
      {data && (
        <>
          <Scene name={student ? 'students' : 'teachers'} width={130} />
          <Field label="Name" value={form.name} onChangeText={set('name')} autoCapitalize="words" maxLength={80} />
          <Field label="Date of birth (first password)" placeholder="DD/MM/YYYY" value={form.dob} onChangeText={(t) => set('dob')(typed(t))} keyboardType="number-pad" />
          {form.dob.length === 10 && !dob && <T s={12} c={C.bad}>Check the date</T>}
          {!id && <Field label={student ? 'Admission no. (login ID)' : 'Employee ID (login ID)'} placeholder="Leave empty for the next one"
            value={student ? form.adm : form.emp_id} onChangeText={set(student ? 'adm' : 'emp_id')} autoCapitalize="characters" autoCorrect={false} maxLength={30} />}
          {id && <T s={13} c={C.mute}>{`Login ID: ${old?.adm || old?.emp_id || 'not made yet'}`}</T>}
          <Field label={student ? 'Email (gets the login)' : 'Email'} value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          {(student || !id) && data.classes.length > 0 && (
            <View style={{ gap: 6 }}>
              <T s={12} c={C.mute}>{student ? 'Class' : 'Class teacher of'}</T>
              <Chips items={student ? data.classes : [NONE, ...data.classes]} value={form.cls || (student ? '' : NONE)} onChange={(v) => set('cls')(v === NONE ? '' : v)} />
            </View>
          )}
          {student && !data.classes.length && <Card onPress={() => router.push('/admin/classes')}><T c={C.primary}>Add a class first</T></Card>}
          {student && (
            <>
              <View style={st.row}>
                <Field label="Roll no." value={form.roll} onChangeText={set('roll')} keyboardType="number-pad" style={{ flex: 1 }} maxLength={10} />
                <Field label="Blood group" value={form.blood} onChangeText={set('blood')} autoCapitalize="characters" style={{ flex: 1 }} maxLength={5} />
              </View>
              <Field label="Parent name" value={form.parent} onChangeText={set('parent')} autoCapitalize="words" maxLength={80} />
            </>
          )}
          <Field label="Phone" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" maxLength={20} />
          {student && data.routes.length > 0 && (
            <View style={{ gap: 6 }}>
              <T s={12} c={C.mute}>Bus route</T>
              <Chips items={[NONE, ...data.routes]} value={form.route || NONE} onChange={(v) => set('route')(v === NONE ? '' : v)} />
            </View>
          )}
          <Button icon={id ? 'checkmark' : 'paper-plane'} title={busy ? 'Saving…' : id ? 'Save' : 'Create and email login'} disabled={!ready} onPress={save} />
          {id && old && (
            <View style={st.row}>
              <Soft title="Reset and email login" onPress={resend} disabled={busy} style={{ flex: 1 }} />
              <Soft title="Remove" color={C.bad} onPress={remove} disabled={busy} />
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
