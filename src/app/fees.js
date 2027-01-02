import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Screen, Card, T, Chips, Button, Status, Section, focused, st } from '../ui/kit';
import { C } from '../ui/theme';
import Ring from '../ui/Ring';
import Attach from '../ui/Attach';
import { live } from '../api';
import { useStore } from '../store';

const rs = (n) => `₹${n.toLocaleString('en-IN')}`;

export default function Fees() {
  const { fees, payDemo, addReceipt } = useStore();
  const { focus } = useLocalSearchParams();
  const [method, setMethod] = useState('UPI');
  const total = fees.reduce((s, f) => s + f.amount, 0);
  const paid = fees.filter((f) => f.status === 'Paid').reduce((s, f) => s + f.amount, 0);
  const open = fees.find((f) => f.status !== 'Paid');

  return (
    <Screen title="Fees" back>
      <Card style={{ alignItems: 'center', backgroundColor: C.ink, gap: 12, paddingVertical: 24 }}>
        <Ring value={total ? paid / total : 0} size={150} width={14} color={C.bus} track="#343E73">
          <T s={28} w="b" c="#fff">{total ? Math.round((paid / total) * 100) : 0}%</T>
          <T s={12} c="#C5CAE8">paid</T>
        </Ring>
        <T s={13} c="#C5CAE8">{`${rs(paid)} of ${rs(total)}`}</T>
      </Card>

      {open && (
        <Card style={[{ gap: 12 }, open.id === focus && focused]}>
          <View style={st.row}>
            <View style={{ flex: 1 }}>
              <T s={24} w="b">{rs(open.amount)}</T>
              <T s={12} c={C.mute}>{`${open.title} · ${open.date}`}</T>
            </View>
            {open.status === 'Checking' && <Status value="Checking" />}
          </View>
          {open.status === 'Due' && (
            <>
              {!live && (
                <>
              <Chips items={['UPI', 'Card', 'Net banking']} value={method} onChange={setMethod} />
              <Button icon="lock-closed-outline" title={`Pay by ${method} (demo)`} onPress={() => payDemo(open.id, method)} />
                </>
              )}
              <T s={12} c={C.mute}>{live ? 'Pay at the school office, then add your receipt' : 'Paid already? Add your receipt'}</T>
              <Attach onFile={(receipt) => addReceipt(open.id, receipt)} />
            </>
          )}
          {open.receipt && <T s={12} c={C.mute} numberOfLines={1}>{open.receipt.name}</T>}
        </Card>
      )}

      <Section title="History" />
      {fees.map((f) => (
        <Card key={f.id} style={[st.row, f.id === focus && f.status === 'Paid' && focused]}>
          <View style={{ flex: 1 }}>
            <T w="m">{f.title}</T>
            <T s={12} c={C.mute}>{f.date}</T>
          </View>
          <T w="b">{rs(f.amount)}</T>
          {f.status !== 'Due' && <Status value={f.status} />}
        </Card>
      ))}
    </Screen>
  );
}
