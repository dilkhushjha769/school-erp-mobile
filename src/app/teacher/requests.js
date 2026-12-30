import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, Card, T, Chips, Status, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { ask, say } from '../../ui/pick';
import { useLoad, Loading, Empty, Soft, niceDay } from '../../ui/teacher';
import { busData } from '../../busData';
import { staff } from '../../staff';
import { useStore } from '../../store';

const GRADES = ['A+', 'A', 'B', 'C', 'D'];
const DOCS = { id: 'ID card', birth: 'Birth certificate', photo: 'Photo', medical: 'Medical', address: 'Address proof' };

async function open(kind, id, key = 'file') {
  try {
    const url = await staff.file(kind, id, key);
    if (url) await Linking.openURL(url);
    else say('Demo', 'Files open when the school server is connected.');
  } catch (e) { say('Could not open', e.message); }
}

const Item = ({ title, sub, status, children }) => (
  <Card style={{ gap: 10 }}>
    <View style={st.row}>
      <View style={{ flex: 1 }}>
        <T w="m">{title}</T>
        <T s={12} c={C.mute}>{sub}</T>
      </View>
      {status && <Status value={status} />}
    </View>
    {children}
  </Card>
);

const Two = ({ children }) => <View style={{ flexDirection: 'row', gap: 8 }}>{children}</View>;
const half = { flex: 1 };

export default function Requests() {
  const { role } = useStore();
  const { tab: first } = useLocalSearchParams();
  const [tab, setTab] = useState(first ?? 'leaves');
  const [regrade, setRegrade] = useState(null);
  const { data, error, busy, load, run } = useLoad(staff.inbox);

  // [key, label, how many wait for an answer]
  const trips = useLoad(busData.all);
  const tabs = [
    ['leaves', 'Leave', data?.leaves.filter((x) => x.status === 'Waiting').length],
    ['submissions', 'Work', data?.submissions.filter((x) => !x.grade).length],
    ['tickets', 'Messages', data?.tickets.filter((x) => x.status === 'Sent').length],
    ['documents', 'Documents'],
    ['bus', 'Bus', trips.data?.length],
    ...(role === 'admin' ? [['receipts', 'Fees', data?.receipts?.length]] : []),
  ];
  const labels = tabs.map(([, label, n]) => (n ? `${label} ${n}` : label));

  const sure = async (title, message, yes, action) => { if (await ask(title, message, yes)) run(action); };
  const list = (tab === 'bus' ? trips.data : data?.[tab]) ?? [];

  return (
    <Screen title="Requests" back>
      <Chips items={labels} value={labels[tabs.findIndex(([k]) => k === tab)]} onChange={(l) => setTab(tabs[labels.indexOf(l)][0])} />
      <Loading data={data} error={error} onRetry={load} />

      {tab === 'leaves' && list.map((l) => (
        <Item key={l.id} title={[l.student, l.cls].filter(Boolean).join(' · ')} status={l.status}
          sub={`${l.reason} · ${l.from_date === l.to_date ? niceDay(l.from_date) : `${niceDay(l.from_date)} to ${niceDay(l.to_date)}`}`}>
          {l.file_name && <Soft title={`Open ${l.file_name}`} onPress={() => open('leave', l.id)} />}
          {l.status === 'Waiting' && (
            <Two>
              <Soft style={half} color={C.bad} title="Reject" disabled={busy}
                onPress={() => sure('Reject leave?', `${l.student} will be told.`, 'Reject', () => staff.decideLeave(l.id, 'Rejected'))} />
              <Soft style={half} color={C.good} title="Approve" disabled={busy} onPress={() => run(() => staff.decideLeave(l.id, 'Approved'))} />
            </Two>
          )}
        </Item>
      ))}

      {tab === 'bus' && <Loading data={trips.data} error={trips.error} onRetry={trips.load} />}
      {tab === 'bus' && list.map((b) => (
        <Item key={`${b.student_id}|${b.on_date}|${b.trip}`} title={[b.student, b.cls].filter(Boolean).join(' · ')}
          sub={[`Not riding ${niceDay(b.on_date)}, ${b.trip}`, b.route].filter(Boolean).join(' · ')} />
      ))}

      {tab === 'submissions' && list.map((w) => {
        const key = `${w.student_id}|${w.assignment_key}`;
        return (
          <Item key={key} title={w.student} sub={w.title}>
            <Soft title={`Open ${w.name}`} onPress={() => open('work', w.student_id, w.assignment_key)} />
            {w.grade && regrade !== key ? (
              <Soft title={`Grade ${w.grade} · change`} color={C.good} onPress={() => setRegrade(key)} />
            ) : (
              <Two>
                {GRADES.map((g) => (
                  <Soft key={g} style={half} title={g} disabled={busy}
                    onPress={async () => { if (await run(() => staff.gradeWork(w.student_id, w.assignment_key, g))) setRegrade(null); }} />
                ))}
              </Two>
            )}
          </Item>
        );
      })}

      {tab === 'tickets' && list.map((t) => (
        <Item key={t.id} title={t.student} status={t.status} sub={[t.kind, t.topic, t.mood].filter(Boolean).join(' · ')}>
          {!!t.text && <T s={14}>{t.text}</T>}
          {t.file_name && <Soft title={`Open ${t.file_name}`} onPress={() => open('ticket', t.id)} />}
          {t.status === 'Sent' && <Soft color={C.good} title="Mark solved" disabled={busy} onPress={() => run(() => staff.solveTicket(t.id))} />}
        </Item>
      ))}

      {tab === 'documents' && list.map((d) => (
        <Item key={`${d.student_id}|${d.kind}`} title={d.student} sub={DOCS[d.kind] ?? d.kind}>
          <Soft title={`Open ${d.name}`} onPress={() => open('document', d.student_id, d.kind)} />
        </Item>
      ))}

      {tab === 'receipts' && list.map((f) => (
        <Item key={f.id} title={f.student} status="Checking" sub={`${f.title} · ₹${f.amount.toLocaleString('en-IN')}`}>
          <Soft title={`Open ${f.receipt_name}`} onPress={() => open('receipt', f.id)} />
          <Two>
            <Soft style={half} color={C.bad} title="Not accepted" disabled={busy}
              onPress={() => sure('Reject receipt?', 'The fee goes back to due.', 'Reject', () => staff.verifyFee(f.id, 'Due'))} />
            <Soft style={half} color={C.good} title="Mark paid" disabled={busy}
              onPress={() => sure('Mark paid?', `${f.student}, ${f.title}`, 'Mark paid', () => staff.verifyFee(f.id, 'Paid'))} />
          </Two>
        </Item>
      ))}

      {data && !list.length && <Empty text="Nothing here yet." />}
    </Screen>
  );
}
