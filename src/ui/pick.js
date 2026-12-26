import { Alert, Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

export const MAX_MB = 10;
export const say = (title, message) => (Platform.OS === 'web' ? window.alert(`${title}\n${message}`) : Alert.alert(title, message));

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
