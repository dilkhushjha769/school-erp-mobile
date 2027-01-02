import { useEffect, useMemo, useRef } from 'react';
import { pinHtml } from './pinHtml';

export default function PinMap({ at, onMove, height = 220 }) {
  const frame = useRef(null);
  const html = useMemo(() => pinHtml(at), [at]);
  useEffect(() => {
    const hear = (e) => { if (e.source === frame.current?.contentWindow) onMove(JSON.parse(e.data).pin); };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [onMove]);
  return <iframe ref={frame} title="School location map" srcDoc={html} style={{ border: 0, width: '100%', height }} />;
}
