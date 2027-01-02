// Where the school is: search for it, or let the phone find it, then adjust the pin on the map.
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as Location from 'expo-location';
import { Card, T, Button, st } from './kit';
import { C } from './theme';
import { Soft } from './teacher';
import PlaceSearch from './PlaceSearch';
import PinMap from './PinMap';
import { placeAt } from '../places';

export default function SchoolPlace({ at, address, onChange }) {
  const [shown, setShown] = useState(at); // the spot the map was last centred on
  const [guess, setGuess] = useState(null); // found by the phone, waiting for a yes
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const asked = useRef(false);

  const locate = useCallback(async () => {
    setBusy(true);
    setNote('');
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync();
      if (!granted) throw new Error('Location is off for this app. Search for the school instead.');
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const spot = { lat: coords.latitude, lng: coords.longitude };
      const found = await placeAt(spot).catch(() => null);
      setGuess({ ...spot, address: found?.address ?? '' });
      setShown(spot);
    } catch (e) {
      setNote(e.code ? 'Could not find this phone. Search for the school instead.' : e.message);
    }
    setBusy(false);
  }, []);

  // A school with no saved location is looked for straight away.
  useEffect(() => {
    if (at || asked.current) return;
    asked.current = true;
    locate();
  }, [at, locate]);

  const pick = (p) => {
    setGuess(null);
    setShown({ lat: p.lat, lng: p.lng });
    onChange({ lat: p.lat, lng: p.lng }, p.address);
  };
  const move = useCallback(async (spot) => {
    setGuess(null);
    onChange(spot);
    const found = await placeAt(spot).catch(() => null);
    if (found) onChange(spot, found.address);
  }, [onChange]);
  const yes = () => { onChange({ lat: guess.lat, lng: guess.lng }, guess.address); setGuess(null); };

  return (
    <View style={{ gap: 10 }}>
      <T s={17} w="b">School location</T>
      <PlaceSearch label="Search school, street or area" placeholder="Start typing…" near={at} onPick={pick} />
      <Button icon="locate" title={busy ? 'Finding you…' : 'Use my current location'} disabled={busy} onPress={locate} />
      {!!note && <T s={12} c={C.bad}>{note}</T>}
      {shown && <View style={{ borderRadius: 20, overflow: 'hidden' }}><PinMap at={shown} onMove={move} /></View>}
      {guess && (
        <Card style={{ gap: 8, backgroundColor: C.soft }}>
          <T w="b">You are here. Is this your school?</T>
          {!!guess.address && <T s={12} c={C.mute}>{guess.address}</T>}
          <View style={st.row}>
            <View style={{ flex: 1 }}><Button title="Yes, use it" onPress={yes} /></View>
            <Soft title="No" onPress={() => { setGuess(null); setShown(at); }} style={{ backgroundColor: C.card }} />
          </View>
        </Card>
      )}
      {!guess && at && (
        <>
          {!!address && <T s={13} w="m">{address}</T>}
          <T s={12} c={C.mute}>Drag the pin if it is not exact, then press Save.</T>
        </>
      )}
    </View>
  );
}
