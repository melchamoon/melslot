import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Browser } from "@playwright/test";
import { type Quality, restoreQuality } from "../../src/picture-quality.ts";
import {
  idle,
  type Machine,
  measureMachine,
  openBrowser,
  openScene,
  recordLayers,
  slowDown,
} from "./capture.ts";
import {
  assemblyTime,
  isPhone,
  type PhoneId,
  phones,
  phoneTime,
  refresh,
} from "./device.ts";
import { labels } from "./analyze.ts";
import { conditions, qualityNames, table } from "./report.ts";
import { chosen, type Scene, scenes } from "./scenes.ts";
import { serve } from "./serve.ts";
import {
  type Load,
  type Look,
  type Played,
  type PressCost,
  slowDownGpu,
} from "./slow-gpu.ts";
import {
  changes,
  costsByPress,
  heaviest,
  smoothness,
  type Smoothness,
} from "./smoothness.ts";

// Plays scenes on phones that are too slow for high quality, and reports how
// smoothly they move and how often the quality changes. See docs/performance.md.
const { values } = parseArgs({
  options: {
    scenes: { type: "string", default: "" },
    shard: { type: "string", default: "1/1" },
    phones: { type: "string", default: "old" },
    qualities: { type: "string", default: "auto" },
    loads: { type: "string", default: "steady" },
    /** A folder with the costs of an earlier run. */
    costs: { type: "string" },
    out: { type: "string", default: "test-results/performance" },
  },
});

const loads: Record<string, { name: string; load?: Load; refresh?: number }> = {
  steady: { name: "一定" },
  // What a phone keeps up after minutes of drawing is about 56% of its best.
  hot: {
    name: "発熱で GPU がずっと1.8倍遅い",
    load: { every: 1, lasts: 1, times: 1.8 },
  },
  // Enough to take high quality away from every phone, and to give it back.
  busy: {
    name: "20秒ごとに6秒間、GPU が3倍遅い",
    load: { every: 20000, lasts: 6000, times: 3 },
  },
  saver: { name: "画面の更新が毎秒30回", refresh: refresh * 2 },
};
/** A title that stays until the next lever, left alone for a minute. */
const linger: Scene = {
  ...scenes.find(({ id }) => id === "pledge")!,
  id: "linger",
  label: "ボーナス確定の画面で1分待つ",
  rest: 60000,
};

interface SceneCost {
  high: PressCost[];
  light: PressCost[];
}
interface Outcome {
  scene: string;
  phone: PhoneId;
  quality: Quality;
  load: string;
  finished: boolean;
  errors: string[];
  whole: Smoothness;
  stretches: (Smoothness & { label: string })[];
  /** The press with the fewest pictures in a second. */
  worst: { label: string; fps: number };
  /** The press with the picture that stayed the longest. */
  stuck: string;
  looks: Look[];
  lean: Played["lean"];
  unknown: number;
}

const names = (list: string) => list.split(/[\s,]+/).filter(Boolean);
function phoneIds() {
  return names(values.phones).map((id) => {
    if (isPhone(id)) return id;
    throw Error(`ない端末です: ${id}（${Object.keys(phones).join(", ")}）`);
  });
}
function loadIds() {
  return names(values.loads).map((id) => {
    if (id in loads) return id;
    throw Error(`ない負荷です: ${id}（${Object.keys(loads).join(", ")}）`);
  });
}

/** Measures what a scene draws, or reads it from an earlier run. */
async function costsOf(
  browser: Browser,
  scene: Scene,
  { url, out }: { url: string; out: string },
): Promise<SceneCost> {
  const name = `${scene.id}.costs.json`;
  const known = values.costs && join(values.costs, name);
  if (known && existsSync(known))
    return JSON.parse(readFileSync(known, "utf8"));
  const costs: SceneCost = { high: [], light: [] };
  for (const quality of ["high", "light"] as const) {
    const pictures = join(out, quality);
    mkdirSync(pictures, { recursive: true });
    const seen = { url, quality, pictures, moments: 3 };
    costs[quality] = costsByPress(await recordLayers(browser, scene, seen));
  }
  writeFileSync(join(out, name), JSON.stringify(costs));
  return costs;
}

