import { asset } from "./files.js";
// One audio context for gapless music, cabinet sounds and the drum pads.
let ctx, master, music, fx, source, channel, activeMode, target, noise;
let origin = 0;
const bpm = { normal: 120, cz: 150, rush: 168, bonus: 180, upper: 192 };
function soundtrack(s) {
  if (s.mode === "extra") return "cz";
  if (s.upper && ["rush", "bonus"].includes(s.mode)) return "upper";
  return s.mode;
}
export function beat(s) {
  const mode = soundtrack(s);
  const ms = 60000 / bpm[mode];
  const synced =
    activeMode === mode &&
    ctx?.state === "running" &&
    levels.music &&
    master.gain.value;
  const elapsed = synced
    ? (ctx.currentTime - origin - (ctx.outputLatency || 0)) * 1000
    : performance.now();
  return { phase: elapsed / ms, ms };
}
const loops = new Map();
const synth = window.speechSynthesis;
const calls = {
  drum: "フィルイン、いくよ！",
  guitar: "ギター、お願い！",
  duo: "一緒に、合わせよう！",
  session: "セッション、スタート！",
  live: "ライブ、ラッシュ！",
  encore: "アンコール、いくよ！",
  bonus: "フルコンボ！",
  double: "二人そろって、ダブルボーナス！",
  episode: "最後の一音まで、一緒に！",
  blue: "ギターソロ、いくよ！",
  premium: "やったね！エクセレント！",
};
export const levels = { music: 36, fx: 65, voice: 65 };
export function syncSound(on, s) {
  const mode = soundtrack(s);
  if (!ctx || ctx.state === "closed") return;
  if (!on || document.hidden) {
    master.gain.value = 0;
    synth?.cancel();
    ctx.suspend().catch(() => {});
    return;
  }
  if (ctx.state !== "running") ctx.resume().catch(() => {});
  master.gain.value = 0.76;
  music.gain.cancelScheduledValues(ctx.currentTime);
  music.gain.setTargetAtTime(levels.music / 100, ctx.currentTime, 0.04);
  fx.gain.value = levels.fx / 100;

  target = mode;
  if (activeMode === mode || !levels.music) return;
  if (!loops.has(mode))
    loops.set(
      mode,
      fetch(asset("audio/" + mode + ".mp3"))
        .then((r) => r.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data)),
    );
  loops
    .get(mode)
    .then((buffer) => {
      if (mode !== target || activeMode === mode) return;
      const now = ctx.currentTime;
      if (source) {
        channel.gain.cancelScheduledValues(now);
        channel.gain.setTargetAtTime(0, now, 0.04);
        source.stop(now + 0.25);
      }
      channel = ctx.createGain();
      channel.connect(music);
      channel.gain.setValueAtTime(0, now);
      channel.gain.linearRampToValueAtTime(1, now + 0.12);
      source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(channel);
      origin = ctx.currentTime;
      source.start(origin);
      activeMode = mode;
    })
    .catch(() => loops.delete(mode));
}
export function unlock(on, s) {
  if (!on || !window.AudioContext) return;
  if (!ctx) {
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.connect(ctx.destination);
      music = ctx.createGain();
      music.connect(master);
      fx = ctx.createGain();
      fx.connect(master);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
      return;
    }
  }
  syncSound(on, s);
}
function envelope(node, when, duration, volume) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, when);
  gain.gain.linearRampToValueAtTime(volume, when + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  node.connect(gain).connect(fx);
}
function tone(
  pitch,
  volume = 0.35,
  duration = 0.28,
  delay = 0,
  end = pitch,
  type = "triangle",
) {
  if (!ctx || !master.gain.value) return;
  const note = ctx.createOscillator(),
    now = ctx.currentTime + delay;
  note.type = type;
  note.frequency.setValueAtTime(pitch, now);
  note.frequency.exponentialRampToValueAtTime(end, now + duration * 0.3);
  envelope(note, now, duration, volume);
  note.start(now);
  note.stop(now + duration);
}
function hiss(frequency, duration, volume, delay = 0) {
  if (!ctx || !master.gain.value) return;
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter();
  src.buffer = noise;
  filter.type = "highpass";
  filter.frequency.value = frequency;
  const now = ctx.currentTime + delay;
  src.connect(filter);
  envelope(filter, now, duration, volume);
  src.start(now);
  src.stop(now + duration);
}
export function pad(i) {
  if (i === 0) {
    tone(185, 0.92, 0.27, 0, 46, "sine");
    hiss(3000, 0.04, 0.22);
  }
  if (i === 1) {
    tone(240, 0.55, 0.17, 0, 172);
    hiss(1200, 0.25, 0.6);
  }
  if (i === 2) {
    hiss(5900, 0.48, 0.5);
    tone(3170, 0.07, 0.14, 0, 3180);
  }
}
export function lever() {
  hiss(920, 0.12, 0.24);
  tone(140, 0.5, 0.17, 0, 72);
  tone(392, 0.22, 0.2, 0.06, 784);
}
export function chime(type) {
  const notes = {
    drum: [220, 330, 392, 494, 587],
    guitar: [392, 523, 659, 784, 1047],
    duo: [330, 392, 523, 659, 784, 988, 1319],
    bell: [988, 1319, 1568],
    replay: [784, 523],
    session: [330, 494, 659, 988],
    live: [392, 494, 587, 784, 988, 1175],
    bonus: [523, 659, 784, 1047, 1318, 1568, 2093],
    double: [523, 784, 1047, 659, 988, 1318, 784, 1175, 1568],
    episode: [330, 494, 659, 740, 880, 988, 1175],
    blue: [294, 349, 440, 523, 587, 698, 880, 1047, 1175, 1397],
    encore: [659, 784, 880, 988, 1175, 1318],
    premium: [262, 330, 392, 523, 659, 784, 1047, 1318, 1568, 2093],
  }[type] || [660, 880];
  notes.forEach((pitch, i) => tone(pitch, 0.28, 0.52, i * 0.078));
  if (calls[type]) {
    hiss(4700, 0.95, 0.25, 0.12);
    speak(calls[type]);
  }
}
export function speak(text) {
  if (
    !ctx ||
    !master.gain.value ||
    !synth ||
    !levels.voice ||
    !window.SpeechSynthesisUtterance
  )
    return;
  const now = ctx.currentTime;
  music.gain.cancelScheduledValues(now);
  music.gain.setTargetAtTime(levels.music / 260, now, 0.025);
  music.gain.setTargetAtTime(levels.music / 100, now + 1.25, 0.18);
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ja-JP";
  const local = synth
    .getVoices()
    .find((v) => v.localService && v.lang.startsWith("ja"));
  if (local) utterance.voice = local;
  utterance.volume = levels.voice / 100;
  utterance.pitch = 1.28;
  utterance.rate = 1.12;
  synth.cancel();
  synth.speak(utterance);
}
// The freeze, fill and downbeat are keyed to playback time, so buffering
// or backgrounding the tab can't move the fanfare ahead of the picture.
export function movieScore(cue) {
  if (!ctx) return;
  const now = ctx.currentTime;
  switch (cue) {
    case "freeze":
      music.gain.cancelScheduledValues(now);
      music.gain.setTargetAtTime(0, now, 0.045);
      tone(190, 0.24, 0.65, 0, 36, "sine");
      break;
    case "intro":
      tone(70, 0.72, 1.35, 0, 39, "sine");
      hiss(4600, 0.8, 0.55);
      break;
    case "fill":
      for (let i = 0; i < 8; i++) {
        const pitch = 315 - 18 * i;
        tone(pitch, 0.36, 0.2, 0.096 * i, pitch * 0.53);
        hiss(1200, 0.085, 0.24, i * 0.096);
      }
      break;
    case "bend":
      tone(659, 0.19, 0.5, 0, 784, "sawtooth");
      tone(988, 0.09, 0.5, 0, 1175);
      hiss(3100, 0.12, 0.25);
      break;
    case "award":
      tone(100, 0.7, 0.41, 0, 43, "sine");
      hiss(3150, 0.8, 0.58);
      [523, 784, 1047, 1319].forEach((f, i) => tone(f, 0.21, 0.72, i * 0.06));
      break;
    case "downbeat":
      music.gain.setTargetAtTime(levels.music / 100, now, 0.1);
      tone(175, 0.75, 0.43, 0, 40, "sine");
      hiss(2600, 1, 0.6);
      chime("premium");
      break;
    case "end":
      music.gain.cancelScheduledValues(now);
      music.gain.setTargetAtTime(levels.music / 100, now, 0.15);
      break;
  }
}
