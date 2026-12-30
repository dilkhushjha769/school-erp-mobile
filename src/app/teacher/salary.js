import { useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Section, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { Loading, Empty, useLoad, niceDay } from '../../ui/teacher';
import { MONTHS } from '../../ui/dates';
import { staff } from '../../staff';

const money = (n) => `₹${n.toLocaleString('en-IN')}`;
const sum = (rows) => rows.reduce((a, [, v]) => a + Number(v), 0);
const net = (s) => sum(s.earnings) - sum(s.deductions);
const monthName = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

const Pay = ({ title, rows, color }) => (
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
  const slip = data?.find((s) => s.month === month) ?? data?.[0];

  return (
    <Screen title="Salary" back>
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