async function playSlowly(
  browser: Browser,
  scene: Scene,
  {
    url,
    machine,
    costs,
    quality,
    load,
  }: {
    url: string;
    machine: Machine & { phone: PhoneId };
    costs: SceneCost;
    quality: Quality;
    load: string;
  },
): Promise<Outcome> {
  const phone = phones[machine.phone];
  const { load: spells, refresh: step = refresh } = loads[load];
  const place = { url, quality };
  const {
    page,
    errors,
    load: open,
    start,
  } = await openScene(browser, scene, place);
  await page.addInitScript(slowDownGpu, {
    ...costs,
    perEffort: phoneTime(1, phone),
    perScreen: assemblyTime(1, phone),
    refresh: step,
    load: spells,
    timer: machine.refresh[0] > 20,
  });
  // Match recordTiming: slow the CPU before navigation on a cold start.
  if (!scene.cold) {
    await open();
    await page.waitForTimeout(idle);
  }
  await slowDown(page, machine.cpu.rate);
  if (scene.cold) await open();
  const { finished } = await start();
  const [played, presses] = await page.evaluate(
    () =>
      [
        window.played!,
        performance
          .getEntriesByType("mark")
          .filter(({ name }) => name.startsWith("input:"))
          .map(({ name, startTime }) => ({
            action: name.slice("input:".length),
            at: startTime,
          })),
      ] as const,
  );
  await page.context().close();
  return {
    ...{ scene: scene.id, phone: machine.phone, quality, load },
    ...{ finished, errors },
    ...judged(played, presses, step),
  };
}
function judged(
  played: Played,
  presses: readonly { action: string; at: number }[],
  step: number,
) {
  const ends = [presses[0].at, presses[presses.length - 1].at] as const;
  const called = labels(presses);
  const stretches = presses.slice(0, -1).map(({ at }, i) => ({
    label: called[i],
    ...smoothness(played, [at, presses[i + 1].at], step),
  }));
  const [worst] = stretches
    .filter(({ seconds }) => seconds > 0.4)
    .toSorted((a, b) => a.fps - b.fps);
  const [stuck] = stretches.toSorted((a, b) => b.longest - a.longest);
  return {
    whole: smoothness(played, ends, step),
    stretches,
    worst: { label: worst.label, fps: worst.fps },
    stuck: stuck.label,
    looks: played.looks,
    lean: played.lean,
    unknown: played.unknown,
  };
}

const percent = (share: number) => `${Math.round(share * 100)}%`;
function outcomes(all: readonly Outcome[]) {
  return table(
    [
      "場面",
      "端末",
      "画質",
      "負荷",
      "平均 fps",
      "最も遅い1秒",
      "最も遅い区間",
      "最長の停止",
      "GPU で落ちたコマ",
      "CPU で落ちたコマ",
      "見出しの画質",
      "上乗せの画質",
      "ランプの簡略化",
    ],
    all.map(({ whole, worst, stuck, looks, lean, ...one }) => [
      one.scene + (one.finished ? "" : "（途中まで）"),
      one.phone,
      qualityNames[one.quality],
      one.load,
      whole.fps.toFixed(0),
      whole.slowest.toFixed(0),
      `${worst.label} ${worst.fps.toFixed(0)}`,
      `${stuck} ${whole.longest.toFixed(0)}ms`,
      percent(whole.chip),
      percent(whole.page),
      ...(["title", "sky"] as const).map((kind) => {
        const found = changes(looks, kind);
        if (!found) return "—";
        const { down, up, turns, sharp, least } = found;
        const steps = down + up ? `↓${down} ↑${up} 反転${turns}、` : "";
        const best = one.quality === "auto" ? `、最高${percent(sharp)}` : "";
        return `${steps}最低${least.toFixed(1)}${best}`;
      }),
      lean
        .map(([at, on]) => `${Math.round(at / 1000)}秒${on ? "入" : "切"}`)
        .join("、") || "なし",
    ]),
  );
}
function demands(costs: ReadonlyMap<string, SceneCost>) {
  const ids = Object.keys(phones).filter(isPhone);
  const time = (ms: number) => ms.toFixed(1);
  return table(
    ["場面", ...ids.flatMap((id) => [`${id} 高画質`, `${id} 軽量`])],
    [...costs].map(([scene, cost]) => [
      scene,
      ...ids.flatMap((id) =>
        (["high", "light"] as const).map((quality) => {
          const found = heaviest(cost[quality], phones[id]);
          if (!found) return "—";
          const { canvas, page } = found;
          return `${time(canvas + page)}（${time(canvas)}+${time(page)}）`;
        }),
      ),
    ]),
  );
}

