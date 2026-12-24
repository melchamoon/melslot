import { phone, phoneTime, quantile, refresh } from "./device.ts";
import type { Machine, Recording, Sampled } from "./capture.ts";
import type { Scene } from "./scenes.ts";
import {
  causes,
  frameStarts,
  inputs,
  mainThreadAnimations,
  pageProcess,
  parts,
  perFrame,
  samples,
  type Span,
  threadEvents,
  work,
  type Work,
} from "./trace.ts";

/** A task this long loses three refreshes in a row. */
const longTask = refresh * 3;

/** The steps that a picture passes through on its way to the screen. */
export const stages = {
  main: "メインスレッド",
  compositor: "合成スレッド",
  display: "表示スレッド",
  process: "GPU プロセス",
  chip: "GPU",
} as const;
export type Stage = keyof typeof stages;
/**
 * The process that talks to the graphics chip runs another driver here than on
 * the phone, so its time is only shown.
 */
const judged = ["main", "compositor", "display", "chip"] as const;
export const steps = [
  "main",
  "compositor",
  "display",
  "process",
  "chip",
] as const satisfies Stage[];
/** Milliseconds a step takes for one frame on the phone. */
export interface Cost {
  typical: number;
  high: number;
}
export type Verdict = "stop" | "drop" | "tight" | "smooth";
export interface Measured {
  /** The longest time the main thread answers nothing. */
  longest: number;
  costs: Record<Stage, Cost>;
}
export interface Stretch extends Measured {
  label: string;
  seconds: number;
  /** Refreshes that the phone would miss. */
  lost: number;
  tasks: { ms: number; causes: [string, number][] }[];
  /** What the main thread did in the whole stretch. */
  busy: [string, number][];
  /** The canvas that takes the graphics chip longest, and its share. */
  canvas?: { name: string; ms: number };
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

const entries = (costs: Measured["costs"]) =>
  judged.map((stage) => [stages[stage], costs[stage]] as const);
/** Pictures per second that the slowest step lets through. */
export const rateOf = (costs: Measured["costs"]) =>
  1000 / Math.max(refresh, ...entries(costs).map(([, cost]) => cost.typical));

export function judge({ longest, costs }: Measured): {
  verdict: Verdict;
  reasons: string[];
} {
  const reasons: string[] = [];
  const ms = (value: number) => `${Math.round(value)}ms`;
  const slow = entries(costs)
    .filter(([, { typical }]) => typical > refresh)
    .map(([name, { typical }]) => `${name}が1コマ${ms(typical)}`);
  if (longest >= longTask) reasons.push(`メインスレッドが${ms(longest)}止まる`);
  reasons.push(...slow);
  if (longest >= 100) return { verdict: "stop", reasons };
  if (reasons.length) return { verdict: "drop", reasons };
  if (longest >= refresh * 2) reasons.push(`${ms(longest)}の処理がある`);
  for (const [name, { high }] of entries(costs))
    if (high > refresh) reasons.push(`${name}が時々1コマ${ms(high)}`);
  return { verdict: reasons.length ? "tight" : "smooth", reasons };
}

const cost = (frames: readonly number[], typical = 0.5, high = 0.9): Cost =>
  frames.length
    ? { typical: quantile(frames, typical), high: quantile(frames, high) }
    : { typical: 0, high: 0 };
/**
 * Other virtual machines share the graphics chip and only ever make a drawing
 * look slower. The quicker drawings repeat best from one run to the next.
 */
const quick = 0.25;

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
  const mainWork = work(main);
  const mainParts = parts(main);
  // Only the main thread runs at the pace of the phone while recording.
  const slowed = (thread: "compositor" | "display" | "gpu") =>
    work(threadEvents(events, thread, page)).map((task) => ({
      ...task,
      ms: task.ms * machine.cpu.rate,
    }));
  const [compositor, display, process] = [
    slowed("compositor"),
    slowed("display"),
    slowed("gpu"),
  ];
  const starts = frameStarts(events, page);
  const profile = samples(events, page);
  const { viewport, scale, pixel } = phone;
  const pixels = viewport.width * viewport.height * scale ** 2;
  const names = labels(presses);

