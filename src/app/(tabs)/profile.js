import { useState } from 'react';
import { View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C } from '../../ui/theme';
import { live } from '../../api';
import Avatar from '../../ui/Avatar';
import PhotoSheet from '../../ui/PhotoSheet';
import { useStore } from '../../store';

export default function Profile() {
  const { profile: student, savePhoto, removePhoto, logout } = useStore();
  const [sheet, setSheet] = useState(false);
  const rows = [
    ['id-card', 'Admission no.', student.adm], ['people', 'Parent', student.parent],
    ['call', 'Phone', student.phone], ['water', 'Blood group', student.blood], ['bus', 'Bus', student.route],
  ];
  return (
    <Screen title="Profile">
      <Card style={{ alignItems: 'center', backgroundColor: C.ink, paddingVertical: 24, gap: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" onPress={() => setSheet(true)}>
          <Avatar profile={student} size={96} color={C.bus} textColor={C.ink} />
          <View style={{ position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="camera" size={17} color={C.primary} />
          </View>
        </Pressable>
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
      {live && <Button icon="log-out-outline" title="Sign out" onPress={logout} />}
      <PhotoSheet open={sheet} photo={student.photo} onClose={() => setSheet(false)} onPhoto={savePhoto} onRemove={removePhoto} />
    </Screen>
  );
}
