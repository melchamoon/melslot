import type { Page } from "@playwright/test";
import { cues, type Cue } from "../src/sample-bank.ts";
import { readBanks } from "../tools/read-banks.ts";
import { sampleInputs } from "../tools/sound-inputs.ts";
import { expect } from "./fixtures.ts";

// The build recipe, packaged bank and the actual gain at source.start are
// independent checks. The bank stores whole percent, Web Audio uses Float32.
export const expectedGain = (key: Cue) => sampleInputs[key][1] / 100;
// A line rises with the song of its scene. No other cue ever does.
const lifts = (key: Cue) =>
  key === "dialogue" || key === "hotDialogue" ? [1, 1.4, 2.5, 3] : [1];

// Several effects last 2, 5, 7 or 10 seconds at the same bit rate. Duration,
// encoded size and gain cannot distinguish them. Pick a discriminating word from
// the packed banks once per worker. No source files or private paths.
// Identical clips, if two cues ever reuse one, share a word.
// The bank decodes them in its record order, so name them by call order.
type Catalog = Record<number, { at: number; keys: Record<number, Cue[]> }>;
const same = (a: DataView, b: DataView) =>
  a.byteLength === b.byteLength &&
  new Uint8Array(a.buffer, a.byteOffset, a.byteLength).every(
    (v, i) => v === b.getUint8(i),
  );
async function catalog() {
  const bank = await readBanks(
    async (data) => new DataView(data),
    (pcm) => pcm,
  );
  const groups = new Map<number, [Cue, DataView][]>();
  for (const [key, { buffer, level }] of bank) {
    expect(level, key).toBe(expectedGain(key));
    if (key === "reelStop") continue;
    const group = groups.get(buffer.byteLength) ?? [];
    group.push([key, buffer]);
    groups.set(buffer.byteLength, group);
  }
  const result: Catalog = {};
  for (const [size, group] of groups) {
    const clips: [Cue[], DataView][] = [];
    for (const [key, buffer] of group) {
      const twin = clips.find(([, other]) => same(buffer, other));
      if (twin) twin[0].push(key);
      else clips.push([[key], buffer]);
    }
    let at = 44;
    for (; at + 4 <= size; at += 4) {
      const keys: Record<number, Cue[]> = {};
      for (const [names, buffer] of clips) keys[buffer.getUint32(at)] = names;
      if (Object.keys(keys).length === clips.length) {
        result[size] = { at, keys };
        break;
      }
    }
    if (!result[size])
      throw Error("Cannot distinguish the " + size + " byte effects");
  }
  return result;
}

interface Take {
  key: Cue;
  at: number;
  gain: number;
  offset: number;
  stop?: number;
  fade?: number;
}
interface Strike {
  cue: string;
  at: number;
}
interface Trace {
  name: (data: AudioBuffer | null) => Cue | undefined;
  decoded: Partial<
    Record<Cue, { seconds: number; channels: number; rate: number }>
  >;
  played: Take[];
  /** The SKY BONUS stages strike the samples at levels of their own. */
  strikes: Strike[];
  muted: boolean;
}
declare global {
  interface Window {
    takes: Trace;
  }
}

