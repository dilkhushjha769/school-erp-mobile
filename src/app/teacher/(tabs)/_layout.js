import TabBar from '../../../ui/tabBar';

const tabs = [
  ['index', 'Home', 'home'], ['timetable', 'Timetable', 'time'], ['students', 'Students', 'people'],
  ['work', 'Work', 'book'], ['profile', 'Profile', 'person'],
];

export default function TeacherTabs() {
  return <TabBar tabs={tabs} />;
}
