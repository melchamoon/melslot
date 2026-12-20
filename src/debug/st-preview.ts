import { revivalOptions } from "../st-revival-plan.ts";
import { element } from "../dom.ts";
import { moves } from "../engine/hold-story.ts";
import { describe } from "./draw-plans.ts";
import type { Draft } from "./draw-fields.ts";

const routes = [
  ["44", "青 → 緑 → 赤"],
  ["33", "青 → 緑"],
  ["21", "青"],
] as const;
const fields = {
  stResult: [
    "演出パターン",
    [
      ["overturn", "失敗 → 復活成功"],
      ["ultimate", "復活成功（アルティメットユニゾン）"],
      ["judge", "成功"],
      ["miss", "失敗"],
    ],
  ],
  stRevival: ["復活演出", revivalOptions],
  stTechnique: [
    "初回の必殺技",
    moves.slice(0, 8).map((title, i) => [String(i + 1), title]),
  ],
  stRoute: ["枠色の流れ", routes],
  stChargeCut: [
    "昇格予告カットイン",
    [
      ["auto", "自動"],
      ["white", "白"],
      ["red", "赤"],
      ["none", "なし"],
    ],
  ],
  stCut: [
    "初回カットイン",
    [
      ["normal", "通常"],
      ["red", "赤"],
      ["none", "なし"],
    ],
  ],
  stStart: [
    "開始位置",
    [
      ["full", "最初から"],
      ["move", "必殺技から"],
    ],
  ],
} as const;

export function previewPane() {
  return (
    '<div class="debug-heading"><h3>STチャンス演出</h3></div>' +
    Object.entries(fields)
      .map(
        ([id, [label, options]]) =>
          `<label class="debug-row">${label}<select id="${id}">` +
          options
            .map(
              ([value, title]) => `<option value="${value}">${title}</option>`,
            )
            .join("") +
          "</select></label>",
      )
      .join("") +
    '<p id="stPreviewSummary"></p>' +
    '<button id="reserveRevival" type="button" aria-describedby="sceneImpact stPreviewSummary">ST演出を予約</button>'
  );
}

export function setupPreview(reserve: (draft: Draft) => void) {
  const control = (id: keyof typeof fields) =>
    element(HTMLSelectElement, "#" + id);
  function refresh() {
    const result = control("stResult").value;
    const move = Number(control("stTechnique").value);
    const route = control("stRoute");
    if (result === "ultimate") route.value = "44";
    route.disabled = result === "ultimate";
    const revival =
      route.value === "44"
        ? moves[8]
        : move % 3 === 0
          ? `${moves[6]} / ${moves[7]}`
          : move % 3 === 1
            ? moves[7]
            : moves[6];
    const retry = ["overturn", "ultimate"].includes(result);
    control("stRevival").disabled = !retry;
    element("#stPreviewSummary").textContent = retry
      ? "復活技　" + revival
      : "復活なし";
  }
  for (const id of Object.keys(fields)) {
    const select = element(HTMLSelectElement, "#" + id);
    const key = "mel.preview." + id;
    select.value =
      localStorage.getItem(key) ??
      (id === "stTechnique" ? "4" : select.options[0].value);
    if (select.selectedIndex < 0) select.selectedIndex = 0;
    select.onchange = () => {
      localStorage.setItem(key, select.value);
      refresh();
    };
  }
  refresh();
  element("#reserveRevival").onclick = () => {
    const [holdTotal, holdPeak] = control("stRoute").value;
    const result = control("stResult").value;
    reserve(
      describe("hold", {
        phase: "main",
        move: control("stTechnique").value,
        hold:
          result === "ultimate" ? "overturn" : result === "miss" ? "" : result,
        ultimate: result === "ultimate" ? "on" : "auto",
        chargeCut: control("stChargeCut").value,
        cutIn: control("stCut").value,
        holdTotal,
        holdPeak,
        holdLeft: control("stStart").value === "move" ? "1" : holdTotal,
      }).data,
    );
  };
}