async function measure(out: string) {
  mkdirSync(out, { recursive: true });
  const ids = phoneIds();
  const chosenLoads = loadIds();
  const qualities = names(values.qualities).map(restoreQuality);
  const { server, url } = await serve();
  const browser = await openBrowser();
  const costs = new Map<string, SceneCost>();
  const all: Outcome[] = [];
  const failures: string[] = [];
  const machines: (Machine & { phone: PhoneId })[] = [];
  try {
    for (const phone of ids)
      machines.push({ ...(await measureMachine(browser, phone)), phone });
    for (const scene of chosen(values, [...scenes, linger]))
      try {
        const cost = await costsOf(browser, scene, { url, out });
        costs.set(scene.id, cost);
        for (const machine of machines)
          for (const quality of qualities)
            for (const load of chosenLoads) {
              const place = { url, machine, costs: cost, quality, load };
              const outcome = await playSlowly(browser, scene, place);
              all.push(outcome);
              const { whole } = outcome;
              const label = [scene.id, machine.phone, quality, load].join(" ");
              console.log(`${label}: ${whole.fps.toFixed(0)}fps`);
            }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${scene.id}：${message}`);
        console.error(`${scene.id}: ${message}`);
      }
  } finally {
    await browser.close();
    await server.close();
  }
  const strange = all.filter(({ errors, unknown }) => errors.length || unknown);
  const text = [
    "# 遅い端末での動きと画質",
    "## 1コマの GPU の時間",
    "最も重い区間の代表値（ms）です。括弧の中は、見出しと上乗せの描画 + 画面の合成です。16.7ms を超えると 60fps を保てません。",
    demands(costs),
    "## 遊んだときの動き",
    "fps は、画面に出た絵の数です。画質は CSS の1画素あたりの画素数で、↓ は下げた回数、↑ は上げた回数、「最高」は一番細かく描いた絵の割合です。",
    outcomes(all),
    ...(failures.length + strange.length
      ? [
          "## 計測できなかったもの",
          [
            ...failures,
            ...strange.map(
              ({ scene, errors, unknown }) =>
                `${scene}：${[...errors, ...(unknown ? [`描画量の分からない絵が${unknown}枚`] : [])].join("、")}`,
            ),
          ]
            .map((line) => `- ${line}`)
            .join("\n"),
        ]
      : []),
    "## 計測の条件",
    ...machines.map((machine) =>
      conditions(machine, phones[machine.phone], qualities),
    ),
    chosenLoads.map((id) => `- 負荷 ${id}：${loads[id].name}`).join("\n"),
  ].join("\n\n");
  writeFileSync(join(out, "live.json"), JSON.stringify({ machines, all }));
  writeFileSync(join(out, "live.md"), text + "\n");
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) appendFileSync(summary, text + "\n");
  console.log(text);
  if (failures.length) process.exitCode = 1;
}
await measure(resolve(values.out));
