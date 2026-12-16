import type { Page } from "@playwright/test";

type BufferStart = (
  node: AudioBufferSourceNode,
  args: Parameters<AudioBufferSourceNode["start"]>,
) => void;

function onBufferStart(observe: BufferStart) {
  const nodes = AudioBufferSourceNode.prototype;
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(
      start,
      node: AudioBufferSourceNode,
      args: Parameters<AudioBufferSourceNode["start"]>,
    ) {
      observe(node, args);
      return Reflect.apply(start, node, args);
    },
  });
}

export type OnBufferStart = typeof onBufferStart;

export function registerBufferStartObserver(
  page: Page,
  setup: (observe: OnBufferStart) => void,
) {
  // Init scripts run in the page. Install the observer and its wrapper together.
  return page.addInitScript({
    content: `(${setup.toString()})(${onBufferStart.toString()});`,
  });
}
