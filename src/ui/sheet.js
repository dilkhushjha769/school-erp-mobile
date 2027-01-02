// A panel that slides up from the bottom, for the choices that would crowd the page behind.
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, st } from './kit';
import { C } from './theme';

export default function Sheet({ title, sub, onClose, children }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={s.back}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.grip} />
          <View style={st.row}>
            <View style={{ flex: 1 }}>
              <T s={19} w="b">{title}</T>
              {!!sub && <T s={13} c={C.mute}>{sub}</T>}
            </View>
            <Pressable accessibilityLabel="Close" hitSlop={12} onPress={onClose}><Ionicons name="close" size={24} color={C.mute} /></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 20 + bottom }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(21,29,69,0.45)' },
  sheet: { maxHeight: '85%', backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, gap: 14, width: '100%', maxWidth: 640, alignSelf: 'center' },
  grip: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: C.line },
});