function observe(signatures: Catalog) {
  const known = new WeakMap<AudioBuffer, Cue>();
  const trace: Trace = (window.takes = {
    name(data) {
      if (!data) return undefined;
      const decoded = known.get(data);
      if (decoded) return decoded;
      if (
        data.length === 88200 &&
        data.sampleRate === 44100 &&
        data.numberOfChannels === 2
      )
        return "reelStop";
      return undefined;
    },
    decoded: {},
    played: [],
    strikes: [],
    muted: true,
  });
  const staged = new WeakMap<AudioBufferSourceNode, string>();
  window.addEventListener("melslot-audio-source", (event) => {
    if (!(event instanceof CustomEvent)) return;
    const { source, name, kind } = event.detail;
    if (kind === "SE" && name.startsWith("sky-"))
      staged.set(source, name.slice(4));
  });
  const calls = new Map<Cue[], number>();
  const decoder = OfflineAudioContext.prototype;
  decoder.decodeAudioData = new Proxy(Reflect.get(decoder, "decodeAudioData"), {
    apply(fn, ctx: OfflineAudioContext, args: [ArrayBuffer]) {
      const profile = signatures[args[0].byteLength];
      const names = profile?.keys[new DataView(args[0]).getUint32(profile.at)];
      const n = names ? (calls.get(names) ?? 0) : 0;
      if (names) calls.set(names, n + 1);
      const key = names?.[Math.min(n, names.length - 1)];
      const decoded: Promise<AudioBuffer> = Reflect.apply(fn, ctx, args);
      if (!key) return decoded;
      return decoded.then((b) => {
        known.set(b, key);
        trace.decoded[key] = {
          seconds: b.duration,
          channels: b.numberOfChannels,
          rate: b.sampleRate,
        };
        return b;
      });
    },
  });
  const bus = new WeakMap<AudioBufferSourceNode, GainNode>();
  // WebKit drops an AudioParam wrapper the page does not hold, and the next
  // `gain` read returns a fresh object. Hold the bus gain from connect on.
  const gains = new WeakMap<AudioBufferSourceNode, AudioParam>();
  const active = new WeakMap<AudioBufferSourceNode, Take>();
  // A fade holds the gain at the context time the player read, then ramps
  // to zero. Measure the stop against that time: currentTime read here can
  // already be a render callback later on a loaded runner.
  const held = new WeakMap<AudioParam, number>();
  const param = AudioParam.prototype;
  param.setValueAtTime = new Proxy(Reflect.get(param, "setValueAtTime"), {
    apply(fn, target: AudioParam, args: [number, number]) {
      held.set(target, args[1]);
      return Reflect.apply(fn, target, args);
    },
  });
  const nodes = AudioBufferSourceNode.prototype;
  nodes.connect = new Proxy(Reflect.get(nodes, "connect"), {
    apply(fn, node: AudioBufferSourceNode, args: [AudioNode]) {
      if (args[0] instanceof GainNode) {
        bus.set(node, args[0]);
        gains.set(node, args[0].gain);
      }
      return Reflect.apply(fn, node, args);
    },
  });
  nodes.start = new Proxy(Reflect.get(nodes, "start"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const cue = staged.get(node);
      const key = cue ? undefined : trace.name(node.buffer);
      if (cue || (key && !node.loop)) {
        const dest = node.context.destination;
        trace.muted &&= dest instanceof GainNode && dest.gain.value === 0;
      }
      const delay = Math.max(0, (args[0] ?? 0) - node.context.currentTime);
      const at = performance.now() + delay * 1000;
      if (cue) trace.strikes.push({ cue, at });
      if (key && !node.loop) {
        const start: Take = {
          key,
          at,
          gain: bus.get(node)?.gain.value ?? 0,
          offset: args[1] ?? 0,
        };
        active.set(node, start);
        trace.played.push(start);
      }
      return Reflect.apply(fn, node, args);
    },
  });
  nodes.stop = new Proxy(Reflect.get(nodes, "stop"), {
    apply(fn, node: AudioBufferSourceNode, args: number[]) {
      const take = active.get(node);
      if (take) {
        take.stop = performance.now();
        const gain = gains.get(node);
        const from = gain && held.get(gain);
        take.fade =
          args[0] === undefined
            ? 0
            : Math.max(0, args[0] - (from ?? node.context.currentTime));
      }
      return Reflect.apply(fn, node, args);
    },
  });
}

let lookup: Promise<Catalog> | undefined;
export async function observeTakes(page: Page) {
  lookup ??= catalog();
  await page.addInitScript(observe, await lookup);
}
/**
 * While the effects are off, only the basic ones are there. A loaded runner
 * that draws a restored title at the same time takes over 5s to decode them.
 */
export async function readyTakes(page: Page, keys: readonly Cue[] = cues) {
  await expect
    .poll(() => page.evaluate(() => Object.keys(window.takes.decoded).sort()), {
      timeout: 20000,
    })
    .toEqual(keys.filter((key) => key !== "reelStop").sort());
}
export async function playLog(page: Page) {
  const log = await page.evaluate(() => ({
    muted: window.takes.muted,
    plays: window.takes.played,
  }));
  expect(log.muted).toBe(true);
  const mismatches = log.plays.filter(
    ({ key, gain }) =>
      !lifts(key).some(
        (lift) => Math.abs(gain - expectedGain(key) * lift) < 0.000005,
      ),
  );
  expect(mismatches, "SEの再生ゲインと音源設定の差").toEqual([]);
  return log.plays;
}
/** What the SKY BONUS stages have booked. Only the local build names it. */
export async function strikeLog(page: Page) {
  const { muted, strikes } = await page.evaluate(() => window.takes);
  expect(muted).toBe(true);
  return strikes;
}
