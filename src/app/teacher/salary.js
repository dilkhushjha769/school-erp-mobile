import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Section, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { TEACHER_SALARY } from '../../ui/teacherSchedule';

const money = (n) => `₹${n.toLocaleString('en-IN')}`;

const PayRow = ({ label, value, color = C.ink }) => (
  <View style={st.row}>
    <T s={14} c={C.mute} style={{ flex: 1 }}>{label}</T>
    <T s={14} w="m" c={color}>{money(value)}</T>
  </View>
);

export default function TeacherSalary() {
  const gross = TEACHER_SALARY.earnings.reduce((a, [, v]) => a + v, 0);
  const deducted = TEACHER_SALARY.deductions.reduce((a, [, v]) => a + v, 0);

  return (
    <Screen title="Salary" back>
      <Card style={{ backgroundColor: C.ink, gap: 14 }}>
        <View style={st.row}>
          <View style={{ flex: 1 }}>
            <T s={12} c="#C5CAE8">{TEACHER_SALARY.month}</T>
            <T s={30} w="b" c="#fff">{money(TEACHER_SALARY.net)}</T>
          </View>
          <View style={{ backgroundColor: '#DFF4EC', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 }}>
            <T s={12} w="b" c={C.good}>{TEACHER_SALARY.status}</T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flex: 1 }}>
            <T s={11} c="#C5CAE8">Gross</T>
            <T s={15} w="b" c="#fff">{money(gross)}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T s={11} c="#C5CAE8">Deductions</T>
            <T s={15} w="b" c={C.bus}>{`-${money(deducted)}`}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T s={11} c="#C5CAE8">Paid on</T>
            <T s={15} w="b" c="#fff">{TEACHER_SALARY.paidOn.slice(0, 6)}</T>
          </View>
        </View>
      </Card>

      <Section title="Earnings" />
      <Card style={{ gap: 14 }}>
        {TEACHER_SALARY.earnings.map(([label, amount]) => (
          <PayRow key={label} label={label} value={amount} color={C.good} />
        ))}
      </Card>

      <Section title="Deductions" />
      <Card style={{ gap: 14 }}>
        {TEACHER_SALARY.deductions.map(([label, amount]) => (
          <PayRow key={label} label={label} value={amount} color={C.bad} />
        ))}
      </Card>

      <Section title="History" />
      {TEACHER_SALARY.history.map((h) => (
        <Card key={h.month} style={st.row}>
          <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#DFF4EC', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark-circle" size={22} color={C.good} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="m" s={15}>{h.month}</T>
            <T s={12} c={C.mute}>{`Credited ${h.date}`}</T>
          </View>
          <T w="b" s={15} c={C.ink}>{money(h.net)}</T>
        </Card>
      ))}
    </Screen>
  );
}
