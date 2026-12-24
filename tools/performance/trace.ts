/** Reads a Chrome trace. Everything here is a pure function of its events. */
export interface TraceEvent {
  name: string;
  cat?: string;
  ph: string;
  pid: number;
  tid: number;
  /** Microseconds, like every other time in a trace. */
  ts: number;
  dur?: number;
  tdur?: number;
  args?: Record<string, unknown>;
}
export interface Span {
  from: number;
  to: number;
}
export interface Task extends Span {
  /** Milliseconds by what the thread was doing, longest first. */
  causes: [string, number][];
}

export function field(value: unknown, ...path: string[]): unknown {
  let found = value;
  for (const key of path) {
    if (typeof found !== "object" || found === null) return undefined;
    found = Reflect.get(found, key);
  }
  return found;
}
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const numbers = (value: unknown) => list(value).map(Number);
const text = (value: unknown) => (typeof value === "string" ? value : "");

export const threads = {
  main: "CrRendererMain",
  compositor: "Compositor",
  display: "VizCompositorThread",
  gpu: "CrGpuMain",
} as const;
export type ThreadName = keyof typeof threads;

/** The page is the renderer that wrote the marks of the inputs. */
export function pageProcess(events: readonly TraceEvent[]) {
  const mark = events.find(
    ({ name, cat }) =>
      name.startsWith("input:") && cat?.includes("blink.user_timing"),
  );
  if (!mark) throw Error("操作の印がトレースにありません");
  return mark.pid;
}
export function threadEvents(
  events: readonly TraceEvent[],
  thread: ThreadName,
  page: number,
) {
  const inPage = thread === "main" || thread === "compositor";
  const ids = new Set(
    events
      .filter(
        ({ name, args, pid }) =>
          name === "thread_name" &&
          field(args, "name") === threads[thread] &&
          (!inPage || pid === page),
      )
      .map(({ pid, tid }) => `${pid}:${tid}`),
  );
  return events
    .filter(({ ph, pid, tid }) => ph === "X" && ids.has(`${pid}:${tid}`))
    .toSorted((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0));
}

/** Tasks that do not sit inside another one. */
export function outermost(events: readonly TraceEvent[]) {
  const tasks: TraceEvent[] = [];
  let end = -Infinity;
  for (const event of events) {
    const { ts, dur = 0 } = event;
    if (ts < end) continue;
    tasks.push(event);
    end = ts + dur;
  }
  return tasks;
}

const script = "JavaScript";
const other = "ブラウザの内部処理";
const kinds: [RegExp, string][] = [
  [/^(UpdateLayoutTree|ParseAuthorStyleSheet)$/, "スタイル計算"],
  [/^Layout$/, "レイアウト"],
  [
    /^(PrePaint|Paint|Layerize|Commit|UpdateLayer|UpdateLayerTree)$|computeIntersections/,
    "描画の準備",
  ],
  [/GC|CppHeap/, "メモリの回収"],
  [/^(Decode Image|ImageDecodeTask|Decode LazyPixelRef)$/, "画像の展開"],
  [/^DecompressionStream/, "圧縮データの展開"],
  [/WaitFor(Cmd|GetOffset|TokenInRange)/, "GPU の応答待ち"],
  [
    /^(FunctionCall|FireAnimationFrame|TimerFire|EventDispatch|EvaluateScript|RunMicrotasks|v8\.(run|callFunction|compile.*))$/,
    script,
  ],
];
const kindOf = (name: string) => kinds.find(([match]) => match.test(name))?.[1];

interface Slice extends Span {
  kind: string;
}
/** Cuts a stretch of a thread into the innermost known kinds of work. */
export function slices(events: readonly TraceEvent[], { from, to }: Span) {
  const found: Slice[] = [];
  const open: { end: number; kind: string }[] = [];
  let at = from;
  const spend = (until: number) => {
    while (at < until) {
      const top = open.at(-1);
      if (!top) {
        at = until;
        return;
      }
      const end = Math.min(until, top.end);
      if (end > at) found.push({ from: at, to: end, kind: top.kind });
      at = Math.max(at, end);
      if (top.end <= at) open.pop();
    }
  };
  for (const { name, ts, dur = 0 } of events) {
    if (ts + dur <= from) continue;
    if (ts >= to) break;
    spend(Math.max(from, ts));
    while (open.length && open.at(-1)!.end <= ts) open.pop();
    const kind = kindOf(name) ?? open.at(-1)?.kind ?? other;
    open.push({ end: Math.min(to, ts + dur), kind });
  }
  spend(to);
  return found;
}

