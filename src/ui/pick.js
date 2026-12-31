import { Alert, Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

export const MAX_MB = 10;
export const say = (title, message) => (Platform.OS === 'web' ? window.alert(`${title}\n${message}`) : Alert.alert(title, message));

// Resolves true only if the person confirms.
export const ask = (title, message, yes) => (Platform.OS === 'web'
  ? Promise.resolve(window.confirm(`${title}\n${message}`))
  : new Promise((done) => Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel', onPress: () => done(false) },
    { text: yes, onPress: () => done(true) },
  ], { cancelable: true, onDismiss: () => done(false) })));

const check = (file) => {
  if (file.size > MAX_MB * 1024 * 1024) { say('File too big', `Choose a file under ${MAX_MB} MB.`); return null; }
  return file;
};

// Returns { name, uri, size, mimeType } or null if the student cancels.
export async function pickFile() {
  try {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'] });
    if (r.canceled) return null;
    const { name, uri, size, mimeType } = r.assets[0];
    return check({ name, uri, size, mimeType });
  } catch {
    say('Could not open file', 'Please try again.');
    return null;
  }
}

export async function takePhoto() {
  try {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) { say('Camera is off', 'Allow camera in phone settings, or choose a file.'); return null; }
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled) return null;
    const a = r.assets[0];
    return check({ name: a.fileName ?? `photo-${Date.now()}.jpg`, uri: a.uri, size: a.fileSize, mimeType: a.mimeType ?? 'image/jpeg' });
  } catch {
    say('Camera not available', 'Choose a file instead.');
    return null;
  }
}

// A whole photo from the gallery, not cropped.
export async function pickPhoto() {
  try {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled) return null;
    const a = r.assets[0];
    return check({ name: a.fileName ?? `photo-${Date.now()}.jpg`, uri: a.uri, size: a.fileSize, mimeType: a.mimeType ?? 'image/jpeg' });
  } catch { say('Could not open gallery', 'Please try again.'); return null; }
}

// Square crop using the phone's own editor (not available on web).
const editor = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], shape: 'oval', quality: 0.7 };
const asFile = (r) => {
  if (r.canceled) return null;
  const a = r.assets[0];
  return check({ name: a.fileName ?? 'profile.jpg', uri: a.uri, size: a.fileSize, mimeType: a.mimeType ?? 'image/jpeg' });
};

export async function chooseProfilePhoto() {
  try { return asFile(await ImagePicker.launchImageLibraryAsync(editor)); }
  catch { say('Could not open gallery', 'Please try again.'); return null; }
}

export async function takeProfilePhoto() {
  try {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) { say('Camera is off', 'Allow camera in phone settings, or choose from gallery.'); return null; }
    return asFile(await ImagePicker.launchCameraAsync(editor));
  } catch { say('Camera not available', 'Choose from gallery instead.'); return null; }
}
