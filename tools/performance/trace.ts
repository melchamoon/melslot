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
export interface Work extends Span {
  /** Milliseconds. */
  ms: number;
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
function belongsTo(
  events: readonly TraceEvent[],
  thread: ThreadName,
  page: number,
) {
  const inPage = thread === "main" || thread === "compositor";
  const key = ({ pid, tid }: TraceEvent) => `${pid}:${tid}`;
  const ids = new Set(
    events
      .filter(
        ({ name, args, pid }) =>
          name === "thread_name" &&
          field(args, "name") === threads[thread] &&
          (!inPage || pid === page),
      )
      .map(key),
  );
  return (event: TraceEvent) => ids.has(key(event));
}
export function threadEvents(
  events: readonly TraceEvent[],
  thread: ThreadName,
  page: number,
) {
  const belongs = belongsTo(events, thread, page);
  return events
    .filter((event) => event.ph === "X" && belongs(event))
    .toSorted((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0));
}

const waiting = /WaitFor(Cmd|GetOffset|TokenInRange)/;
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
  [waiting, "GPU の応答待ち"],
  [
    /^(FunctionCall|FireAnimationFrame|TimerFire|EventDispatch|EvaluateScript)$/,
    script,
  ],
  [/^(RunMicrotasks|BlinkScheduler_PerformMicrotaskCheckpoint)$/, script],
  [/^v8\.(run|callFunction|evaluateModule|compile.*)$/, script],
];
/** Tasks without a kind of their own are named after what posted them. */
const origins: Record<string, string> = {
  DidTerminateWorkerThread: "Web Worker の終了",
  DecodeOnBackgroundThread: "展開した音声の受け取り",
};
function kindOf({ name, args }: TraceEvent) {
  const kind = kinds.find(([match]) => match.test(name))?.[1];
  return kind ?? origins[text(field(args, "src_func"))];
}

interface Part extends Span {
  kind: string;
  /** Microseconds spent in this event itself. */
  own: number;
}
/**
 * Splits work into its innermost events. The clock of the thread leaves out
 * the time a shared machine gives to others, but also the waits for the
 * graphics chip, which stop the page all the same.
 */
export function parts(events: readonly TraceEvent[]) {
  const found: Part[] = [];
  const open: { part: Part; waits: boolean }[] = [];
  for (const event of events) {
    const { ts, dur = 0, tdur = dur } = event;
    while (open.length && open.at(-1)!.part.to <= ts) open.pop();
    const above = open.at(-1);
    const waits = waiting.test(event.name) || !!above?.waits;
    const part: Part = {
      from: ts,
      to: ts + dur,
      kind: kindOf(event) ?? above?.part.kind ?? other,
      own: waits ? dur : tdur,
    };
    if (above) above.part.own -= above.waits ? dur : tdur;
    found.push(part);
    open.push({ part, waits });
  }
  return found;
}

/** Tasks that do not sit inside another one, with the time they cost. */
export function work(events: readonly TraceEvent[]): Work[] {
  const found: Work[] = [];
  for (const { from, to, own } of parts(events)) {
    const last = found.at(-1);
    if (last && from < last.to) last.ms += own / 1000;
    else found.push({ from, to, ms: own / 1000 });
  }
  return found;
}

interface Sample {
  at: number;
  /** The nearest function of the game that was running. */
  source: string;
}
/** What the main thread ran at every sample, named by the code of this project. */
export function samples(events: readonly TraceEvent[], page: number): Sample[] {
  interface Profile {
    at: number;
    names: Map<number, string>;
  }
  const profiles = new Map<string, Profile>();
  const found: Sample[] = [];
  const onMain = belongsTo(events, "main", page);
  for (const event of events) {
    const { name, pid, args } = event;
    if (pid !== page || !name.startsWith("Profile")) continue;
    const id = String(field(event, "id") ?? field(event, "id2", "local"));
    // Every worker has a profile of its own.
    if (name === "Profile" && onMain(event)) {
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

/** What the tasks that began in a stretch were spent on, longest first. */
export function causes(
  all: readonly Part[],
  profile: readonly Sample[],
  { from, to }: Span,
): [string, number][] {
  const inside = all.filter((part) => part.from >= from && part.from < to);
  const named = new Map<Part, string[]>();
  const open: Part[] = [];
  let next = 0;
  const attribute = (until: number) => {
    for (; next < running.length && running[next].at < until; next++) {
      while (open.length && open.at(-1)!.to <= running[next].at) open.pop();
      const part = open.at(-1);
      if (part)
        named.set(part, [...(named.get(part) ?? []), running[next].source]);
    }
  };
  const running = profile.filter(({ at }) => at >= from);
  for (const part of inside) {
    attribute(part.from);
    while (open.length && open.at(-1)!.to <= part.from) open.pop();
    open.push(part);
  }
  attribute(Math.max(to, ...open.map((part) => part.to)));

  const totals = new Map<string, number>();
  for (const part of inside) {
    const { kind, own } = part;
    // Code of the game that waits for a layout or the graphics chip is named
    // with it: that call is what can be changed.
    const sources = kind === other ? [""] : (named.get(part) ?? [""]);
    for (const source of sources) {
      const name =
        !source || source === kind
          ? kind
          : kind === script
            ? source
            : `${kind} ← ${source}`;
      totals.set(name, (totals.get(name) ?? 0) + own / 1000 / sources.length);
    }
  }
  return [...totals]
    .filter(([, ms]) => ms >= 0.5)
    .toSorted((a, b) => b[1] - a[1]);
}

/** Adds the work up between the moments that begin a frame. */
export function perFrame(
  tasks: readonly Work[],
  beginnings: readonly number[],
  { from, to }: Span,
) {
  const starts = beginnings.filter((at) => at >= from && at < to);
  const totals = starts.map(() => 0);
  let i = -1;
  for (const task of tasks) {
    while (i + 1 < starts.length && starts[i + 1] <= task.from) i++;
    if (i >= 0 && task.from < to) totals[i] += task.ms;
  }
  return totals;
}

/** When each thread began the frames of the page. */
export function frameStarts(events: readonly TraceEvent[], page: number) {
  const when = (name: string, any = false) =>
    events
      .filter((event) => event.name === name && (any || event.pid === page))
      .map(({ ts }) => ts)
      .toSorted((a, b) => a - b);
  return {
    main: when("BeginMainThreadFrame"),
    compositor: when("DrawFrame"),
    display: when("Display::DrawAndSwap", true),
  };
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
