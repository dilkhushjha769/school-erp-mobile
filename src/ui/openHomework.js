import { Linking } from 'react-native';
import { say } from './pick';
import { staff } from '../staff';

// Opens the file attached to homework, for teachers and students alike.
export default async function openHomework(homework) {
  try {
    const url = await staff.homeworkFile(homework);
    if (url) await Linking.openURL(url);
    else say('Demo', 'Files open when the school server is connected.');
  } catch (e) { say('Could not open', e.message); }
}
