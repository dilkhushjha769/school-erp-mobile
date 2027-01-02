// All school money on one screen. Admin and finance logins only.
import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, st } from '../../ui/kit';
import { Loading, Soft, useLoad, niceDay } from '../../ui/teacher';
import { Appear } from '../../ui/motion';
import { Wallet, AllClear, Amount, Bars, Donut, rupees, short } from '../../ui/financeArt';
import { PaySheet, ExpenseSheet, CategorySheet, FeeSheet, StaffSheet, SchoolSheet } from '../../ui/financeSheets';
import { ask, say } from '../../ui/pick';
import { MONTHS, dayIso } from '../../ui/dates';
import { staff, today } from '../../staff';
import { live } from '../../api';
import { useStore } from '../../store';
import { C } from '../../ui/theme';

const TABS = [['home', 'Overview', 'pie-chart'], ['students', 'Students', 'school'], ['staff', 'Staff', 'people'], ['expenses', 'Expenses', 'receipt']];
const shift = (month, by) => {
  const [y, m] = month.split('-').map(Number);
  return dayIso(new Date(y, m - 1 + by, 1)).slice(0, 7);
};
const shortMonth = (m) => MONTHS[Number(m.slice(5)) - 1].slice(0, 3);
const initials = (name) => name.split(' ').map((w) => w[0]).slice(0, 2).join('');

const Face = ({ name }) => (
  <View style={s.face}><T s={13} w="b" c={C.primary}>{initials(name)}</T></View>
);

const Round = ({ icon, label, onPress, color = C.primary, bg = C.soft }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [s.round, { backgroundColor: bg }, pressed && { opacity: 0.6 }]}>
    <Ionicons name={icon} size={18} color={color} />
  </Pressable>
);

const Stat = ({ icon, color, label, value, onPress }) => (
  <Card style={{ flex: 1, gap: 6, padding: 14 }} onPress={onPress}>
    <Ionicons name={icon} size={20} color={color} />
    <Amount value={value} format={short} s={19} w="b" />
    <T s={11} c={C.mute}>{label}</T>
  </Card>
);

// One line of the ledger. Tapping it offers to undo a wrong entry.
const Entry = ({ p, onPress }) => {
  const [icon, color] = p.kind === 'fee' ? ['arrow-down', C.good] : p.kind === 'salary' ? ['person', C.primary] : [p.icon ?? 'receipt', p.color ?? C.warn];
  return (
    <Card style={st.row} onPress={onPress}>
      <View style={[s.face, { backgroundColor: `${color}1A` }]}><Ionicons name={icon} size={18} color={color} /></View>
      <View style={{ flex: 1 }}>
        <T s={14} w="m" numberOfLines={1}>{p.party || p.category || p.title}</T>
        <T s={11} c={C.mute} numberOfLines={1}>{[niceDay(p.paid_on), p.method, p.party ? p.title : p.category && p.title].filter(Boolean).join(' · ')}</T>
      </View>
      <T s={14} w="b" c={p.kind === 'fee' ? C.good : C.ink}>{`${p.kind === 'fee' ? '+' : '−'}${rupees(p.amount)}`}</T>
    </Card>
  );
};