interface Sample {
  at: number;
  /** The nearest function of the game that was running. */
  source: string;
}
/** Every sample of the script profiler, named by the code of this project. */
export function samples(events: readonly TraceEvent[], page: number): Sample[] {
  interface Profile {
    at: number;
    names: Map<number, string>;
  }
  const profiles = new Map<string, Profile>();
  const found: Sample[] = [];
  for (const { name, pid, args, ...event } of events) {
    if (pid !== page || !name.startsWith("Profile")) continue;
    const id = String(field(event, "id") ?? field(event, "id2", "local"));
    if (name === "Profile") {
      const at = Number(field(args, "data", "startTime"));
      profiles.set(id, { at, names: new Map() });
    }
    const profile = profiles.get(id);
    if (name !== "ProfileChunk" || !profile) continue;
    const { names } = profile;
    for (const node of list(field(args, "data", "cpuProfile", "nodes"))) {
      const frame = field(node, "callFrame");
      const file = /\/(src\/[^?]+)/.exec(text(field(frame, "url")))?.[1];
      const parent = names.get(Number(field(node, "parent"))) ?? "";
      const own = text(field(frame, "functionName"));
      const line = Number(field(frame, "lineNumber")) + 1;
      const label = file
        ? `${own || "無名関数"} (${file}:${line})`
        : own === "(garbage collector)"
          ? "メモリの回収"
          : parent;
      names.set(Number(field(node, "id")), label);
    }
    const steps = numbers(field(args, "data", "timeDeltas"));
    for (const [i, node] of numbers(
      field(args, "data", "cpuProfile", "samples"),
    ).entries()) {
      profile.at += steps[i] ?? 0;
      found.push({ at: profile.at, source: names.get(node) ?? "" });
    }
  }
  return found.toSorted((a, b) => a.at - b.at);
}

/** What a stretch of the main thread was spent on, longest first. */
export function causes(
  events: readonly TraceEvent[],
  profile: readonly Sample[],
  span: Span,
): [string, number][] {
  const totals = new Map<string, number>();
  const add = (name: string, time: number) =>
    totals.set(name, (totals.get(name) ?? 0) + time / 1000);
  const inside = profile.filter(({ at }) => at >= span.from && at <= span.to);
  for (const { from, to, kind } of slices(events, span)) {
    const running = inside.filter(({ at }) => at >= from && at <= to);
    if (kind === other) {
      add(kind, to - from);
      continue;
    }
    // Code of the game that waits for a layout or the graphics chip is named
    // with it: that call is what can be changed.
    const each = (to - from) / Math.max(1, running.length);
    if (!running.length) add(kind, to - from);
    for (const { source } of running)
      add(kind === script ? source || kind : join(kind, source), each);
  }
  return [...totals]
    .filter(([, ms]) => ms >= 0.5)
    .toSorted((a, b) => b[1] - a[1]);
}
const join = (kind: string, source: string) =>
  source && source !== kind ? `${kind} ← ${source}` : kind;

/** The busiest window of a thread, as a share of the time it had. */
export function peakLoad(
  tasks: readonly { from: number; ms: number }[],
  { from, to }: Span,
  width: number,
) {
  let most = 0;
  let start = 0;
  let busy = 0;
  const inside = tasks.filter((task) => task.from >= from && task.from < to);
  for (const [i, task] of inside.entries()) {
    busy += task.ms;
    while (inside[start].from <= task.from - width * 1000)
      busy -= inside[start++].ms;
    // One long task spills past the window; the time it took is still its own.
    const own = i === start ? Math.max(width, task.ms) : width;
    most = Math.max(most, busy / own);
  }
  return most;
}

/** Refreshes whose picture was complete, late in part, or missing. */
export function frames(events: readonly TraceEvent[], page: number) {
  const drawn: number[] = [];
  const late: number[] = [];
  const missing: number[] = [];
  for (const { name, pid, ph, ts, args } of events) {
    if (pid !== page || ph !== "I") continue;
    if (name === "DrawFrame") drawn.push(ts);
    if (name === "DroppedFrame")
      (field(args, "hasPartialUpdate") ? late : missing).push(ts);
  }
  return { drawn, late, missing };
}

/** Animations that the compositor cannot run without the main thread. */
export function mainThreadAnimations(
  events: readonly TraceEvent[],
  page: number,
) {
  const names = new Map<string, string>();
  const found = new Map<string, { count: number; properties: Set<string> }>();
  for (const { name, pid, args, ...event } of events) {
    if (pid !== page || name !== "Animation") continue;
    const id = String(field(event, "id2", "local"));
    const data = field(args, "data");
    const label = text(field(data, "displayName"));
    const node = text(field(data, "nodeName"));
    if (label) names.set(id, `${label}（${node}）`);
    const failed = Number(field(data, "compositeFailed") ?? 0);
    const known = names.get(id);
    if (!failed || !known) continue;
    const entry = found.get(known) ?? { count: 0, properties: new Set() };
    entry.count++;
    for (const property of list(field(data, "unsupportedProperties")))
      entry.properties.add(String(property));
    found.set(known, entry);
  }
  return [...found]
    .map(([name, { count, properties }]) => ({
      name,
      count,
      properties: [...properties],
    }))
    .toSorted((a, b) => b.count - a.count);
}

export interface Input extends Span {
  action: string;
  /** Milliseconds on the clock of the page. */
  at: number;
}
/** The stretches between one press and the next. */
export function inputs(events: readonly TraceEvent[]): Input[] {
  const marks = events
    .filter(
      ({ name, cat }) =>
        name.startsWith("input:") && cat?.includes("blink.user_timing"),
    )
    .toSorted((a, b) => a.ts - b.ts);
  return marks.slice(0, -1).map(({ name, ts, args }, i) => ({
    action: name.slice("input:".length),
    from: ts,
    to: marks[i + 1].ts,
    at: Number(field(args, "data", "startTime")),
  }));
}
