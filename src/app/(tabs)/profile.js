import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { live, signOut } from '../../api';
import { useStore } from '../../store';

export default function Profile() {
  const { profile: student } = useStore();
  const rows = [
    ['id-card', 'Admission no.', student.adm], ['people', 'Parent', student.parent],
    ['call', 'Phone', student.phone], ['water', 'Blood group', student.blood], ['bus', 'Bus', student.route],
  ];
  return (
    <Screen title="Profile">
      <Card style={{ alignItems: 'center', backgroundColor: C.ink, paddingVertical: 24, gap: 6 }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: C.bus, alignItems: 'center', justifyContent: 'center' }}>
          <T s={26} w="b">{student.name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</T>
        </View>
        <T s={20} w="b" c="#fff">{student.name}</T>
        <T s={13} c="#C5CAE8">{`${student.cls}, roll ${student.roll}`}</T>
      </Card>
      <Card style={{ gap: 18 }}>
        {rows.map(([icon, label, value]) => (
          <View key={label} style={st.row}>
            <Ionicons name={`${icon}-outline`} size={20} color={C.primary} />
            <T s={13} c={C.mute} style={{ flex: 1 }}>{label}</T>
            <T s={14} w="m">{value}</T>
          </View>
        ))}
      </Card>
      {live && <Button icon="log-out-outline" title="Sign out" onPress={signOut} />}
    </Screen>
  );
}
