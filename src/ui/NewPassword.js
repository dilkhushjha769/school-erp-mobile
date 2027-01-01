// Shown once, to a person still signing in with their date of birth.
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, TextInput, View } from 'react-native';
import { T, Button } from './kit';
import { C } from './theme';
import { input, Soft } from './teacher';
import { Envelope } from './adminArt';

export default function NewPassword({ onSave, onSignOut }) {
  const [one, setOne] = useState('');
  const [two, setTwo] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const ready = one.length >= 8 && two.length >= 8 && !busy;
  const save = async () => {
    if (!ready) return;
    if (one !== two) return setError('The two passwords are not the same');
    setBusy(true); setError(null);
    try { await onSave(one); } catch (e) { setError(e.message); setBusy(false); }
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View style={{ width: '100%', maxWidth: 420, gap: 12 }}>
          <View style={{ alignItems: 'center' }}><Envelope width={150} lock /></View>
          <T s={22} w="b" style={{ textAlign: 'center' }}>Make it yours</T>
          <T s={13} c={C.mute} style={{ textAlign: 'center' }}>Choose a new password, 8 or more characters</T>
          <TextInput style={[input, { backgroundColor: C.card }]} placeholder="New password" accessibilityLabel="New password" placeholderTextColor={C.mute}
            secureTextEntry autoCapitalize="none" autoComplete="new-password" value={one} onChangeText={setOne} />
          <TextInput style={[input, { backgroundColor: C.card }]} placeholder="Type it again" accessibilityLabel="Type it again" placeholderTextColor={C.mute}
            secureTextEntry autoCapitalize="none" autoComplete="new-password" value={two} onChangeText={setTwo} onSubmitEditing={save} />
          {error && <T s={13} c={C.bad} accessibilityRole="alert">{error}</T>}
          <Button icon="checkmark" title={busy ? 'Saving…' : 'Save'} disabled={!ready} onPress={save} />
          <Soft title="Sign out" onPress={onSignOut} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
