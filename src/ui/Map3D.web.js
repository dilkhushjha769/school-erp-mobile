import { useEffect, useMemo, useRef } from 'react';
import { mapHtml } from './mapHtml';

export default function Map3D({ stops, position, height = 340 }) {
  const frame = useRef(null);
  const html = useMemo(() => mapHtml(stops), [stops]);
  useEffect(() => { frame.current?.contentWindow?.moveBus?.(position.lng, position.lat); }, [position.lng, position.lat]);
  return <iframe ref={frame} title="Bus route map" srcDoc={html} style={{ border: 0, width: '100%', height }} />;
}
