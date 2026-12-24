import type { BrowserContext, Page, Request, TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { freemem, loadavg, totalmem } from "node:os";
import { join } from "node:path";

// Records what a failed attempt leaves behind without touching passing tests.
// Network data keeps URLs, status and timing only: response bodies would put
// private audio into CI artifacts.

const keep = 80;
const ansi = new RegExp(String.fromCharCode(27) + "\\[[0-9;]*m", "g");
const heartbeat = "[e2e-heartbeat]";
const probeTimeout = 3000;

declare global {
  interface Window {
    e2eAudioContexts?: AudioContext[];
    e2eMediaEvents?: unknown[][];
  }
}

type Probe = (page: Page) => Promise<unknown>;
const probes = new Map<string, Probe>();

// Specs add their own state to the failure record of the current test,
// e.g. the loops in play. Register inside the test or a beforeEach hook.
export function diagnose(name: string, probe: Probe) {
  probes.set(name, probe);
}

// Runs in the page. Holds native timers so page.clock cannot stop the beat.
// Each beat carries the audio and media state, so a page that stops
// answering still leaves what it was doing just before.
export function watchPage({
  tag,
  zeroLatency,
}: {
  tag: string;
  zeroLatency: boolean;
}) {
  const every = window.setInterval.bind(window);
  const now = performance.now.bind(performance);
  const debug = console.debug.bind(console);
  const contexts: AudioContext[] = [];
  const time = (t: number) => Math.round(t * 100) / 100;
  // A film can report that it plays while its picture stands still. What it
  // waited for, and whether a seek ever ended, only shows in these events.
  const events: unknown[][] = (window.e2eMediaEvents = []);
  for (const type of [
    "loadstart",
    "loadeddata",
    "canplaythrough",
    "play",
    "playing",
    "pause",
    "waiting",
    "stalled",
    "suspend",
    "seeking",
    "seeked",
    "ratechange",
    "ended",
    "emptied",
    "error",
  ])
    document.addEventListener(
      type,
      ({ target: m }) => {
        if (!(m instanceof HTMLMediaElement)) return;
        const name = m.getAttribute("src")?.split("/").pop()?.slice(0, 40);
        events.push([
          Math.round(now()),
          type,
          name,
          time(m.currentTime),
          m.readyState,
        ]);
        if (events.length > 120) events.shift();
      },
      true,
    );
  every(() => {
    const media = [...document.querySelectorAll("audio, video")]
      .filter((m) => m instanceof HTMLMediaElement)
      .slice(0, 4)
      .map((m) => [m.paused, m.readyState, time(m.currentTime)]);
    const audio = contexts.map((c) => [c.state, time(c.currentTime)]);
    debug(
      tag +
        JSON.stringify({ t: Math.round(now()), audio, media, latencyReads }),
    );
  }, 1000);
  let latencyReads = 0;
  const Base = window.AudioContext;
  if (!Base) return;
  // Firefox before 164 can deadlock on Linux with PulseAudio while the page
  // reads the output latency (Mozilla bug 2087988). Firefox tests read 0
  // instead, without asking the audio server. The output timestamp asks for the
  // same latency inside the browser, past the getter below.
  let owner: object | null = Base.prototype;
  while (owner && !Object.getOwnPropertyDescriptor(owner, "outputLatency"))
    owner = Object.getPrototypeOf(owner);
  const latency =
    owner && Object.getOwnPropertyDescriptor(owner, "outputLatency");
  if (owner && latency?.get) {
    const read = Reflect.get(latency, "get") ?? (() => 0);
    Object.defineProperty(owner, "outputLatency", {
      ...latency,
      get(this: AudioContext): number {
        latencyReads++;
        return zeroLatency ? 0 : Number(Reflect.apply(read, this, []));
      },
    });
  }
  if (zeroLatency)
    Base.prototype.getOutputTimestamp = function (this: AudioContext) {
      return { contextTime: this.currentTime, performanceTime: now() };
    };
  window.e2eAudioContexts = contexts;
  window.AudioContext = class extends Base {
    constructor(options?: AudioContextOptions) {
      super(options);
      contexts.push(this);
    }
  };
}

function bounded<T>(list: T[], item: T) {
  list.push(item);
  if (list.length > keep) list.shift();
}

// With DEBUG=pw:browser, Playwright writes what the browser process says and
// how it exits to the error stream of the worker. Keep the last lines for a
// browser that dies, instead of filling the CI log with every launch.
const browserLog: string[] = [];
if (process.env.TEST_WORKER_INDEX !== undefined)
  process.stderr.write = new Proxy(Reflect.get(process.stderr, "write"), {
    apply(write, stream, args: [string | Uint8Array]) {
      const text = String(args[0]);
      if (!text.includes("pw:browser"))
        return Reflect.apply(write, stream, args);
      bounded(browserLog, text.replace(ansi, "").trim().slice(0, 1000));
      return true;
    },
  });

// Why the browser or a page of it died: its last words, the signal and the
// fault address the kernel noted, and what the crash handler of Ubuntu saw.
async function deadBrowser() {
  // The connection breaks before the process has exited.
  for (let i = 0; i < 20; i++) {
    if (browserLog.some((line) => line.includes("process did exit"))) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const run = (args: string[]) => {
    try {
      return execFileSync("sudo", ["-n", ...args], {
        encoding: "utf8",
        timeout: 3000,
        stdio: ["ignore", "pipe", "pipe"],
      })
        .trim()
        .split("\n")
        .slice(-20);
    } catch (error) {
      return "error: " + String(error).slice(0, 300);
    }
  };
  const linux = process.platform === "linux" && process.env.CI;
  return {
    log: browserLog,
    kernel: linux ? run(["dmesg", "-T"]) : undefined,
    apport: linux ? run(["cat", "/var/log/apport.log"]) : undefined,
  };
}

function within<T>(work: Promise<T>, ms = probeTimeout) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work.then((value) => ({ value })),
    new Promise<{ error: string }>((resolve) => {
      timer = setTimeout(
        () => resolve({ error: "no answer in " + ms + "ms" }),
        ms,
      );
    }),
  ])
    .catch((error: unknown) => ({ error: String(error).slice(0, 500) }))
    .finally(() => clearTimeout(timer));
}