export default function Finance() {
  const { role, celebrate, logout, setDemoRole } = useStore();
  const now = dayIso(today()).slice(0, 7);
  const [month, setMonth] = useState(now);
  const [tab, setTab] = useState('home');
  const [sheet, setSheet] = useState(null); // { type, ... }
  const [cls, setCls] = useState(null);
  const job = useCallback(async () => ({ ...(await staff.finance(month)), month }), [month]);
  const { data, error, busy, load, run } = useLoad(job);

  if (role !== 'admin' && role !== 'finance') return <Redirect href="/teacher" />;
  // A finance login has only this screen, so it signs out from here.
  const only = role === 'finance';
  const signOut = async () => {
    if (await ask('Sign out?', 'You will need the password to come back.', 'Sign out')) await (live ? logout() : setDemoRole('student'));
  };
  const openReceipt = async (id) => {
    try {
      const url = await staff.feeReceipt(id);
      if (url) await Linking.openURL(url); else say('Demo', 'Receipts open with the school server.');
    } catch (e) { say('Not opened', e.message); }
  };
  const reject = async (d) => {
    if (await ask('Reject receipt?', `${d.student}, ${d.title}. The fee goes back to due.`, 'Reject')) run(() => staff.rejectReceipt(d.id));
  };

  const close = () => setSheet(null);
  // Save, close the sheet, and show the tick when money moved.
  const save = async (action, done, note) => {
    if (busy) return;
    if (await run(action)) { close(); if (done) celebrate(done, note); }
  };
  const undo = async (p) => {
    if (await ask('Undo this entry?', `${p.party || p.category || p.title}, ${rupees(p.amount)}. No money is returned by this.`, 'Undo')) run(() => staff.undoPayment(p.id));
  };

  const ready = data?.month === month ? data : null;
  const owed = ready ? ready.dues.reduce((a, d) => a + d.amount, 0) : 0;
  const unpaid = ready ? ready.staff.filter((p) => !p.paid_on) : [];
  const spent = ready ? ready.salaries + ready.expenses : 0;
  const classes = [...new Set((ready?.dues ?? []).map((d) => d.cls))].sort();
  const dues = (ready?.dues ?? []).filter((d) => !cls || !classes.includes(cls) || d.cls === cls);

  const add = tab === 'students' ? ['New fee', () => setSheet({ type: 'fee' })] : tab === 'staff' ? null : ['New expense', () => setSheet({ type: 'expense' })];

  return (
    <Screen title="Finance" back={!only}
      right={(
        <>
          <Round icon="qr-code" label="School UPI settings" onPress={() => ready && setSheet({ type: 'school' })} />
          {only && <Round icon="log-out" label="Sign out" onPress={signOut} />}
        </>
      )}
      footer={ready && (
        <View style={s.bar}>
          {TABS.map(([id, label, icon]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)} style={s.tab}>
              <View style={[s.tabIcon, tab === id && { backgroundColor: C.soft }]}><Ionicons name={tab === id ? icon : `${icon}-outline`} size={21} color={tab === id ? C.primary : C.mute} /></View>
              <T s={11} w="m" c={tab === id ? C.primary : C.mute}>{label}</T>
            </Pressable>
          ))}
        </View>
      )}>
      <View style={s.months}>
        <Round icon="chevron-back" label="Previous month" bg={C.card} onPress={() => setMonth(shift(month, -1))} />
        <T w="m" style={{ minWidth: 130, textAlign: 'center' }}>{`${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`}</T>
        <Round icon="chevron-forward" label="Next month" bg={C.card} color={month < now ? C.primary : C.line} onPress={() => month < now && setMonth(shift(month, 1))} />
      </View>
      <Loading data={ready} error={error} onRetry={load} />

      {ready && (
        <Appear key={tab} style={{ gap: 12 }}>
          {tab === 'home' && (
            <>
              <Card style={s.hero}>
                <View style={{ flex: 1, gap: 4 }}>
                  <T s={12} c="#C5CAE8">{ready.income >= spent ? 'Saved this month' : 'Short this month'}</T>
                  <Amount value={Math.abs(ready.income - spent)} s={30} w="b" c="#fff" />
                </View>
                <Wallet width={104} />
              </Card>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Stat icon="arrow-down-circle" color={C.good} label="Received" value={ready.income} />
                <Stat icon="people-circle" color={C.primary} label="Salaries" value={ready.salaries} onPress={() => setTab('staff')} />
                <Stat icon="arrow-up-circle" color={C.warn} label="Expenses" value={ready.expenses} onPress={() => setTab('expenses')} />
              </View>
              <Card style={{ gap: 14 }}>
                <Bars data={ready.trend} value={month} onChange={setMonth} label={shortMonth} />
                <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18 }}>
                  {[['In', C.primary, ready.income], ['Out', C.bus, spent]].map(([label, color, n]) => (
                    <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
                      <T s={12} c={C.mute}>{`${label} ${rupees(n)}`}</T>
                    </View>
                  ))}
                </View>
              </Card>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Stat icon="school" color={C.bad} label="Students to pay" value={owed} onPress={() => setTab('students')} />
                <Stat icon="time" color={C.bad} label="Staff to be paid" value={unpaid.reduce((a, p) => a + p.net, 0)} onPress={() => setTab('staff')} />
              </View>
              {ready.recent.slice(0, 8).map((p) => <Entry key={p.id} p={p} onPress={() => undo(p)} />)}
            </>
          )}

          {tab === 'students' && (
            <>
              <Card style={{ gap: 2, alignItems: 'center' }}>
                <Amount value={owed} s={30} w="b" />
                <T s={12} c={C.mute}>{`to collect · ${ready.dues.length} fees`}</T>
              </Card>
              {classes.length > 1 && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[null, ...classes].map((c) => (
                    <Pressable key={c ?? 'all'} accessibilityState={{ selected: cls === c }} onPress={() => setCls(c)} style={[st.chip, cls === c && { backgroundColor: C.ink }]}>
                      <T s={13} w="m" c={cls === c ? '#fff' : C.mute}>{c ?? 'All'}</T>
                    </Pressable>
                  ))}
                </View>
              )}
              {!dues.length && <AllClear text="Every fee is paid" />}
              {dues.map((d) => {
                const late = d.due_on < dayIso(today());
                return (
                  <Card key={d.id} style={st.row}>
                    <Face name={d.student} />
                    <View style={{ flex: 1 }}>
                      <T s={14} w="m" numberOfLines={1}>{d.student}</T>
                      <T s={11} c={late ? C.bad : C.mute} numberOfLines={1}>{`${d.title} · ${d.status === 'Checking' ? 'Receipt sent' : `${late ? 'Late, ' : ''}${niceDay(d.due_on)}`}`}</T>
                      <T s={14} w="b">{rupees(d.amount)}</T>
                    </View>
                    {d.status === 'Checking' && (
                      <>
                        <Round icon="eye" label={`See receipt of ${d.student}`} onPress={() => openReceipt(d.id)} />
                        <Round icon="close" label={`Reject receipt of ${d.student}`} color={C.bad} bg="#FCE5E3" onPress={() => reject(d)} />
                      </>
                    )}
                    {d.status === 'Due' && <Round icon="notifications" label={`Remind ${d.student}`} onPress={() => save(() => staff.remindFee(d.id), 'Reminder sent', d.student)} />}
                    <Soft title="Collect" onPress={() => setSheet({ type: 'collect', due: d })} />
                  </Card>
                );
              })}
            </>
          )}

          {tab === 'staff' && (
            <>
              <Card style={{ gap: 2, alignItems: 'center' }}>
                <Amount value={unpaid.reduce((a, p) => a + p.net, 0)} s={30} w="b" />
                <T s={12} c={C.mute}>{`to pay · ${unpaid.length} of ${ready.staff.length} staff`}</T>
              </Card>
              {!ready.staff.length && <Card><T c={C.mute}>No teachers added yet.</T></Card>}
              {ready.staff.map((p) => (
                <Card key={p.id} style={st.row}>
                  <Face name={p.name} />
                  <View style={{ flex: 1 }}>
                    <T s={14} w="m" numberOfLines={1}>{p.name}</T>
                    <T s={14} w="b">{p.net ? rupees(p.net) : 'No salary set'}</T>
                  </View>
                  <Round icon="create" label={`Edit ${p.name}`} onPress={() => setSheet({ type: 'staff', person: p })} />
                  {p.paid_on
                    ? <View style={s.paid}><Ionicons name="checkmark-circle" size={18} color={C.good} /><T s={12} w="m" c={C.good}>{niceDay(p.paid_on)}</T></View>
                    : <Soft title="Pay" disabled={!p.net} onPress={() => setSheet({ type: 'salary', person: p })} />}
                </Card>
              ))}
            </>
          )}

          {tab === 'expenses' && (
            <>
              <Card style={{ alignItems: 'center' }}>
                <Donut parts={ready.categories.map((c) => ({ value: c.spent, color: c.color }))}>
                  <Amount value={ready.expenses} format={short} s={22} w="b" />
                  <T s={11} c={C.mute}>spent</T>
                </Donut>
              </Card>
              <View style={s.grid}>
                {ready.categories.map((c) => (
                  <Pressable key={c.id} accessibilityRole="button" accessibilityHint="Press to add an expense, hold to remove the category"
                    onPress={() => setSheet({ type: 'expense', category: c.id })}
                    onLongPress={async () => { if (await ask(`Remove ${c.name}?`, 'Old expenses stay in the records.', 'Remove')) run(() => staff.removeCategory(c.id)); }}
                    style={({ pressed }) => [s.tile, pressed && { opacity: 0.6 }]}>
                    <View style={[s.face, { backgroundColor: `${c.color}1A` }]}><Ionicons name={c.icon} size={20} color={c.color} /></View>
                    <T s={12} c={C.mute} numberOfLines={1}>{c.name}</T>
                    <T s={16} w="b">{rupees(c.spent)}</T>
                  </Pressable>
                ))}
                <Pressable accessibilityRole="button" onPress={() => setSheet({ type: 'category' })} style={[s.tile, s.newTile]}>
                  <Ionicons name="add-circle" size={32} color={C.primary} />
                  <T s={12} w="m" c={C.primary}>Category</T>
                </Pressable>
              </View>
              {ready.recent.filter((p) => p.kind === 'expense').map((p) => <Entry key={p.id} p={p} onPress={() => undo(p)} />)}
            </>
          )}

          {add && <Soft title={`+ ${add[0]}`} onPress={add[1]} />}
        </Appear>
      )}

      {sheet?.type === 'collect' && (
        <PaySheet collect name={sheet.due.student} note={sheet.due.title} amount={sheet.due.amount} onClose={close}
          upi={ready?.school.upi_id ? { id: ready.school.upi_id, name: ready.school.name } : ''}
          save={(pay) => save(() => staff.collectFee(sheet.due.id, pay), 'Fee received', `${sheet.due.student} · ${rupees(sheet.due.amount)}`)} />
      )}
      {sheet?.type === 'salary' && (
        <PaySheet name={sheet.person.name} note={`Salary ${shortMonth(month)}`} amount={sheet.person.net} upi={sheet.person.upi_id} onClose={close}
          save={(pay) => save(() => staff.payStaff(sheet.person.id, { ...pay, month }), 'Salary paid', `${sheet.person.name} · ${rupees(sheet.person.net)}`)} />
      )}
      {sheet?.type === 'expense' && (
        <ExpenseSheet categories={data.categories} chosen={sheet.category} onClose={close}
          // Expenses are dated today, so show this month after saving.
          save={async (e) => { await save(() => staff.addExpense(e), 'Expense saved', rupees(e.amount)); setMonth(now); }} />
      )}
      {sheet?.type === 'category' && <CategorySheet onClose={close} save={(c) => save(() => staff.addCategory(c))} />}
      {sheet?.type === 'fee' && <FeeSheet classes={data.classes} students={data.students} onClose={close} save={(f) => save(() => staff.addFee(f), 'Fee added', f.title)} />}
      {sheet?.type === 'staff' && <StaffSheet person={sheet.person} onClose={close} save={(p) => save(() => staff.setStaffPay(sheet.person.id, p))} />}
      {sheet?.type === 'school' && <SchoolSheet school={data.school} onClose={close} save={(x) => save(() => staff.saveSchool(x))} />}
    </Screen>
  );
}

const s = StyleSheet.create({
  months: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  hero: { backgroundColor: C.ink, flexDirection: 'row', alignItems: 'center', paddingVertical: 20 },
  face: { width: 42, height: 42, borderRadius: 15, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  round: { width: 36, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  paid: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 64 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '48%', flexGrow: 1, backgroundColor: C.card, borderRadius: 20, padding: 14, gap: 6 },
  newTile: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: C.line, backgroundColor: 'transparent' },
  bar: { flexDirection: 'row', backgroundColor: C.card, borderTopWidth: 1, borderColor: C.line, paddingVertical: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  tabIcon: { width: 52, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
