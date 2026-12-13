// Runs inside the test page. Keep the real calls and capture their schedule.
declare global {
  interface Window {
    filmEvents: [number, number][];
    cues: [number, number][];
    lines: [number, number][];
    starts: [number, number, number][];
    clocks: [number, number][];
    metronome: AudioContext;
  }
}
export function listenForAudio() {
  window.filmEvents = [];
  window.cues = [];
  window.lines = [];
  window.starts = [];
  const nodes = AudioBufferSourceNode.prototype;
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(
      start,
      source: AudioBufferSourceNode,
      args: Parameters<AudioBufferSourceNode["start"]>,
    ) {
      const length = source.buffer?.duration ?? 0;
      const [, offset = 0, duration = 0] = args;
      if (length > 60 || source.loop) window.filmEvents.push([length, offset]);
      if (length > 60 && duration) {
        window.cues.push([offset, duration]);
        window.lines.push([
          offset,
          document.querySelector("video")?.currentTime ?? 0,
        ]);
      }
      if (length > 19 && length < 40 && !source.loop)
        window.starts.push([source.playbackRate.value, offset, duration]);
      return Reflect.apply(start, source, args);
    },
  });
}
export function listenForClicks() {
  window.clocks = [];
  const nodes = OscillatorNode.prototype;
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(
      start,
      source: OscillatorNode,
      args: Parameters<OscillatorNode["start"]>,
    ) {
      const hz = source.frequency.value;
      if (
        (hz === 1670 || hz === 1230) &&
        source.context instanceof AudioContext
      ) {
        window.clocks.push([args[0] ?? 0, hz]);
        window.metronome = source.context;
      }
      return Reflect.apply(start, source, args);
    },
  });
}
