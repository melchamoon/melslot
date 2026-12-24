import { phone, phoneTime, quantile, refresh } from "./device.ts";
import type { Machine, Recording } from "./capture.ts";
import { assemblies } from "./layers.ts";
import type { Scene } from "./scenes.ts";
import {
  causes,
  frames,
  inputs,
  mainThreadAnimations,
  outermost,
  pageProcess,
  peakLoad,
  samples,
  type Span,
  type Task,
  threadEvents,
  type ThreadName,
} from "./trace.ts";

/** A task this long is a visible stop. */
const longTask = 50;
/** Load is judged on the busiest stretch of this many milliseconds. */
const loadWindow = 200;

export type Verdict = "stop" | "drop" | "tight" | "smooth";
export interface Stretch {
  label: string;
  seconds: number;
  /** Share of refreshes whose picture came late or not at all. */
  missed: number;
  longest: number;
  tasks: Task[];
  /** Share of time each thread is busy on the phone, at its busiest. */
  load: Record<ThreadName, number>;
  busiest: [string, number][];
  /** Milliseconds the graphics chip of the phone needs for a frame. */
  gpu?: { typical: number; high: number; drawing: number; place: string };
  /** Pixels the compositor paints for a frame, in full screens. */
  screens?: LayerPress["screens"];
  verdict: Verdict;
  reasons: string[];
}
export interface SceneResult {
  id: string;
  label: string;
  finished: boolean;
  errors: string[];
  stretches: Stretch[];
  animations: ReturnType<typeof mainThreadAnimations>;
}

const actions: Record<string, string> = {
  load: "読み込み",
  start: "レバー",
  replay: "レバー（リプレイ）",
  judge: "レバー（LIVE JUDGE）",
  stop: "停止",
  bet: "BET",
  skip: "映像のスキップ",
  credit: "メダル貸し",
};
/** Names the stretches after the game and the press that began them. */
export function labels(presses: readonly { action: string }[]) {
  let game = 0;
  let stops = 0;
  return presses.map(({ action }) => {
    if (["start", "replay", "judge"].includes(action)) {
      game++;
      stops = 0;
    }
    const name = actions[action] ?? action;
    const press = action === "stop" ? `第${++stops}停止` : name;
    return game ? `${game}G目 ${press}後` : `${press}後`;
  });
}

export function judge({
  missed,
  longest,
  load,
  gpu,
}: Pick<Stretch, "missed" | "longest" | "load" | "gpu">): {
  verdict: Verdict;
  reasons: string[];
} {
  const reasons: string[] = [];
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  if (longest >= 100)
    reasons.push(`メインスレッドが${Math.round(longest)}ms止まる`);
  const stop = reasons.length > 0;
  if (missed >= 0.1) reasons.push(`更新の${percent(missed)}が間に合わない`);
  if (gpu && gpu.high > refresh)
    reasons.push(`GPU が1コマ${gpu.high.toFixed(1)}ms`);
  for (const [thread, name] of [
    ["compositor", "合成スレッド"],
    ["display", "表示スレッド"],
    ["gpu", "GPU プロセス"],
  ] as const)
    if (load[thread] >= 1)
      reasons.push(`${name}の負荷が${percent(load[thread])}`);
  if (stop) return { verdict: "stop", reasons };
  if (reasons.length) return { verdict: "drop", reasons };
  if (longest >= longTask) reasons.push(`${Math.round(longest)}msの処理がある`);
  if (gpu && gpu.high > refresh * 0.6)
    reasons.push(`GPU が1コマ${gpu.high.toFixed(1)}ms`);
  if (Math.max(load.compositor, load.display, load.gpu) >= 0.7)
    reasons.push("描画側のスレッドの負荷が70%を超える");
  return { verdict: reasons.length ? "tight" : "smooth", reasons };
}

