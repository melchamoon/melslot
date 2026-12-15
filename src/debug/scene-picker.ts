import { element, $ } from "../dom.ts";
import { asset } from "../files.ts";
import type { GameState } from "../engine/types.ts";
import { describe } from "./draw-plans.ts";
import type { DebugPreferences } from "./preferences.ts";
import {
  highlights,
  needsSceneReset,
  unavailable,
  type Highlight,
} from "./scenes.ts";

export function scenePicker() {
  return (
    '<details id="drawScenes"><summary>見どころ<small>場面から予約</small></summary>' +
    '<div class="scene-choices">' +
    '<p id="sceneImpact">遊技結果は所持メダル・履歴・図鑑に反映されます。見るだけなら「演出」へ。</p>' +
    '<select id="sceneChoice" aria-label="見たい場面" aria-describedby="sceneGuide"></select>' +
    '<div class="scene-guide"><img alt="" id="sceneImage"><p id="sceneGuide" role="status"></p></div>' +
    '<p id="sceneBlocked" role="status"></p>' +
    '<div class="scene-actions"><button type="button" id="editScene">詳細を調整</button>' +
    '<button type="button" id="reserveScene" aria-describedby="sceneImpact sceneBlocked">この場面を予約</button></div>' +
    "</div></details>"
  );
}

export function setupScenes(
  prefs: DebugPreferences,
  apply: (scene: Highlight, reserve: boolean) => void,
) {
  const panel = element(HTMLDetailsElement, "#drawScenes");
  const choice = element(HTMLSelectElement, "#sceneChoice");
  const poster = element(HTMLImageElement, "#sceneImage");
  const reserve = element(HTMLButtonElement, "#reserveScene");
  const edit = element(HTMLButtonElement, "#editScene");
  const scenes = new Map<string, Highlight>();
  for (const { name, scenes: list } of highlights()) {
    const group = document.createElement("optgroup");
    group.label = name;
    for (const scene of list) {
      scenes.set(scene.id, scene);
      group.append(new Option(scene.label, scene.id));
    }
    choice.append(group);
  }
  let scheduled: DebugPreferences["details"];
  let current: GameState;
  function refresh() {
    if (!panel.open) return undefined;
    const scene = scenes.get(choice.value);
    if (!scene) return undefined;
    const reason = unavailable(current, scene.flag);
    const reset = needsSceneReset(current);
    $("sceneImpact").textContent = reset
      ? "予約すると進行中の遊技をリセットします。投入済みのメダルは戻りません。"
      : "遊技結果は所持メダル・履歴・図鑑に反映されます。見るだけなら「演出」へ。";
    if ($("sceneBlocked").textContent !== reason)
      $("sceneBlocked").textContent = reason;
    reserve.disabled = edit.disabled = !!reason;
    const action = reset
      ? "リセットして予約"
      : prefs.force
        ? "予約を置き換え"
        : "この場面を予約";
    if (reserve.textContent !== action) reserve.textContent = action;
    return reason ? undefined : scene;
  }
  function select() {
    if (!panel.open) return;
    const scene = scenes.get(choice.value);
    if (!scene) return;
    const url = asset(scene.image + ".jpg");
    if (poster.getAttribute("src") !== url) poster.src = url;
    $("sceneGuide").textContent = scene.guide;
    refresh();
  }
  panel.ontoggle = select;
  choice.onchange = select;
  function confirm(queue: boolean) {
    const scene = refresh();
    if (!scene) return;
    if (!queue) panel.open = false;
    apply(scene, queue);
  }
  reserve.onclick = () => confirm(true);
  edit.onclick = () => confirm(false);
  return (s: GameState) => {
    current = s;
    // Restore a choice only if the saved draw matches *every* field.
    // A hand-edited draft sharing the same flag may be a different scene.
    if (scheduled !== prefs.details) {
      scheduled = prefs.details;
      if (scheduled) {
        const data = JSON.stringify(scheduled);
        for (const scene of scenes.values()) {
          if (scene.flag !== prefs.force) continue;
          const preset = describe(scene.flag, scene.details);
          if (JSON.stringify(preset.data) !== data) continue;
          choice.value = scene.id;
          select();
          break;
        }
      }
    }
    refresh();
  };
}
