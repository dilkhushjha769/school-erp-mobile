// A web page served over https cannot show the school's http stream; the phone app can.
export default function LiveView({ url, onError }) {
  return <img src={url} onError={onError} alt="Live class camera" style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />;
}
