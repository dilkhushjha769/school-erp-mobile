import { Redirect } from 'expo-router';
import TabBar from '../../../ui/tabBar';
import { useStore } from '../../../store';

const tabs = [
  ['index', 'Home', 'home'], ['rollcall', 'Roll call', 'checkmark-circle'], ['timetable', 'Timetable', 'time'], ['students', 'Students', 'people'],
  ['work', 'Work', 'book'], ['profile', 'Profile', 'person'],
];

export default function TeacherTabs() {
  const { role } = useStore();
  if (role === 'finance') return <Redirect href="/teacher/finance" />;
  return <TabBar tabs={tabs} />;
}