function host() {
  const ps =
    process.platform === "linux"
      ? ["-eo", "pid,ppid,pcpu,pmem,rss,etimes,stat,comm", "--sort=-pcpu"]
      : ["-Ao", "pid,ppid,pcpu,pmem,rss,etime,stat,comm", "-r"];
  let processes: string[] = [];
  try {
    processes = execFileSync("ps", ps, { encoding: "utf8", timeout: 2000 })
      .split("\n")
      .slice(0, 16);
  } catch (error) {
    processes = [String(error).slice(0, 200)];
  }
  return {
    loadavg: loadavg(),
    freeMB: Math.round(freemem() / 2 ** 20),
    totalMB: Math.round(totalmem() / 2 ** 20),
    processes,
  };
}

// The browser this worker drives, when its page stops answering: thread
// states, CPU over half a second, and whether the shared sound server answers.
function stuckBrowser() {
  if (process.platform !== "linux") return undefined;
  const run = (cmd: string, args: string[]) => {
    try {
      return execFileSync(cmd, args, { encoding: "utf8", timeout: 3000 });
    } catch (error) {
      return "error: " + String(error).slice(0, 300);
    }
  };
  const children = new Map<number, number[]>();
  for (const line of run("ps", ["-eo", "pid=,ppid="]).trim().split("\n")) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    children.set(ppid, [...(children.get(ppid) ?? []), pid]);
  }
  const pids: number[] = [];
  const visit = (pid: number) =>
    (children.get(pid) ?? []).forEach((child) => {
      pids.push(child);
      visit(child);
    });
  visit(process.pid);
  if (!pids.length) return { pids };
  const ticks = () =>
    new Map(
      pids.map((pid) => {
        try {
          const stat = readFileSync("/proc/" + pid + "/stat", "utf8");
          const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
          return [pid, Number(fields[11]) + Number(fields[12])];
        } catch {
          return [pid, NaN];
        }
      }),
    );
  const before = ticks();
  execFileSync("sleep", ["0.5"]);
  const after = ticks();
  return {
    // Clock ticks are 1/100 s, so ticks over 0.5 s make a percentage.
    cpu: pids.map((pid) => [pid, (after.get(pid)! - before.get(pid)!) * 2]),
    threads: run("ps", [
      "-L",
      "-o",
      "pid,tid,stat,wchan:32,pcpu,comm",
      "-p",
      pids.join(","),
    ])
      .split("\n")
      .slice(0, 400),
    pulse: run("timeout", ["2", "pactl", "list", "short", "sink-inputs"]),
  };
}

