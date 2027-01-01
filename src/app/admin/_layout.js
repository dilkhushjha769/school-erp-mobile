import { Redirect, Stack } from 'expo-router';
import { useStore } from '../../store';

export default function AdminLayout() {
  const { role } = useStore();
  if (role !== 'admin') return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
