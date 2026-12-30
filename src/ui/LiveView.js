import { WebView } from 'react-native-webview';

// The stream is a continuous series of JPEG frames (MJPEG), rendered smoothly in a plain <img>.
export default function LiveView({ url, onError }) {
  const src = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const html = `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
  html,body{margin:0;padding:0;width:100%;height:100%;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center}
  img{width:100%;height:100%;object-fit:contain;display:block;will-change:transform}
  #wait{position:absolute;color:#fff;font-family:system-ui,sans-serif;font-size:13px;opacity:.75}
</style>
</head>
<body>
<div id="wait">Connecting...</div>
<img id="cam" src="${src}" onload="document.getElementById('wait').style.display='none'" onerror="if(!window._r)window._r=0;if(window._r++<6){document.getElementById('wait').style.display='block';setTimeout(()=>{document.getElementById('cam').src='${src}&_='+Date.now()},1200)}else{window.ReactNativeWebView.postMessage('error')}">
</body>
</html>`;
  return (
    <WebView
      originWhitelist={['*']}
      source={{ html }}
      mixedContentMode="always"
      scrollEnabled={false}
      bounces={false}
      style={{ flex: 1, backgroundColor: '#000' }}
      onMessage={onError}
      onError={onError}
    />
  );
}