// Runs in the page after a failure.
function pageState() {
  const media = [
    ...document.querySelectorAll<HTMLMediaElement>("audio, video"),
  ].map((m) => {
    return {
      tag: m.tagName.toLowerCase(),
      id: m.id || undefined,
      src: m.getAttribute("src"),
      hidden: m.hidden,
      paused: m.paused,
      currentTime: m.currentTime,
      readyState: m.readyState,
      networkState: m.networkState,
      seeking: m.seeking,
      ended: m.ended,
      rate: m.playbackRate,
      duration: m.duration,
      buffered: Array.from({ length: m.buffered.length }, (_, i) => [
        m.buffered.start(i),
        m.buffered.end(i),
      ]),
      frames:
        m instanceof HTMLVideoElement
          ? m.getVideoPlaybackQuality().totalVideoFrames
          : undefined,
      error: m.error?.code,
    };
  });
  const audio = (window.e2eAudioContexts ?? []).map((c) => ({
    state: c.state,
    currentTime: c.currentTime,
    baseLatency: c.baseLatency,
  }));
  const animations = document
    .getAnimations()
    .slice(0, 40)
    .map((a) => ({
      name:
        a instanceof CSSAnimation
          ? a.animationName
          : a instanceof CSSTransition
            ? a.transitionProperty
            : a.id,
      target:
        a.effect instanceof KeyframeEffect
          ? a.effect.target?.id || undefined
          : undefined,
      playState: a.playState,
      currentTime: a.currentTime,
    }));
  const data = (el: Element | null) =>
    el &&
    Object.fromEntries(
      [...el.attributes].map((a) => [a.name, a.value.slice(0, 200)]),
    );
  return {
    url: location.pathname + location.search + location.hash,
    readyState: document.readyState,
    visibility: document.visibilityState,
    focus: document.hasFocus(),
    active: document.activeElement?.id || document.activeElement?.tagName,
    fullscreen: !!document.fullscreenElement,
    now: performance.now(),
    html: data(document.documentElement),
    body: data(document.body),
    audio,
    media,
    mediaEvents: window.e2eMediaEvents,
    animations,
  };
}

type PageLog = {
  opened: number;
  beat?: { at: number; page: unknown };
  console: { at: number; type: string; text: string }[];
  errors: { at: number; text: string }[];
  requests: { at: number; url: string; status: number | string; ms: number }[];
  // Every exchange for a film, so one that never finishes shows as well.
  films: {
    at: number;
    event: string;
    url: string;
    [detail: string]: unknown;
  }[];
  crashed?: number;
  closed?: number;
};

