// Runs inside the test page. Keep the real calls and capture their schedule.
declare global {
  interface Window {
    filmEvents: [number, number][];
    lines: [string, number][];
    clocks: [number, number][];
    metronome: AudioContext;
  }
}
export function listenForAudio() {
  window.filmEvents = [];
  window.lines = [];
  new MutationObserver((changes) => {
    for (const record of changes) {
      const box = record.target;
      if (!(box instanceof HTMLElement) || box.id !== "filmLine") continue;
      const text = Array.from(record.addedNodes).find(
        (node) => node.nodeType === Node.TEXT_NODE,
      )?.textContent;
      if (!text) continue;
      const film = document.querySelector<HTMLVideoElement>(".lcd>video");
      window.lines.push([text, film?.currentTime ?? 0]);
    }
  }).observe(document, { childList: true, subtree: true });
  const nodes = AudioBufferSourceNode.prototype;
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(
      start,
      source: AudioBufferSourceNode,
      args: Parameters<AudioBufferSourceNode["start"]>,
    ) {
      const length = source.buffer?.duration ?? 0;
      const [, offset = 0] = args;
      if (source.loop) window.filmEvents.push([length, offset]);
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
