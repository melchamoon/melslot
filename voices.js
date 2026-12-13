import { asset } from "./files.js";
// VOICEVOX Nemo. Offset and length in seconds, including the final duet.
const cues = {
  drum: [0, 1.5467],
  guitar: [1.7467, 1.344],
  duo: [3.2907, 1.4933],
  session: [4.984, 1.4933],
  live: [6.6773, 1.2267],
  encore: [8.104, 1.4187],
  bonus: [9.7227, 0.8533],
  double: [10.776, 1.952],
  episode: [12.928, 2.0907],
  blue: [15.2187, 1.3973],
  premium: [16.816, 1.888],
  chapter0: [18.904, 2.1013],
  chapter1: [21.2053, 2.3787],
  chapter2: [23.784, 5.6107],
  chapter3: [29.5947, 3.232],
  chapter4: [33.0267, 3.232],
  chapter5: [36.4587, 1.6853],
  left: [42.9893, 0.4907],
  center: [43.68, 0.3627],
  right: [44.2427, 0.448],
  start: [44.8907, 1.6213],
  rhythm: [46.712, 0.6827],
  strong: [47.5947, 1.792],
  gold: [49.5867, 1.8987],
  ready: [51.6853, 1.3653],
  finish: [53.2507, 1.888],
  st: [55.3387, 1.2373],
  step: [56.776, 1.8027],
  upper: [58.7787, 1.44],
  chapter6: [38.344, 4.4453],
};
// One decoded track works offline and avoids a network round trip per line.
// Discard pending playback if a newer line, a mute or a skip arrives first.
let buffer,
  current,
  request = 0;
export function prepareVoices(ctx) {
  buffer ??= fetch(asset("audio/voices-ja.mp3"))
    .then((r) => r.arrayBuffer())
    .then((bytes) => ctx.decodeAudioData(bytes))
    .catch(() => {
      buffer = null;
      return null;
    });
  return buffer;
}
export function silenceVoice() {
  request++;
  current?.stop();
  current = null;
}
export function isSpeaking() {
  return !!current;
}
export async function playVoice(name, { ctx, output, level, duck }) {
  if (!Object.hasOwn(cues, name) || !ctx || !level) return false;
  silenceVoice();
  const id = request;
  const clip = await prepareVoices(ctx);
  if (!clip || id !== request || !output.gain.value) return false;
  const [offset, duration] = cues[name];
  const voice = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = level / 100;
  voice.buffer = clip;
  voice.connect(gain).connect(output);
  voice.onended = () => {
    voice.disconnect();
    gain.disconnect();
    if (current === voice) current = null;
  };
  current = voice;
  duck(duration);
  voice.start(ctx.currentTime, offset, duration);
  return true;
}
