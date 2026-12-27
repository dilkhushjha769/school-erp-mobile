// Phone notifications.
// Local ones work in Expo Go. Push while the app is closed needs a development or store build.
import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

const phone = Platform.OS !== 'web';
// Expo Go on Android fails when creating notification channels, so use its default channel there.
const expoGoAndroid = Platform.OS === 'android' && isRunningInExpoGo();

if (phone) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function allowed() {
  if (Platform.OS === 'android' && !expoGoAndroid) {
    // A channel problem must not stop the permission request.
    await Notifications.setNotificationChannelAsync('school', { name: 'School', importance: Notifications.AndroidImportance.HIGH })
      .catch((e) => console.warn('Notification channel:', e.message));
  }
  if ((await Notifications.getPermissionsAsync()).granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

// Asks permission, and returns this phone's push token where remote push is possible.
export async function registerForPush() {
  if (!phone) return null;
  try {
    if (!(await allowed())) return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (expoGoAndroid || !Device.isDevice || !projectId) return null;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    console.log('Expo Push Token:', token);
    return token;
  } catch (e) {
    console.warn('Push is not set up:', e.message);
    return null;
  }
}

export async function notifyLocal(title, href) {
  if (!phone) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, sound: 'default', data: { href } },
      trigger: Platform.OS === 'android' && !expoGoAndroid ? { channelId: 'school' } : null,
    });
  } catch {}
}

// Calls open(href) when a notification is tapped, including the one that launched the app.
export function onNotificationTap(open) {
  if (!phone) return () => {};
  const go = (response) => {
    const href = response?.notification.request.content.data?.href;
    if (typeof href === 'string' && href.startsWith('/')) {
      Notifications.clearLastNotificationResponse();
      open(href);
    }
  };
  go(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(go);
  return () => sub.remove();
}
