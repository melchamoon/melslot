import type { Quality } from "../../src/picture-quality.ts";
import {
  rateOf,
  type SceneResult,
  stages,
  steps,
  type Stretch,
  type Verdict,
} from "./analyze.ts";
import type { Machine } from "./capture.ts";
import { type Phone, phones } from "./device.ts";
import { scenes as known } from "./scenes.ts";

export interface Report {
  machine: Machine;
  scenes: SceneResult[];
  failures: { id: string; message: string }[];
}

const marks: Record<Verdict, string> = {
  stop: "🔴 止まる",
  drop: "🟠 コマ落ち",
  tight: "🟡 余裕がない",
  smooth: "🟢 滑らか",
};
const order: Verdict[] = ["stop", "drop", "tight", "smooth"];
const ms = (value: number) => `${value.toFixed(value < 10 ? 1 : 0)}ms`;
const row = (cells: readonly string[]) => `| ${cells.join(" | ")} |`;
export function table(head: readonly string[], rows: readonly string[][]) {
  return [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
}
const share = (causes: readonly [string, number][]) =>
  causes.map(([name, time]) => `${name} ${ms(time)}`).join("、");
const most = (
  stretches: readonly Stretch[],
  value: (one: Stretch) => number | undefined,
) => Math.max(0, ...stretches.map((one) => value(one) ?? 0));

function overview(scenes: readonly SceneResult[]) {
  return table(
    [
      "場面",
      "判定",
      "落ちるコマ",
      "最低 fps",
      "最長の停止",
      ...steps.map(
        (stage) => stages[stage] + (stage === "process" ? "（参考）" : ""),
      ),
      "合成の塗り",
    ],
    scenes.map(({ id, label, stretches }) => {
      const worst = order.find((verdict) =>
        stretches.some((one) => one.verdict === verdict),
      );
      const lost = stretches.reduce((sum, one) => sum + one.lost, 0);
      const seconds = stretches.reduce((sum, one) => sum + one.seconds, 0);
      const screens = most(stretches, (one) => one.screens?.typical);
      return [
        `${label}（\`${id}\`）`,
        marks[worst ?? "smooth"],
        `${Math.round((lost / (seconds * 60)) * 100)}%`,
        String(
          Math.round(Math.min(...stretches.map(({ costs }) => rateOf(costs)))),
        ),
        ms(most(stretches, (one) => one.longest)),
        ...steps.map((stage) =>
          ms(most(stretches, (one) => one.costs[stage].typical)),
        ),
        screens ? `${screens.toFixed(1)}画面` : "—",
      ];
    }),
  );
}

/** Where the most frames are lost, whichever scene it is in. */
function ranking(scenes: readonly SceneResult[]) {
  const all = scenes
    .flatMap(({ label, stretches }) =>
      stretches.map((one) => ({ scene: label, one })),
    )
    .filter(({ one }) => one.verdict === "stop" || one.verdict === "drop")
    .toSorted((a, b) => b.one.lost - a.one.lost)
    .slice(0, 30);
  if (!all.length) return "なし";
  return table(
    ["場面", "区間", "落ちるコマ", "fps", "理由", "長い処理の内訳"],
    all.map(({ scene, one }) => [
      scene,
      one.label,
      String(Math.round(one.lost)),
      String(Math.round(rateOf(one.costs))),
      one.reasons.join("、"),
      one.tasks.length
        ? `${ms(one.tasks[0].ms)}：${share(one.tasks[0].causes.slice(0, 3))}`
        : one.canvas && one.costs.chip.typical > one.costs.main.typical
          ? `${one.canvas.name} の描画 ${ms(one.canvas.ms)}`
          : share(one.busy.slice(0, 3)),
    ]),
  );
}

/** Adds up what the long tasks of every scene were spent on. */
function culprits(scenes: readonly SceneResult[]) {
  const totals = new Map<string, { time: number; places: Set<string> }>();
  for (const { label, stretches } of scenes)
    for (const { tasks } of stretches)
      for (const { causes } of tasks)
        for (const [name, time] of causes) {
          const entry = totals.get(name) ?? { time: 0, places: new Set() };
          entry.time += time;
          entry.places.add(label);
          totals.set(name, entry);
        }
  return table(
    ["長い処理の原因", "合計", "場面の数"],
    [...totals]
      .toSorted((a, b) => b[1].time - a[1].time)
      .slice(0, 20)
      .map(([name, { time, places }]) => [name, ms(time), String(places.size)]),
  );
}

function details({ label, stretches, animations }: SceneResult) {
  const lines = [
    table(
      ["区間", "秒", "判定", "fps", "最長の停止", "1コマの時間", "合成の塗り"],
      stretches.map((one) => [
        one.label,
        one.seconds.toFixed(1),
        marks[one.verdict],
        String(Math.round(rateOf(one.costs))),
        ms(one.longest),
        steps.map((stage) => ms(one.costs[stage].typical)).join(" / "),
        one.screens ? `${one.screens.typical.toFixed(1)}画面` : "—",
      ]),
    ),
  ];
  const painted = stretches
    .flatMap(({ screens }) => (screens ? [screens] : []))
    .toSorted((a, b) => b.most - a.most)[0];
  const notes = [
    ...stretches.flatMap((one) =>
      one.tasks.map(
        (task) => `- ${one.label} ${ms(task.ms)}：${share(task.causes)}`,
      ),
    ),
  ];
  if (painted)
    notes.push(
      `- 合成の塗りが最大の${painted.most.toFixed(1)}画面になるとき：${painted.extra
        .map(([kind, area]) => `${kind} が${area.toFixed(1)}画面`)
        .join("、")}`,
    );
  if (animations.length)
    notes.push(
      `- 合成スレッドに載らないアニメーション：${animations
        .map(
          ({ name, properties }) =>
            name + (properties.length ? ` [${properties.join(", ")}]` : ""),
        )
        .join("、")}`,
    );
  if (notes.length) lines.push(notes.join("\n"));
  return `<details><summary>${label}</summary>\n\n${lines.join("\n\n")}\n\n</details>`;
}

export const qualityNames = {
  auto: "自動調整",
  high: "高画質",
  light: "軽量",
} satisfies Record<Quality, string>;
export function conditions(
  { browser, gpu, refresh, cpu, quality = "high" }: Machine,
  { viewport, scale, name, cpuScore }: Phone,
  qualities: readonly Quality[] = [quality],
) {
  return [
    `- 想定する端末：${name}（画面 ${viewport.width}×${viewport.height}、画素の比 ${scale}）`,
    `- CPU：この機械の ${Math.round(cpu.own)} 点を ${cpu.rate} 倍遅くして ${Math.round(cpu.reached)} 点（目標 ${cpuScore} 点）`,
    gpu.timed
      ? `- GPU：${gpu.renderer}。同じ時間でできる計算の量から、端末の時間に直す（推定）`
      : `- GPU：${gpu.renderer}。時間を測れないため、GPU の判定はしていない`,
    `- この機械の画面の更新の間隔：中央値 ${ms(refresh[0])}、遅いほうの5% ${ms(refresh[1])}`,
    `- Chrome ${browser}、画質の設定は${qualities.map((one) => `「${qualityNames[one]}」`).join("")}`,
  ].join("\n");
}

const places = known.map(({ id }) => id);
export function markdown(reports: readonly Report[]) {
  const scenes = reports
    .flatMap((report) => report.scenes)
    .toSorted((a, b) => places.indexOf(a.id) - places.indexOf(b.id));
  const failures = reports.flatMap((report) => report.failures);
  const blocks = [
    "# 性能の計測結果",
    [
      "段階ごとの時間は、端末での1コマあたりの代表値のうち、最も重い区間の値です。16.7ms を超えると 60fps を保てません。",
      "代表値は中央値です。GPU は、描いた画面を抜き出して繰り返し描き直した時間と、画面の合成の見積もりの合計です。",
      "GPU プロセスの時間はランナー専用のドライバの分を含むので、判定に使いません。",
    ].join("\n"),
    overview(scenes),
    "## コマ落ちする箇所",
    ranking(scenes),
    "## 長い処理の原因",
    culprits(scenes),
  ];
  const incomplete = scenes.filter(
    ({ finished, errors }) => !finished || errors.length,
  );
  if (failures.length || incomplete.length)
    blocks.push(
      "## 計測できなかったもの",
      [
        ...failures.map(({ id, message }) => `- \`${id}\`：${message}`),
        ...incomplete.map(
          ({ id, finished, errors }) =>
            `- \`${id}\`：${[...(finished ? [] : ["時間内に最後まで進まなかった"]), ...errors].join("、")}`,
        ),
      ].join("\n"),
    );
  const machines = new Set(
    reports.map(({ machine }) =>
      conditions(machine, phones[machine.phone ?? "mid"]),
    ),
  );
  blocks.push(
    "## 場面ごとの詳細",
    `「1コマの時間」は ${steps.map((stage) => stages[stage]).join(" / ")} の順です。`,
    ...scenes.map(details),
    "## 計測の条件",
    ...machines,
  );
  return blocks.join("\n\n") + "\n";
}
