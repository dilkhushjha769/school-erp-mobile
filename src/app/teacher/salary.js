import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Section, Button, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, Empty, Soft, input, useLoad, niceDay } from '../../ui/teacher';
import { money, net, monthName, validUpi } from '../../ui/salary';
import { staff } from '../../staff';
import { useStore } from '../../store';

// Where the school sends the salary. Only the teacher and the finance office see it.
function Upi() {
  const { data, error, busy, run } = useLoad(staff.upi);
  const [text, setText] = useState(null); // null while not editing
  if (!data) return error ? <Card><T c={C.bad}>{error}</T></Card> : null;
  const value = (text ?? '').trim();
  const save = async () => {
    if (await run(() => staff.saveUpi(value))) setText(null);
  };
  return (
    <Card style={{ gap: 10 }}>
      <View style={st.row}>
        <Ionicons name="wallet-outline" size={24} color={C.primary} />
        <View style={{ flex: 1 }}>
          <T s={12} c={C.mute}>My UPI ID</T>
          <T w="b" numberOfLines={1}>{data.upi_id || 'Not added'}</T>
        </View>
        {text === null && <Soft title={data.upi_id ? 'Change' : 'Add'} onPress={() => setText(data.upi_id)} />}
      </View>
      {text !== null && (
        <>
          <TextInput value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} autoFocus maxLength={80}
            placeholder="name@bank" placeholderTextColor={C.mute} accessibilityLabel="UPI ID" style={input} />
          <Button title="Save" disabled={busy || !validUpi(value)} onPress={save} />
        </>
      )}
    </Card>
  );
}

const Pay = ({ title, rows, color }) => rows.length > 0 && (
  <>
    <Section title={title} />
    <Card style={{ gap: 14 }}>
      {rows.map(([label, amount]) => (
        <View key={label} style={st.row}>
          <T s={14} c={C.mute} style={{ flex: 1 }}>{label}</T>
          <T s={14} w="m" c={color}>{money(Number(amount))}</T>
        </View>
      ))}
    </Card>
  </>
);

export default function TeacherSalary() {
  const { data, error, load } = useLoad(staff.salary);
  const [month, setMonth] = useState(null);
  const { role } = useStore();
  const slip = data?.find((s) => s.month === month) ?? data?.[0];

  return (
    <Screen title="Salary" back>
      {role !== 'admin' && <Upi />}
      <Loading data={data} error={error} onRetry={load} />
      {data && !slip && <Empty text="No salary slips yet." />}
      {slip && (
        <>
          <Card style={{ backgroundColor: C.ink, gap: 6 }}>
            <T s={12} c="#C5CAE8">{monthName(slip.month)}</T>
            <T s={32} w="b" c="#fff">{money(net(slip))}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name={slip.paid_on ? 'checkmark-circle' : 'time'} size={16} color={C.bus} />
              <T s={12} c="#C5CAE8">{slip.paid_on ? `Paid ${niceDay(slip.paid_on)}` : 'Not paid yet'}</T>
            </View>
          </Card>
          <Pay title="Earnings" rows={slip.earnings} color={C.good} />
          <Pay title="Deductions" rows={slip.deductions} color={C.bad} />
          <Section title="Months" />
          {data.map((s) => (
            <Card key={s.month} style={[st.row, { borderWidth: 2, borderColor: s === slip ? C.primary : C.card }]} onPress={() => setMonth(s.month)}>
              <Ionicons name={s.paid_on ? 'checkmark-circle' : 'time'} size={22} color={s.paid_on ? C.good : C.warn} />
              <T w="m" style={{ flex: 1 }}>{monthName(s.month)}</T>
              <T w="b">{money(net(s))}</T>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
