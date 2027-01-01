import { Redirect } from 'expo-router';
import { useStore } from '../../store';
import TabBar from '../../ui/tabBar';

const tabs = [
  ['index', 'Home', 'home'], ['timetable', 'Timetable', 'time'], ['todo', 'To-do', 'checkbox'],
  ['classes', 'Classes', 'book'], ['profile', 'Profile', 'person'],
];

export default function TabsLayout() {
  const { role } = useStore();
  if (role === 'admin') return <Redirect href="/admin" />;
  if (role !== 'student') return <Redirect href="/teacher" />;
  return <TabBar tabs={tabs} />;
}
