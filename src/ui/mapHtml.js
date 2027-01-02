// 3D map page: MapLibre with free OpenFreeMap tiles (OpenStreetMap data, no API key).
import { C } from './theme';

const LIB = 'https://unpkg.com/maplibre-gl@5.24.0/dist/maplibre-gl';

export const mapHtml = (stops) => `<!doctype html>
<html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="${LIB}.css">
<style>
  html,body,#map{margin:0;height:100%;font-family:sans-serif}
  .bus{width:36px;height:36px;border-radius:50%;background:${C.bus};border:3px solid ${C.ink};font-size:20px;display:flex;align-items:center;justify-content:center}
  .stop{width:12px;height:12px;border-radius:50%;background:#fff;border:3px solid ${C.primary}}
  #note{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:${C.mute};background:#E6EEEB}
</style></head>
<body><div id="map"></div><div id="note">Loading map</div>
<script src="${LIB}.js"></script>
<script>
  var stops = ${JSON.stringify(stops).replace(/</g, '\\u003c')};
  var note = document.getElementById('note');
  if (!window.maplibregl) note.textContent = 'Map needs internet';
  else try {
    var line = stops.map(function (s) { return [s.lng, s.lat]; });
    var map = new maplibregl.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/liberty',
      center: line[0], zoom: 15.5, pitch: 60, bearing: -20 });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }));
    var el = function (name, text) { var d = document.createElement('div'); d.className = name; d.textContent = text || ''; return d; };
    stops.forEach(function (s) { new maplibregl.Marker({ element: el('stop') }).setLngLat([s.lng, s.lat]).addTo(map); });
    var bus = new maplibregl.Marker({ element: el('bus', '\\ud83d\\ude8c') }).setLngLat(line[0]).addTo(map);
    var follow = true;
    map.on('dragstart', function () { follow = false; });
    window.moveBus = function (lng, lat) {
      bus.setLngLat([lng, lat]);
      if (follow && !map.isMoving()) map.easeTo({ center: [lng, lat], duration: 450 });
    };
    map.on('load', function () {
      note.remove();
      map.addSource('route', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: line } } });
      map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '${C.primary}', 'line-width': 5 } });
    });
  } catch (e) { note.textContent = '3D map is not supported on this phone'; }
</script></body></html>`;
