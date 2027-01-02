import { useMemo } from 'react';
import { WebView } from 'react-native-webview';
import { pinHtml } from './pinHtml';

export default function PinMap({ at, onMove, height = 220 }) {
  const source = useMemo(() => ({ html: pinHtml(at), baseUrl: 'https://localhost' }), [at]);
  return <WebView source={source} originWhitelist={['*']} nestedScrollEnabled onMessage={(e) => onMove(JSON.parse(e.nativeEvent.data).pin)} style={{ height }} />;
}
