import TabBar from '../../../ui/tabBar';

const tabs = [['index', 'Home', 'home'], ['students', 'Students', 'school'], ['teachers', 'Teachers', 'people'], ['classes', 'Classes', 'grid']];

export default function AdminTabs() {
  return <TabBar tabs={tabs} />;
}
