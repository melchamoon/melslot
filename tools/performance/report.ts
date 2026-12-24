import type { SceneResult, Stretch, Verdict } from "./analyze.ts";
import type { Machine } from "./capture.ts";
import { phone, phoneTime, refresh } from "./device.ts";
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
const percent = (share: number) => `${Math.round(share * 100)}%`;
const ms = (value: number) => `${value.toFixed(value < 10 ? 1 : 0)}ms`;
const row = (cells: readonly string[]) => `| ${cells.join(" | ")} |`;
function table(head: readonly string[], rows: readonly string[][]) {
  return [row(head), row(head.map(() => "---")), ...rows.map(row)].join("\n");
}
const share = (parts: readonly [string, number][]) =>
  parts.map(([name, time]) => `${name} ${ms(time)}`).join("、");

const worst = (stretches: readonly Stretch[]) =>
  order.find((verdict) => stretches.some((one) => one.verdict === verdict)) ??
  "smooth";
const most = (
  stretches: readonly Stretch[],
  value: (one: Stretch) => number | undefined,
) => Math.max(0, ...stretches.map((one) => value(one) ?? 0));

function overview(scenes: readonly SceneResult[]) {
  return table(
    [
      "場面",
      "判定",
      "間に合わない更新",
      "最長の停止",
      "GPU 1コマ",
      "合成の塗り",
      "合成",
      "表示",
      "GPU プロセス",
    ],
    scenes.map(({ id, label, stretches }) => {
      const gpu = most(stretches, (one) => one.gpu?.high);
      const screens = most(stretches, (one) => one.screens?.typical);
      return [
        `${label}（\`${id}\`）`,
        marks[worst(stretches)],
        percent(most(stretches, (one) => one.missed)),
        ms(most(stretches, (one) => one.longest)),
        gpu ? ms(gpu) : "—",
        screens ? `${screens.toFixed(1)}画面` : "—",
        percent(most(stretches, (one) => one.load.compositor)),
        percent(most(stretches, (one) => one.load.display)),
        percent(most(stretches, (one) => one.load.gpu)),
      ];
    }),
  );
}

function details({ label, stretches, animations }: SceneResult) {
  const found = stretches
    .filter(({ verdict }) => verdict !== "smooth")
    .toSorted(
      (a, b) =>
        order.indexOf(a.verdict) - order.indexOf(b.verdict) ||
        b.longest - a.longest,
    );
  if (!found.length) return "";
  const lines = [`### ${label}`];
  for (const one of found) {
    lines.push(
      `- **${one.label}** ${marks[one.verdict]}：${one.reasons.join("、")}`,
    );
    for (const { from, to, causes } of one.tasks)
      lines.push(`  - ${ms((to - from) / 1000)}の処理：${share(causes)}`);
    if (!one.tasks.length && one.missed >= 0.1)
      lines.push(`  - 最も忙しい0.2秒：${share(one.busiest)}`);
    if (one.gpu && one.gpu.high > refresh * 0.6)
      lines.push(
        `  - GPU：立体の描画 ${ms(one.gpu.drawing)}（${one.gpu.place || "なし"}）、合成 ${ms(one.gpu.high - one.gpu.drawing)}`,
      );
    if (one.screens && one.screens.most >= 6)
      lines.push(
        `  - 合成の塗り：最大${one.screens.most.toFixed(1)}画面分（${one.screens.extra.map(([kind, area]) => `${kind} が${area.toFixed(1)}画面`).join("、")}）`,
      );
  }
  if (animations.length)
    lines.push(
      `- 合成スレッドに載らないアニメーション：${animations
        .slice(0, 6)
        .map(
          ({ name, properties }) =>
            name + (properties.length ? ` [${properties.join(", ")}]` : ""),
        )
        .join("、")}`,
    );
  return lines.join("\n");
}

function conditions({ browser, renderer, gpu, refresh: steps, cpu }: Machine) {
  const { viewport, scale, name, cpuScore } = phone;
  const middle = phoneTime(2, gpu);
  return [
    `- 想定する端末：${name}（画面 ${viewport.width}×${viewport.height}、画素の比 ${scale}）`,
    `- CPU：この機械の ${Math.round(cpu.own)} 点を ${cpu.rate} 倍遅くして ${Math.round(cpu.reached)} 点（目標 ${cpuScore} 点）`,
    middle === undefined
      ? `- GPU：${renderer}。時間を測れないため、GPU の判定はしていない`
      : `- GPU：${renderer}。ここでの2ms を端末の ${ms(middle)} とみなす（推定）`,
    `- 画面の更新の間隔：中央値 ${ms(steps[0])}、遅いほうの5% ${ms(steps[1])}`,
    `- Chrome ${browser}、画質の設定は「高画質」`,
  ].join("\n");
}

const places = known.map(({ id }) => id);
export function markdown(reports: readonly Report[]) {
  const scenes = reports
    .flatMap((report) => report.scenes)
    .toSorted((a, b) => places.indexOf(a.id) - places.indexOf(b.id));
  const failures = reports.flatMap((report) => report.failures);
  const parts = ["# 性能の計測結果", overview(scenes)];
  const found = scenes.map(details).filter(Boolean);
  parts.push("## コマ落ちする箇所", ...(found.length ? found : ["なし"]));
  const incomplete = scenes.filter(
    ({ finished, errors }) => !finished || errors.length,
  );
  if (failures.length || incomplete.length)
    parts.push(
      "## 計測できなかったもの",
      [
        ...failures.map(({ id, message }) => `- \`${id}\`：${message}`),
        ...incomplete.map(
          ({ id, finished, errors }) =>
            `- \`${id}\`：${[...(finished ? [] : ["時間内に最後まで進まなかった"]), ...errors].join("、")}`,
        ),
      ].join("\n"),
    );
  parts.push(
    "## 計測の条件",
    ...reports.map(({ machine }) => conditions(machine)),
  );
  return parts.join("\n\n") + "\n";
}
