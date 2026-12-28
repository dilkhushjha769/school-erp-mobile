import { Redirect, Stack } from 'expo-router';
import { useStore } from '../../store';

export default function TeacherLayout() {
  const { role } = useStore();
  if (role === 'student') return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
