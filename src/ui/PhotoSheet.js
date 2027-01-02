import { useState } from 'react';
import { Modal, View, Pressable, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, st } from './kit';
import { C } from './theme';
import { takeProfilePhoto, chooseProfilePhoto } from './pick';

// View, take, choose or remove the profile photo. Taking and choosing open the phone's crop editor.
export default function PhotoSheet({ open, photo, onClose, onPhoto, onRemove }) {
  const [viewing, setViewing] = useState(false);
  const { bottom } = useSafeAreaInsets();
  const close = () => { setViewing(false); onClose(); };
  const run = (pick) => async () => {
    const file = await pick();
    close();
    if (file) onPhoto(file);
  };
  const rows = [
    photo && ['eye-outline', 'View photo', () => setViewing(true)],
    ['camera-outline', 'Take photo', run(takeProfilePhoto)],
    ['images-outline', 'Choose and crop', run(chooseProfilePhoto)],
    photo && ['trash-outline', 'Remove photo', () => { close(); onRemove(); }],
  ].filter(Boolean);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      {viewing ? (
        <Pressable accessibilityLabel="Close photo" onPress={close} style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
          <Image source={{ uri: photo }} resizeMode="contain" style={{ width: '100%', height: '80%' }} />
          <Ionicons name="close" size={30} color="#fff" style={{ position: 'absolute', top: 48, right: 24 }} />
        </Pressable>
      ) : (
        <Pressable accessibilityLabel="Close" onPress={close} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(20,20,24,0.4)' }}>
          <View style={{ backgroundColor: C.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 32 + bottom }}>
            {rows.map(([icon, label, press]) => (
              <Pressable key={label} accessibilityRole="button" onPress={press} style={({ pressed }) => [st.row, { minHeight: 52, opacity: pressed ? 0.5 : 1 }]}>
                <Ionicons name={icon} size={22} color={label === 'Remove photo' ? C.bad : C.primary} />
                <T w="m">{label}</T>
              </Pressable>
            ))}
          </View>
        </Pressable>
      )}
    </Modal>
  );
}