export function analyze(
  scene: Scene,
  machine: Machine,
  timing: Recording,
  painted?: readonly LayerPress[],
): SceneResult {
  const { events } = timing;
  const page = pageProcess(events);
  const presses = inputs(events);
  const main = threadEvents(events, "main", page);
  const mainTasks = outermost(main).map(({ ts, dur = 0 }) => ({
    from: ts,
    to: ts + dur,
    ms: dur / 1000,
  }));
  // Only the main thread runs at the pace of the phone while recording.
  const { rate } = machine.cpu;
  const others = (["compositor", "display", "gpu"] as const).map((thread) => ({
    thread,
    tasks: outermost(threadEvents(events, thread, page)).map(
      ({ ts, tdur = 0 }) => ({ from: ts, ms: (tdur * rate) / 1000 }),
    ),
  }));
  const profile = samples(events, page);
  const { drawn, late, missing } = frames(events, page);
  const pixels =
    phone.viewport.width * phone.viewport.height * phone.scale ** 2;
  const names = labels(presses);

  const stretches = presses.map((press, i): Stretch => {
    const within = (at: number) => at >= press.from && at < press.to;
    const count = (times: readonly number[]) => times.filter(within).length;
    const seconds = (press.to - press.from) / 1e6;
    const inside = mainTasks.filter(({ from }) => within(from));
    const tasks = inside
      .filter(({ ms }) => ms >= longTask)
      .toSorted((a, b) => b.ms - a.ms)
      .slice(0, 3)
      .map(({ from, to }) => ({
        from,
        to,
        causes: causes(main, profile, { from, to }).slice(0, 6),
      }));
    const same = painted?.[i];
    const screens = same?.action === press.action ? same.screens : undefined;
    const assembling = ((screens?.typical ?? 0) * pixels * phone.pixel) / 1e6;
    const drawing = timing.gpu.filter(({ at }) =>
      within(press.from + (at - press.at) * 1000),
    );
    const load = {
      main: peakLoad(inside, press, loadWindow),
      compositor: 0,
      display: 0,
      gpu: 0,
    };
    for (const { thread, tasks: own } of others)
      load[thread] = peakLoad(own, press, loadWindow);
    const perFrame = drawing.map(({ ms }) => phoneTime(ms, machine.gpu) ?? 0);
    const drawn3D = (share: number) =>
      perFrame.length ? quantile(perFrame, share) : 0;
    const heaviest = drawing.toSorted((a, b) => b.ms - a.ms)[0];
    const gpu =
      machine.gpu.length && (drawing.length || assembling)
        ? {
            typical: drawn3D(0.5) + assembling,
            high: drawn3D(0.95) + assembling,
            drawing: drawn3D(0.95),
            place: heaviest
              ? `${heaviest.place} ${heaviest.width}×${heaviest.height}`
              : "",
          }
        : undefined;
    const lost = count(late) + count(missing);
    const measured = {
      missed: lost / Math.max(1, count(drawn) + count(missing)),
      longest: Math.max(0, ...inside.map(({ ms }) => ms)),
      load,
      gpu,
    };
    return {
      label: names[i],
      seconds,
      ...measured,
      tasks,
      busiest: causes(main, profile, busiestSpan(inside, press)).slice(0, 6),
      screens,
      ...judge(measured),
    };
  });
  return {
    id: scene.id,
    label: scene.label,
    finished: timing.finished,
    errors: timing.errors,
    stretches,
    animations: mainThreadAnimations(events, page).slice(0, 12),
  };
}

export interface LayerPress {
  action: string;
  screens?: { typical: number; most: number; extra: [string, number][] };
}
/** Sums the second pass up, so that its large trace need not be kept. */
export function layersByPress({ events }: Recording): LayerPress[] {
  const found = assemblies(events, pageProcess(events));
  return inputs(events).map(({ action, from, to }) => {
    const inside = found.filter(({ at }) => at >= from && at < to);
    return { action, screens: inside.length ? summary(inside) : undefined };
  });
}
function summary(all: ReturnType<typeof assemblies>) {
  const heaviest = all.toSorted((a, b) => b.screens - a.screens)[0];
  return {
    typical: quantile(
      all.map(({ screens }) => screens),
      0.5,
    ),
    most: heaviest.screens,
    extra: heaviest.extra,
  };
}

/** The stretch of one load window that kept the main thread busiest. */
function busiestSpan(
  tasks: readonly { from: number; ms: number }[],
  press: Span,
): Span {
  const width = loadWindow * 1000;
  let best = { from: press.from, to: press.from + width };
  let most = -1;
  for (const { from } of tasks) {
    const span = { from, to: Math.min(press.to, from + width) };
    let busy = 0;
    for (const task of tasks)
      if (task.from >= span.from && task.from < span.to) busy += task.ms;
    if (busy <= most) continue;
    most = busy;
    best = span;
  }
  return best;
}
