import { useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Button } from './kit';
import { C, F } from './theme';
import { Appear, useReduceMotion } from './motion';
import SchoolScene from './loginArt';
import { signIn } from '../api';
import { SCHOOL_NAME } from '../data';

const native = Platform.OS !== 'web';

// Browsers paint a square blue box over a saved email or password. Keep the field's own colour.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const css = document.createElement('style');
  css.textContent = `input:-webkit-autofill, input:-webkit-autofill:hover, input:-webkit-autofill:focus {
    -webkit-box-shadow: 0 0 0 1000px ${C.card} inset; -webkit-text-fill-color: ${C.ink}; caret-color: ${C.ink};
    border-radius: 10px; transition: background-color 9999s; }`;
  document.head.appendChild(css);
}

function Field({ icon, label, right, ...p }) {
  const [on, setOn] = useState(false);
  return (
    <View style={[s.field, on && s.fieldOn]}>
      <Ionicons name={icon} size={20} color={on ? C.primary : C.mute} />
      <TextInput style={s.input} placeholder={label} accessibilityLabel={label} placeholderTextColor={C.mute}
        onFocus={() => setOn(true)} onBlur={() => setOn(false)} {...p} />
      {right}
    </View>
  );
}

export default function Login({ onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const passwordBox = useRef(null);
  const [shake] = useState(() => new Animated.Value(0));
  const reduce = useReduceMotion();
  const { width } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const wide = Math.min(width, 480);

  const submit = async () => {
    if (!email.trim() || !password || busy) return;
    setBusy(true); setError(null);
    try { await signIn(email.trim(), password); onSignedIn(); }
    catch (e) {
      setError(e.message); setBusy(false);
      // A short shake says "not that one" without reading.
      if (!reduce) Animated.sequence([10, -10, 7, -7, 0].map((toValue) => Animated.timing(shake, { toValue, duration: 55, useNativeDriver: native }))).start();
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ flexGrow: 1, alignItems: 'center' }}>
        <View style={{ width: wide, flexGrow: 1 }}>
          <View style={[s.sky, { paddingTop: inset.top + 24 }]}>
            <Appear style={{ alignItems: 'center', gap: 4, paddingHorizontal: 24 }}>
              <T s={24} w="b" c="#fff" style={{ textAlign: 'center' }}>{SCHOOL_NAME}</T>
              <T s={13} c="#C9C9D1">Your school day, in one place</T>
            </Appear>
            <View>
              <SchoolScene width={wide} />
              {/* The road carries on under the panel, so its rounded corners show one colour. */}
              <View style={s.road} />
            </View>
          </View>
          <View style={[s.panel, { paddingBottom: 24 + inset.bottom }]}>
            <Appear delay={120}>
              <T s={22} w="b">Welcome back</T>
              <T s={13} c={C.mute}>Email, admission no. or employee ID</T>
            </Appear>
            <Appear delay={220}>
              <Animated.View style={{ gap: 12, transform: [{ translateX: shake }] }}>
                <Field icon="mail-outline" label="Email or ID" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
                  autoComplete="username" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordBox.current?.focus()} />
                <Field icon="lock-closed-outline" label="Password" ref={passwordBox} value={password} onChangeText={setPassword} secureTextEntry={!show}
                  autoCapitalize="none" autoComplete="current-password" returnKeyType="go" onSubmitEditing={submit}
                  right={(
                    <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Hide password' : 'Show password'} onPress={() => setShow(!show)} hitSlop={12}>
                      <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.mute} />
                    </Pressable>
                  )} />
              </Animated.View>
            </Appear>
            {error && (
              <View accessibilityRole="alert" style={s.error}>
                <Ionicons name="alert-circle" size={18} color={C.bad} />
                <T s={13} c={C.bad} style={{ flex: 1 }}>{error}</T>
              </View>
            )}
            <Appear delay={320} style={{ gap: 14 }}>
              <Button icon="arrow-forward" title={busy ? 'Signing in…' : 'Sign in'} disabled={busy || !email.trim() || !password} onPress={submit} />
              <Pressable accessibilityRole="button" onPress={() => setHelp(!help)} hitSlop={10} style={{ alignItems: 'center' }}>
                <T s={13} w="m" c={C.primary}>Forgot password?</T>
              </Pressable>
              {help && <T s={13} c={C.mute} style={{ textAlign: 'center' }}>First time? Your password is your date of birth, like 05032012. Otherwise ask the school office.</T>}
            </Appear>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  sky: { backgroundColor: C.ink, gap: 8 },
  road: { height: 28, backgroundColor: '#26262C' },
  panel: { flexGrow: 1, backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -28, padding: 24, gap: 16 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 56, borderRadius: 18, backgroundColor: C.card, paddingHorizontal: 16, borderWidth: 1.5, borderColor: C.line },
  fieldOn: { borderColor: C.primary, boxShadow: `0 0 0 4px ${C.soft}` },
  input: { flex: 1, minWidth: 0, height: '100%', fontFamily: F.r, fontSize: 15, color: C.ink, borderRadius: 10, outlineStyle: 'none' },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FCE5E3', borderRadius: 14, padding: 12 },
});
