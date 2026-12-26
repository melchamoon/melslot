import { $, element, type Dialog } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { stopOptions, isAutoStop } from "./auto-stops.ts";
import { progress } from "./progress.ts";

export function showAutoSettings(s: GameState, show: Dialog, save: () => void) {
  const selected = s.skills?.autoStops ?? [];
  const rows = Object.entries(stopOptions)
    .map(
      ([id, name]) =>
        `<label><input type="checkbox" value="${id}" ${isAutoStop(id) && selected.includes(id) ? "checked" : ""}>
      <b>${name}</b><i aria-hidden="true"></i></label>`,
    )
    .join("");
  show(
    "オート停止設定",
    `<section id="spinOptions">
      <div class="stop-list">${rows}</div>
      <div class="stop-footer">
        <button type="button" id="spinClear">すべて解除</button>
        <button type="button" id="spinApply">決定</button>
      </div>
    </section>`,
  );
  if (!$("panel").open) return;
  const fields = [
    ...$("spinOptions").querySelectorAll<HTMLInputElement>("input"),
  ];
  const clear = element(HTMLButtonElement, "#spinClear");
  const refresh = () => {
    const n = fields.filter((field) => field.checked).length;
    clear.disabled = !n;
    $("spinApply").textContent = n ? `${n}件を設定` : "停止条件なしで設定";
  };
  $("spinOptions").onchange = refresh;
  clear.onclick = () => {
    for (const field of fields) field.checked = false;
    refresh();
  };
  $("spinApply").onclick = () => {
    const stops = fields
      .filter((field) => field.checked)
      .map((field) => field.value)
      .filter(isAutoStop);
    if (stops.length) progress(s).autoStops = stops;
    else delete progress(s).autoStops;
    save();
    $("panel").close();
  };
  refresh();
}
