import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Card, T, Button, st } from '../../ui/kit';
import { C, F } from '../../ui/theme';
import { live } from '../../api';
import { SCHOOL_NAME } from '../../data';
import Avatar from '../../ui/Avatar';
import PhotoSheet from '../../ui/PhotoSheet';
import { TEACHER_META } from '../../ui/teacherSchedule';
import { useStore } from '../../store';

const Row = ({ icon, label, value }) => (
  <View style={st.row}>
    <Ionicons name={`${icon}-outline`} size={20} color={C.primary} />
    <T s={13} c={C.mute} style={{ flex: 1 }}>{label}</T>
    <T s={14} w="m">{value || '-'}</T>
  </View>
);

export default function TeacherProfile() {
  const { profile, role, savePhoto, removePhoto, logout, setDemoRole } = useStore();
  const [sheet, setSheet] = useState(false);
  const [phone, setPhone] = useState(profile?.phone || TEACHER_META.phone);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(phone);

  const displayName = live ? (profile?.name || 'Teacher') : 'Teacher';
  const batch = live ? (profile?.cls || 'All classes') : TEACHER_META.batch;
  const roleLabel = role === 'admin' ? 'Admin' : 'Class teacher';

  const savePhone = () => {
    setPhone(draft.trim());
    setEditing(false);
  };

  return (
    <Screen title="Profile" back>
      <View style={{ alignItems: 'center', gap: 4, paddingVertical: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" onPress={() => setSheet(true)}>
          <Avatar profile={{ ...profile, name: displayName }} size={100} />
          <View
            style={{
              position: 'absolute',
              right: 0,
              bottom: 0,
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: C.card,
              borderWidth: 2,
              borderColor: C.bg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="camera" size={17} color={C.primary} />
          </View>
        </Pressable>
        <T s={21} w="b" style={{ marginTop: 8 }}>{displayName}</T>
        <T s={13} c={C.mute}>{`${roleLabel} · ${batch}`}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <Ionicons name="school-outline" size={16} color={C.primary} />
          <T s={13} w="m" c={C.primary}>{SCHOOL_NAME}</T>
        </View>
      </View>

      <Card style={{ gap: 18 }}>
        <Row icon="id-card" label="Employee ID" value={TEACHER_META.empId} />
        <Row icon="book" label="Subjects" value={TEACHER_META.subject} />
        <Row icon="calendar" label="Joined" value={TEACHER_META.joined} />
      </Card>

      <Card style={{ gap: 14 }}>
        <View style={st.row}>
          <T w="b" style={{ flex: 1 }}>Contact</T>
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => {
              setDraft(phone);
              setEditing(!editing);
            }}
          >
            <T s={13} w="m" c={C.primary}>{editing ? 'Cancel' : 'Edit'}</T>
          </Pressable>
        </View>
        {editing ? (
          <>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              keyboardType="phone-pad"
              maxLength={20}
              placeholder="Phone number"
              placeholderTextColor={C.mute}
              accessibilityLabel="Phone number"
              style={{
                height: 48,
                borderRadius: 14,
                backgroundColor: C.bg,
                paddingHorizontal: 14,
                fontFamily: F.r,
                fontSize: 15,
                color: C.ink,
              }}
            />
            <Button icon="checkmark" title="Save" disabled={draft.replace(/\D/g, '').length < 7} onPress={savePhone} />
          </>
        ) : (
          <>
            <Row icon="call" label="Phone" value={phone} />
            <Row icon="mail" label="Email" value={profile?.email || TEACHER_META.email} />
          </>
        )}
      </Card>

      <Card style={st.row} onPress={() => router.push('/teacher/salary')}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#DFF4EC', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="wallet-outline" size={22} color={C.good} />
        </View>
        <View style={{ flex: 1 }}>
          <T w="b" s={15}>Salary &amp; payslips</T>
          <T s={12} c={C.mute}>View monthly pay details</T>
        </View>
        <Ionicons name="chevron-forward" size={20} color={C.mute} />
      </Card>

      {live
        ? <Button icon="log-out-outline" title="Sign out" onPress={logout} />
        : <Button icon="swap-horizontal" title="Back to student (demo)" onPress={() => setDemoRole('student')} />}

      <PhotoSheet
        open={sheet}
        photo={profile?.photo}
        onClose={() => setSheet(false)}
        onPhoto={savePhoto}
        onRemove={removePhoto}
      />
    </Screen>
  );
}
