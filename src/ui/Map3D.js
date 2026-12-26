import { useEffect, useMemo, useRef } from 'react';
import { WebView } from 'react-native-webview';
import { mapHtml } from './mapHtml';

export default function Map3D({ stops, position, height = 340 }) {
  const view = useRef(null);
  const source = useMemo(() => ({ html: mapHtml(stops), baseUrl: 'https://localhost' }), [stops]);
  useEffect(() => {
    view.current?.injectJavaScript(`window.moveBus && window.moveBus(${position.lng}, ${position.lat}); true;`);
  }, [position.lng, position.lat]);
  return <WebView ref={view} source={source} originWhitelist={['*']} nestedScrollEnabled style={{ height }} />;
}
