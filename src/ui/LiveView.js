import { WebView } from 'react-native-webview';

// The stream is a never-ending series of pictures (MJPEG), which a web view shows in a plain <img>.
export default function LiveView({ url, onError }) {
  const src = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const html = `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background-color:#000;display:flex;align-items:center;justify-content:center;height:100vh"><div style="position:fixed;color:#fff;font-family:sans-serif;z-index:-1">Connecting...</div><img src="${src}" style="max-width:100%;max-height:100%" onerror="window.ReactNativeWebView.postMessage('error')"></body>`;
  return (
    <WebView originWhitelist={['*']} source={{ html }} mixedContentMode="always" scrollEnabled={false}
      style={{ flex: 1, backgroundColor: '#000' }} onMessage={onError} onError={onError} />
  );
}
