// A map with one pin that can be dragged to the exact spot.
import { C } from './theme';

const LIB = 'https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl';

export const pinHtml = ({ lat, lng }) => `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="${LIB}.css">
<style>
  html,body,#map{margin:0;height:100%;font-family:sans-serif}
  #note{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:${C.mute};background:#E8ECF6}
</style></head>
<body><div id="map"></div><div id="note">Loading map</div>
<script src="${LIB}.js"></script>
<script>
  var note = document.getElementById('note');
  if (!window.maplibregl) note.textContent = 'Map needs internet';
  else try {
    var at = [${Number(lng)}, ${Number(lat)}];
    var map = new maplibregl.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/liberty', center: at, zoom: 16 });
    map.addControl(new maplibregl.NavigationControl());
    var pin = new maplibregl.Marker({ color: '${C.primary}', draggable: true }).setLngLat(at).addTo(map);
    pin.on('dragend', function () {
      var p = pin.getLngLat();
      var message = JSON.stringify({ pin: { lat: p.lat, lng: p.lng } });
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(message);
      else window.parent.postMessage(message, '*');
    });
    map.on('load', function () { note.remove(); });
  } catch (e) { note.textContent = 'Map is not supported on this phone'; }
</script></body></html>`;
