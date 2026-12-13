import type { Action } from "./dom.ts";
import { asset } from "./files.ts";
import { cues, isVoice } from "./dialogue.ts";
// One decoded track works offline and avoids a network round trip per line.
// Discard pending playback if a newer line, a mute or a skip arrives first.
let buffer: Promise<AudioBuffer | null> | null,
  current: AudioBufferSourceNode | null,
  request = 0;
export function prepareVoices(ctx: AudioContext) {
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
export async function playVoice(
  name: string,
  {
    ctx,
    output,
    level,
    duck,
    finished,
  }: {
    ctx: AudioContext;
    output: GainNode;
    level: number;
    duck: (n: number) => void;
    finished?: Action;
  },
) {
  if (!isVoice(name) || !ctx || !level) return false;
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
    finished?.();
  };
  current = voice;
  duck(duration);
  voice.start(ctx.currentTime, offset, duration);
  return true;
}
