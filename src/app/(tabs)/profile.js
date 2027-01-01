import { useState } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C, F } from '../../ui/theme';
import { live } from '../../api';
import { SCHOOL_NAME } from '../../data';
import Avatar from '../../ui/Avatar';
import PhotoSheet from '../../ui/PhotoSheet';
import { useStore } from '../../store';

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const Row = ({ icon, label, value }) => (
  <View style={st.row}>
    <Ionicons name={`${icon}-outline`} size={20} color={C.primary} />
    <T s={13} c={C.mute} style={{ flex: 1 }}>{label}</T>
    <T s={14} w="m">{value || '-'}</T>
  </View>
);

export default function Profile() {
  const { profile: student, savePhoto, removePhoto, saveContact, logout, setDemoRole } = useStore();
  const [sheet, setSheet] = useState(false);
  const [edit, setEdit] = useState(null); // { phone, blood } while editing
  const digits = edit?.phone.replace(/\D/g, '').length;
  const save = async () => {
    if (await saveContact({ phone: edit.phone.trim(), blood: edit.blood })) setEdit(null);
  };

  return (
    <Screen title="Profile">
      <View style={{ alignItems: 'center', gap: 4, paddingVertical: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" onPress={() => setSheet(true)}>
          <Avatar profile={student} size={104} />
          <View style={{ position: 'absolute', right: 0, bottom: 0, width: 34, height: 34, borderRadius: 17, backgroundColor: C.card, borderWidth: 2, borderColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="camera" size={17} color={C.primary} />
          </View>
        </Pressable>
        <T s={21} w="b" style={{ marginTop: 8 }}>{student.name}</T>
        <T s={13} c={C.mute}>{`${student.cls}, roll ${student.roll}`}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <Ionicons name="school-outline" size={16} color={C.primary} />
          <T s={13} w="m" c={C.primary}>{SCHOOL_NAME}</T>
        </View>
      </View>

      <Card style={{ gap: 18 }}>
        <Row icon="id-card" label="Admission no." value={student.adm} />
        <Row icon="people" label="Parent" value={student.parent} />
        <Row icon="bus" label="Bus" value={student.route} />
      </Card>

      <Card style={{ gap: 14 }}>
        <View style={st.row}>
          <T w="b" style={{ flex: 1 }}>My details</T>
          <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setEdit(edit ? null : { phone: student.phone ?? '', blood: student.blood ?? '' })}>
            <T s={13} w="m" c={C.primary}>{edit ? 'Cancel' : 'Edit'}</T>
          </Pressable>
        </View>
        {edit ? (
          <>
            <TextInput value={edit.phone} onChangeText={(phone) => setEdit({ ...edit, phone })} keyboardType="phone-pad" maxLength={20}
              placeholder="Phone number" placeholderTextColor={C.mute} accessibilityLabel="Phone number"
              style={{ height: 50, borderRadius: 14, backgroundColor: C.bg, paddingHorizontal: 16, fontFamily: F.r, fontSize: 15, color: C.ink }} />
            <View style={st.chips}>
              {GROUPS.map((g) => (
                <Pressable key={g} accessibilityRole="button" accessibilityState={{ selected: edit.blood === g }} onPress={() => setEdit({ ...edit, blood: g })}
                  style={[st.chip, { width: '22.5%', alignItems: 'center', backgroundColor: edit.blood === g ? C.ink : C.bg }]}>
                  <T s={13} w="m" c={edit.blood === g ? '#fff' : C.ink}>{g}</T>
                </Pressable>
              ))}
            </View>
            <Button icon="checkmark" title="Save" disabled={digits < 7 || digits > 15} onPress={save} />
          </>
        ) : (
          <>
            <Row icon="call" label="Phone" value={student.phone} />
            <Row icon="water" label="Blood group" value={student.blood} />
          </>
        )}
      </Card>

      {live
        ? <Button icon="log-out-outline" title="Sign out" onPress={logout} />
        : (
          <>
            <Button icon="swap-horizontal" title="Open teacher panel (demo)" onPress={() => setDemoRole('teacher')} />
            <Button icon="shield-checkmark" title="Open admin panel (demo)" onPress={() => setDemoRole('admin')} />
          </>
        )}
      <PhotoSheet open={sheet} photo={student.photo} onClose={() => setSheet(false)} onPhoto={savePhoto} onRemove={removePhoto} />
    </Screen>
  );
}