export function watchContext(context: BrowserContext) {
  const start = Date.now();
  const atStart = { loadavg: loadavg() };
  // The one-minute load lags, and a stalled test fails long after its stall.
  const loads: [number, number][] = [];
  const sampler = setInterval(
    () => bounded(loads, [since(), loadavg()[0]]),
    2000,
  );
  const pages = new Map<Page, PageLog>();
  const since = () => Date.now() - start;
  const path = (url: string) => {
    try {
      const u = new URL(url);
      return u.origin.startsWith("http://127.0.0.1")
        ? u.pathname
        : u.origin + u.pathname;
    } catch {
      return url.slice(0, 200);
    }
  };
  const watch = (page: Page) => {
    const log: PageLog = {
      opened: since(),
      console: [],
      errors: [],
      requests: [],
      films: [],
    };
    pages.set(page, log);
    const film = (event: string, request: Request, detail = {}) => {
      const url = path(request.url());
      if (url.endsWith(".mp4"))
        bounded(log.films, { at: since(), event, url, ...detail });
    };
    page.on("request", (request) =>
      film("request", request, { range: request.headers().range }),
    );
    page.on("response", (response) => {
      const headers = response.headers();
      film("response", response.request(), {
        status: response.status(),
        range: headers["content-range"],
        length: headers["content-length"],
      });
    });
    page.on("requestfinished", (request) => film("finished", request));
    page.on("requestfailed", (request) =>
      film("failed", request, { error: request.failure()?.errorText }),
    );
    page.on("console", (message) => {
      const text = message.text();
      if (text.startsWith(heartbeat)) {
        let payload: unknown = text.slice(heartbeat.length);
        try {
          payload = JSON.parse(String(payload));
        } catch {
          // Keep the raw text.
        }
        log.beat = { at: since(), page: payload };
        return;
      }
      bounded(log.console, {
        at: since(),
        type: message.type(),
        text: text.slice(0, 500),
      });
    });
    page.on("pageerror", (error) =>
      bounded(log.errors, {
        at: since(),
        text: String(error.stack ?? error).slice(0, 1000),
      }),
    );
    page.on("requestfinished", async (request) => {
      const response = await request.response().catch(() => null);
      const timing = request.timing();
      const status = response?.status() ?? 0;
      const ms = Math.round(timing.responseEnd);
      if (status < 400 && ms < 1000) return;
      bounded(log.requests, {
        at: since(),
        url: path(request.url()),
        status,
        ms,
      });
    });
    page.on("requestfailed", (request) =>
      bounded(log.requests, {
        at: since(),
        url: path(request.url()),
        status: request.failure()?.errorText ?? "failed",
        ms: Math.round(request.timing().responseEnd),
      }),
    );
    page.on("crash", () => (log.crashed = since()));
    page.on("close", () => (log.closed = since()));
  };
  context.pages().forEach(watch);
  context.on("page", watch);

  return async function record(info: TestInfo) {
    clearInterval(sampler);
    const added = [...probes];
    probes.clear();
    if (info.status === info.expectedStatus) return;
    const dir = process.env.E2E_DIAGNOSTICS_DIR
      ? join(process.env.E2E_DIAGNOSTICS_DIR, attemptName(info))
      : info.outputPath("diagnostics");
    mkdirSync(dir, { recursive: true });
    const failedAt = since();
    const report = {
      test: info.titlePath.join(" › "),
      project: info.project.name,
      retry: info.retry,
      status: info.status,
      worker: info.workerIndex,
      parallel: info.parallelIndex,
      failedAt,
      atStart,
      loads,
      atFailure: host(),
      browser: undefined as unknown,
      died: undefined as unknown,
      pages: [] as unknown[],
    };
    if (
      context.browser()?.isConnected() === false ||
      [...pages.values()].some((log) => log.crashed !== undefined)
    )
      report.died = await deadBrowser();
    let index = 0;
    for (const [page, log] of pages) {
      const n = index++;
      const extra: Record<string, unknown> = {};
      if (!page.isClosed()) {
        const [state, shot] = await Promise.all([
          within(page.evaluate(pageState)),
          within(
            page.screenshot({
              path: join(dir, "page-" + n + ".png"),
              timeout: probeTimeout,
            }),
            probeTimeout + 500,
          ),
        ]);
        extra.state = state;
        extra.screenshot = "error" in shot ? shot : "page-" + n + ".png";
        if ("error" in state) {
          try {
            report.browser ??= stuckBrowser();
          } catch (error) {
            report.browser = String(error).slice(0, 300);
          }
        }
        // A page that did not answer would only make each probe wait out.
        else
          for (const [name, probe] of added)
            extra[name] = await within(probe(page));
      }
      report.pages.push({
        url: path(page.url()),
        ...log,
        sinceBeat: log.beat ? failedAt - log.beat.at : undefined,
        ...extra,
      });
    }
    writeFileSync(
      join(dir, "diagnostics.json"),
      JSON.stringify(report, null, 2),
    );
  };
}

export function attemptName(info: {
  project: { name: string } | string;
  titlePath: string[];
  retry: number;
}) {
  const project =
    typeof info.project === "string" ? info.project : info.project.name;
  const title = info.titlePath.join("-").replace(/[^\p{L}\p{N}._-]+/gu, "-");
  return (project + "-" + title).slice(0, 150) + "-retry" + info.retry;
}

export const heartbeatTag = heartbeat;
