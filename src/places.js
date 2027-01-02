// Place suggestions from OpenStreetMap through Photon. The public server is free for light use only:
// https://github.com/komoot/photon. Set EXPO_PUBLIC_GEOCODER_URL to run your own.
const BASE = process.env.EXPO_PUBLIC_GEOCODER_URL || 'https://photon.komoot.io';

const place = ({ properties: p, geometry }) => {
  const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ') || p.city || p.county || 'Unnamed place';
  const rest = [p.street, p.district, p.city, p.state, p.postcode, p.country].filter((x) => x && x !== name);
  const detail = [...new Set(rest)].join(', ');
  const [lng, lat] = geometry.coordinates;
  return { name, detail, address: [name, detail].filter(Boolean).join(', ').slice(0, 200), lat, lng };
};

async function ask(path, signal) {
  const res = await fetch(`${BASE}${path}`, { signal });
  if (!res.ok) throw new Error('Place search is not answering');
  return (await res.json()).features.map(place);
}

// Places near "near" come first when it is given.
export const searchPlaces = (text, near, signal) =>
  ask(`/api/?q=${encodeURIComponent(text)}&limit=5${near ? `&lat=${near.lat}&lon=${near.lng}` : ''}`, signal);

export const placeAt = async ({ lat, lng }) => (await ask(`/reverse?lat=${lat}&lon=${lng}`))[0] ?? null;
