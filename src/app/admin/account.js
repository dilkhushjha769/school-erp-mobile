// The admin's own account.
import { router } from 'expo-router';
import { View } from 'react-native';
import { Screen, T, Button } from '../../ui/kit';
import { C } from '../../ui/theme';
import Avatar from '../../ui/Avatar';
import { live } from '../../api';
import { useStore } from '../../store';

export default function Account() {
  const { profile, logout, setDemoRole } = useStore();
  const name = profile?.name || 'Admin';
  return (
    <Screen title="Account" back>
      <View style={{ alignItems: 'center', gap: 6, paddingVertical: 16 }}>
        <Avatar profile={{ ...profile, name }} size={100} />
        <T s={21} w="b">{name}</T>
        <T s={13} c={C.mute}>{profile?.email ?? 'Admin'}</T>
      </View>
      {live
        ? <Button icon="log-out-outline" title="Sign out" onPress={logout} />
        : <Button icon="swap-horizontal" title="Student view (demo)" onPress={() => { setDemoRole('student'); router.replace('/'); }} />}
    </Screen>
  );
}
