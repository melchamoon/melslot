import type { CDPSession, Page } from "@playwright/test";

export const sampleRate = 48000;
const renderSeconds = 90;

export interface AudioEvent {
  time: number;
  node: number;
  operation: string;
  values: (number | string)[];
  sound?: { name: string; kind: "SE" | "BGM" };
}
interface IntroductionAudio {
  begin(): void;
  seal(from: number, seconds: number): void;
  result?: Promise<{ wav: string; events: AudioEvent[] }>;
}

declare global {
  interface Window {
    introductionAudio?: IntroductionAudio;
  }
}

// Record Web Audio operations on the same virtual clock as the pictures.
// The native offline graph is rendered only after the last frame.
export function installAudio({
  rate,
  duration,
}: {
  rate: number;
  duration: number;
}) {
  const labels = new WeakMap<AudioNode, NonNullable<AudioEvent["sound"]>>();
  window.addEventListener("melslot-audio-source", (event) => {
    if (event instanceof CustomEvent) {
      const { source, name, kind } = event.detail;
      labels.set(source, { name, kind });
    }
  });
  window.AudioContext = new Proxy(window.AudioContext, {
    construct() {
      const context = new OfflineAudioContext(2, rate * duration, rate);
      const createGate = context.createGain.bind(context);
      const suspendRender = context.suspend.bind(context);
      const resumeRender = context.resume.bind(context);
      let origin: number | undefined;
      let state: AudioContextState = "suspended";
      let finished = false;
      let sequence = 0;
      const events: AudioEvent[] = [];
      const actions: { time: number; apply: () => void }[] = [];
      const now = () =>
        origin === undefined
          ? 0
          : Math.max(0, (performance.now() - origin) / 1000);
      function log(
        node: number,
        operation: string,
        values: AudioEvent["values"],
        apply: () => void,
        sound?: AudioEvent["sound"],
      ) {
        if (finished) return;
        const time = now();
        events.push({ time, node, operation, values, sound });
        actions.push({ time, apply });
      }

      type Automation = {
        kind: string;
        at: number;
        value: number;
        constant?: number;
      };
      function parameter(param: AudioParam, id: number, name: string) {
        const initial = param.value;
        let automation: Automation[] = [];
        function valueAt(time: number) {
          let value = initial;
          let previous: Automation = { kind: "setValueAtTime", at: 0, value };
          for (const event of automation) {
            if (time < event.at) {
              if (event.kind === "linearRampToValueAtTime") {
                return (
                  value +
                  ((event.value - value) * (time - previous.at)) /
                    (event.at - previous.at)
                );
              }
              if (event.kind === "exponentialRampToValueAtTime") {
                return (
                  value *
                  Math.pow(
                    event.value / value,
                    (time - previous.at) / (event.at - previous.at),
                  )
                );
              }
              break;
            }
            if (previous.kind === "setTargetAtTime")
              value =
                previous.value +
                (value - previous.value) *
                  Math.exp(-(event.at - previous.at) / previous.constant!);
            if (event.kind !== "setTargetAtTime") value = event.value;
            previous = event;
          }
          return previous.kind === "setTargetAtTime"
            ? previous.value +
                (value - previous.value) *
                  Math.exp(-(time - previous.at) / previous.constant!)
            : value;
        }
        function schedule(
          kind: string,
          value: number,
          at: number,
          constant?: number,
        ) {
          automation.push({ kind, at, value, constant });
          automation.sort((a, b) => a.at - b.at);
          const args =
            constant === undefined ? [value, at] : [value, at, constant];
          log(id, name + "." + kind, args, () =>
            Reflect.apply(Reflect.get(param, kind), param, args),
          );
        }
        return new Proxy(param, {
          get(target, key) {
            if (key === "value") return valueAt(now());
            if (key === "cancelScheduledValues")
              return (at: number) => {
                automation = automation.filter((event) => event.at < at);
                log(id, name + "." + key, [at], () =>
                  target.cancelScheduledValues(at),
                );
              };
            if (
              typeof key === "string" &&
              [
                "setValueAtTime",
                "linearRampToValueAtTime",
                "exponentialRampToValueAtTime",
                "setTargetAtTime",
              ].includes(key)
            )
              return (value: number, at: number, constant?: number) =>
                schedule(key, value, at, constant);
            return Reflect.get(target, key, target);
          },
          set(target, key, value) {
            if (key === "value") {
              schedule("setValueAtTime", value, now());
              return true;
            }
            return Reflect.set(target, key, value, target);
          },
        });
      }

      const nodes = new WeakMap<AudioNode, { native: AudioNode; id: number }>();
      function wrap<T extends AudioNode>(node: T, kind: string): T {
        const id = sequence++;
        log(id, "create", [kind], () => {});
        const params = new Map<string, AudioParam>();
        const links = new Map<AudioNode, GainNode>();
        let endTimer: ReturnType<typeof setTimeout> | undefined;
        let endAt = Infinity;
        let ended = false;
        let onended: ((event: Event) => void) | null = null;
        function scheduleEnd(at: number) {
          clearTimeout(endTimer);
          endAt = at;
          if (!Number.isFinite(at)) return;
          endTimer = setTimeout(
            () => {
              ended = true;
              onended?.(new Event("ended"));
            },
            Math.max(0, (at - now()) * 1000),
          );
        }
        const proxy = new Proxy(node, {
          get(target, key) {
            if (key === "context") return context;
            if (key === "connect")
              return (destination: AudioNode) => {
                const other = nodes.get(destination);
                if (!other) throw Error("Untracked audio destination");
                if (!links.has(destination)) {
                  const gate = createGate();
                  const at = now();
                  links.set(destination, gate);
                  log(id, "connect", [other.id], () => {
                    gate.gain.value = 0;
                    gate.gain.setValueAtTime(1, at);
                    target.connect(gate).connect(other.native);
                  });
                }
                return destination;
              };
            if (key === "disconnect")
              return () => {
                const at = now();
                for (const [destination, gate] of links) {
                  log(id, "disconnect", [nodes.get(destination)!.id], () =>
                    gate.gain.setValueAtTime(0, at),
                  );
                }
                links.clear();
              };
            if (key === "start" && target instanceof AudioScheduledSourceNode)
              return (when = 0, ...args: number[]) => {
                const at = Math.max(now(), when);
                log(
                  id,
                  "start",
                  [at, ...args],
                  () =>
                    Reflect.apply(Reflect.get(target, "start"), target, [
                      at,
                      ...args,
                    ]),
                  labels.get(proxy),
                );
                if (
                  target instanceof AudioBufferSourceNode &&
                  target.buffer &&
                  !target.loop
                )
                  scheduleEnd(
                    at +
                      Math.min(
                        args[1] ?? Infinity,
                        Math.max(0, target.buffer.duration - (args[0] ?? 0)),
                      ) /
                        (params.get("playbackRate")?.value ?? 1),
                  );
              };
            if (key === "stop" && target instanceof AudioScheduledSourceNode)
              return (when = 0) => {
                if (ended) return;
                const at = Math.max(now(), when);
                log(id, "stop", [at], () => target.stop(at), labels.get(proxy));
                scheduleEnd(Math.min(at, endAt));
              };
            if (key === "onended") return onended;
            const value = Reflect.get(target, key, target);
            if (value instanceof AudioParam && typeof key === "string") {
              if (!params.has(key)) params.set(key, parameter(value, id, key));
              return params.get(key);
            }
            return typeof value === "function" ? value.bind(target) : value;
          },
          set(target, key, value) {
            if (key === "onended") {
              onended = value;
              return true;
            }
            if (finished) return true;
            // These source properties are initialized once before start().
            const details =
              value instanceof AudioBuffer
                ? ["buffer", value.duration, value.sampleRate]
                : typeof value === "number" || typeof value === "string"
                  ? [value]
                  : [String(value instanceof Float32Array ? "curve" : value)];
            log(id, String(key), details, () => {});
            return Reflect.set(target, key, value, target);
          },
        });
        nodes.set(proxy, { native: node, id });
        return proxy;
      }

      const destination = wrap(context.destination, "destination");
      Object.defineProperties(context, {
        currentTime: { get: now },
        state: { get: () => state },
        outputLatency: { value: 0 },
        baseLatency: { value: 0 },
        getOutputTimestamp: {
          value: () => ({
            contextTime: now(),
            performanceTime: performance.now(),
          }),
        },
        destination: { value: destination },
        suspend: {
          value: async () => {
            state = "suspended";
          },
        },
        resume: {
          value: async () => {
            state = "running";
          },
        },
      });
      for (const kind of [
        "createGain",
        "createBufferSource",
        "createOscillator",
        "createBiquadFilter",
        "createStereoPanner",
        "createWaveShaper",
      ] as const) {
        const create = context[kind].bind(context);
        Object.defineProperty(context, kind, {
          value: () => wrap(create(), kind),
        });
      }
      window.introductionAudio = {
        begin() {
          if (state !== "running") throw Error("Game audio did not start");
          origin = performance.now();
        },
        seal(from, seconds) {
          this.result = render(from, seconds);
        },
      };
      async function render(from: number, seconds: number) {
        finished = true;
        // Apply operations just before their render quantum. In particular,
        // a later cancelScheduledValues must not erase a ramp already heard.
        const groups = new Map<number, (() => void)[]>();
        for (const action of actions) {
          const quantum = Math.floor((action.time * rate) / 128);
          const group = groups.get(quantum) ?? [];
          group.push(action.apply);
          groups.set(quantum, group);
        }
        for (const apply of groups.get(0) ?? []) apply();
        groups.delete(0);
        const pending = [...groups].map(([quantum, apply]) => ({
          apply,
          stopped: suspendRender((quantum * 128 + 0.5) / rate),
        }));
        const rendered = context.startRendering();
        for (const group of pending) {
          await group.stopped;
          for (const apply of group.apply) apply();
          await resumeRender();
        }
        const audio = await rendered;
        const start = Math.round(from * rate);
        const frames = Math.round(seconds * rate);
        if (start + frames > audio.length)
          throw Error("Audio exceeds offline render length");
        const bytes = new ArrayBuffer(44 + frames * 4);
        const view = new DataView(bytes);
        const tag = (offset: number, value: string) => {
          for (let i = 0; i < value.length; i++)
            view.setUint8(offset + i, value.charCodeAt(i));
        };
        tag(0, "RIFF");
        view.setUint32(4, bytes.byteLength - 8, true);
        tag(8, "WAVE");
        tag(12, "fmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 2, true);
        view.setUint32(24, rate, true);
        view.setUint32(28, rate * 4, true);
        view.setUint16(32, 4, true);
        view.setUint16(34, 16, true);
        tag(36, "data");
        view.setUint32(40, frames * 4, true);
        let peak = 0;
        for (let channel = 0; channel < 2; channel++) {
          const data = audio.getChannelData(channel);
          for (let i = 0; i < frames; i++) {
            const value = data[start + i];
            peak = Math.max(peak, Math.abs(value));
            view.setInt16(
              44 + i * 4 + channel * 2,
              Math.round(Math.max(-1, Math.min(1, value)) * 32767),
              true,
            );
          }
        }
        if (peak < 0.001) throw Error("Game audio is silent");
        const wav = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string")
              resolve(reader.result.split(",")[1]);
            else reject(Error("Could not read mixed audio"));
          };
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(new Blob([bytes], { type: "audio/wav" }));
        });
        return { wav, events };
      }
      return context;
    },
  });
}

export const audioOptions = { rate: sampleRate, duration: renderSeconds };

export async function readAudio(
  page: Page,
  client: CDPSession,
  from: number,
  seconds: number,
) {
  // The completion event of OfflineAudioContext and FileReader needs the
  // browser task queue. Release virtual time after sealing the operation log.
  await page.evaluate(
    (range) => window.introductionAudio!.seal(range.from, range.seconds),
    { from, seconds },
  );
  await client.send("Emulation.setVirtualTimePolicy", { policy: "advance" });
  const { wav, events } = await page.evaluate(
    () => window.introductionAudio!.result!,
  );
  return { audio: Buffer.from(wav, "base64"), events };
}
