import { useState } from 'react';
import { View, TextInput, KeyboardAvoidingView, ScrollView } from 'react-native';
import { T, Button } from './kit';
import { C, F } from './theme';
import Art from './Art';
import { signIn } from '../api';
import { useStore } from '../store';

const input = { height: 52, borderRadius: 16, backgroundColor: C.card, paddingHorizontal: 16, fontFamily: F.r, fontSize: 15, color: C.ink };

export default function Login() {
  const { signedIn } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!email.trim() || !password || busy) return;
    setBusy(true); setError(null);
    try { await signIn(email.trim(), password); signedIn(); }
    catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12 }}>
      <View style={{ alignItems: 'center' }}><Art name="docs" width={200} /></View>
      <T s={28} w="b" style={{ textAlign: 'center', marginBottom: 8 }}>Sign in</T>
      <TextInput style={input} value={email} onChangeText={setEmail} placeholder="School email" accessibilityLabel="School email" placeholderTextColor={C.mute} autoCapitalize="none" autoComplete="email" keyboardType="email-address" />
      <TextInput style={input} value={password} onChangeText={setPassword} placeholder="Password" accessibilityLabel="Password" placeholderTextColor={C.mute} secureTextEntry autoComplete="current-password" onSubmitEditing={submit} />
      {error && <T s={13} c={C.bad}>{error}</T>}
      <Button icon="log-in-outline" title={busy ? 'Signing in' : 'Sign in'} disabled={busy || !email.trim() || !password} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
