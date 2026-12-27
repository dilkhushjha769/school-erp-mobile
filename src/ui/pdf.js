import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { say } from './pick';

export async function savePdf(html, title, landscape) {
  try {
    if (Platform.OS === 'web') {
      // expo-print on web prints the app screen, so print the document from its own frame.
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
      frame.onload = () => { frame.contentWindow.print(); setTimeout(() => frame.remove(), 60000); };
      frame.srcdoc = html;
      document.body.appendChild(frame);
      return;
    }
    try {
      const { uri } = await Print.printToFileAsync({ html, width: landscape ? 842 : 595, height: landscape ? 595 : 842 }); // A4 in points
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
    } catch {
      // If the phone will not share the file, its print screen still offers "Save as PDF".
      await Print.printAsync({ html });
    }
  } catch {
    say('PDF not saved', 'Please try again.');
  }
}