  const stretches = presses.map((press, i): Stretch => {
    const same = painted?.[i];
    const screens = same?.action === press.action ? same.screens : undefined;
    const assembling = ((screens?.typical ?? 0) * pixels * pixel) / 1e6;
    const drawings = timing.gpu.map(({ at, ms, ...canvas }) => ({
      ...canvas,
      from: press.from + (at - press.at) * 1000,
      to: press.from + (at - press.at) * 1000,
      ms: phoneTime(ms, machine.gpu) ?? 0,
    }));
    const drawn = perFrame(drawings, starts.main, press).filter(Boolean);
    // The first few pictures of a scene also wait for shaders and uploads.
    const steady = drawn.length < 5 ? [0] : drawn;
    const chip = cost(
      machine.gpu.length ? steady.map((ms) => ms + assembling) : [],
      quick,
      0.5,
    );
    const mainFrames = perFrame(mainWork, starts.main, press);
    const costs = {
      main: cost(mainFrames),
      compositor: cost(perFrame(compositor, starts.compositor, press)),
      display: cost(perFrame(display, starts.display, press)),
      process: cost(perFrame(process, starts.display, press)),
      chip,
    };
    const inside = mainWork.filter(
      ({ from }) => from >= press.from && from < press.to,
    );
    const longest = Math.max(0, ...inside.map(({ ms }) => ms));
    return {
      label: names[i],
      seconds: (press.to - press.from) / 1e6,
      longest,
      costs,
      lost: lostFrames(inside, press, costs),
      tasks: inside
        .filter(({ ms }) => ms >= refresh * 2)
        .toSorted((a, b) => b.ms - a.ms)
        .slice(0, 3)
        .map((task) => ({
          ms: task.ms,
          causes: causes(mainParts, profile, task).slice(0, 6),
        })),
      busy: causes(mainParts, profile, press).slice(0, 8),
      canvas: heaviest(drawings, press),
      screens,
      ...judge({ longest, costs }),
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

/** Counts long tasks by themselves, and a slow step over the whole stretch. */
function lostFrames(
  tasks: readonly Work[],
  { from, to }: Span,
  costs: Measured["costs"],
) {
  const stops = tasks
    .map(({ ms }) => Math.max(0, ms / refresh - 1))
    .reduce((sum, count) => sum + count, 0);
  const all = (to - from) / 1000 / refresh;
  return stops + all * (1 - (rateOf(costs) * refresh) / 1000);
}

function heaviest(
  drawings: readonly {
    from: number;
    ms: number;
    place: string;
    width: number;
    height: number;
  }[],
  { from, to }: Span,
) {
  const inside = drawings.filter((one) => one.from >= from && one.from < to);
  const canvases = new Map<string, number[]>();
  for (const { place, width, height, ms } of inside) {
    const name = `${place} ${width}×${height}`;
    canvases.set(name, [...(canvases.get(name) ?? []), ms]);
  }
  return [...canvases]
    .map(([name, all]) => ({ name, ms: quantile(all, quick) }))
    .toSorted((a, b) => b.ms - a.ms)[0];
}

export interface LayerPress {
  action: string;
  screens?: { typical: number; most: number; extra: [string, number][] };
}
/** Sorts what the compositor painted by the press it followed. */
export function layersByPress({ presses, frames }: Sampled): LayerPress[] {
  return presses.slice(0, -1).map(({ action, at }, i) => {
    const inside = frames.filter(
      (one) => one.at >= at && one.at < presses[i + 1].at,
    );
    if (!inside.length) return { action };
    const most = inside.toSorted((a, b) => b.screens - a.screens)[0];
    const typical = quantile(
      inside.map(({ screens }) => screens),
      0.5,
    );
    return {
      action,
      screens: { typical, most: most.screens, extra: most.extra },
    };
  });
}
