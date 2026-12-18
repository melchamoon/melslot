import type { BrowserContext, Page, TestInfo } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { freemem, loadavg, totalmem } from "node:os";
import { join } from "node:path";

// Records what a failed attempt leaves behind without touching passing tests.
// Network data keeps URLs, status and timing only: response bodies would put
// private audio into CI artifacts.

const keep = 80;
const heartbeat = "[e2e-heartbeat]";
const probeTimeout = 3000;

declare global {
  interface Window {
    e2eAudioContexts?: AudioContext[];
  }
}

type Probe = (page: Page) => Promise<unknown>;
const probes = new Map<string, Probe>();

// Specs add their own state to the failure record of the current test,
// e.g. the loops in play. Register inside the test or a beforeEach hook.
export function diagnose(name: string, probe: Probe) {
  probes.set(name, probe);
}

// Runs in the page. Holds native timers so page.clock cannot stop the beat,
// and lists audio contexts so a failure can tell a stalled clock.
export function watchPage(tag: string) {
  const every = window.setInterval.bind(window);
  const now = performance.now.bind(performance);
  const debug = console.debug.bind(console);
  every(() => debug(tag, Math.round(now())), 1000);
  const Base = window.AudioContext;
  if (!Base) return;
  const contexts: AudioContext[] = [];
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
    animations,
  };
}

type PageLog = {
  opened: number;
  beat?: { at: number; page: number };
  console: { at: number; type: string; text: string }[];
  errors: { at: number; text: string }[];
  requests: { at: number; url: string; status: number | string; ms: number }[];
  crashed?: number;
  closed?: number;
};

export function watchContext(context: BrowserContext) {
  const start = Date.now();
  const atStart = { loadavg: loadavg() };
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
    };
    pages.set(page, log);
    page.on("console", (message) => {
      const text = message.text();
      if (text.startsWith(heartbeat)) {
        log.beat = { at: since(), page: Number(text.slice(heartbeat.length)) };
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
      atFailure: host(),
      pages: [] as unknown[],
    };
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
