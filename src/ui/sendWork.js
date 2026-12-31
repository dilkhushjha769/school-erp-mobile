// Sends one piece of homework to several batches. Reports the ones that did not go.
import { say } from './pick';
import { staff } from '../staff';

export default async function sendWork(item, auto, batches) {
  const sent = [];
  const failed = [];
  for (const cls of batches) {
    try {
      await (auto ? staff.addRule({ ...item, cls }) : staff.addHomework({ ...item, cls }));
      sent.push(cls);
    } catch (e) { failed.push(`${cls}: ${e.message}`); }
  }
  // If nothing went, the form stays open with what was typed.
  if (!sent.length) throw new Error(failed.join('\n'));
  if (failed.length) say('Not sent to all', failed.join('\n'));
  return sent;
}
