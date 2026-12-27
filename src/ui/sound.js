import { createAudioPlayer } from 'expo-audio';

let player;
// Sound is a bonus: never let it break the screen. Follows the phone's silent mode.
export async function playSuccess() {
  try {
    player ??= createAudioPlayer(require('../../assets/success.wav'));
    await player.seekTo(0);
    player.play();
  } catch {}
}
