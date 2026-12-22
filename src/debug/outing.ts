import { isDailyPlace, outingFinish } from "../daily-stage.ts";
import { $, element } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { isOutingArt, pictures } from "../outing.ts";

export function outingChoice() {
  return '<label class="debug-row" id="outingChoice" hidden>最初の絵<select id="outingArt"></select></label>';
}
export function outingTools() {
  return (
    '<div id="outingTools" hidden><p id="outingStatus"></p>' +
    '<button type="button" id="turnOuting">次の静かなレバーで切替</button></div>'
  );
}

export function chosenArt() {
  const { value } = element(HTMLSelectElement, "#outingArt");
  const place = element(HTMLSelectElement, "#dailyPlace").value;
  return isDailyPlace(place) && isOutingArt(value, place) ? value : undefined;
}

function status(s: GameState) {
  const { outing, remaining } = s.daily;
  if (!outing) return "この場所へ移動すると、絵の状態を表示します。";
  const outingArts = Object.fromEntries(
    pictures[s.daily.place].map(([id, label]) => [id, label]),
  );
  const next = outing.next.length
    ? outingArts[outing.next[0]]
    : outingArts[outing.art] + "以外から抽選";
  const wait = outing.remaining
    ? `残り${outing.remaining}G`
    : remaining > outingFinish
      ? "切替待ち"
      : "滞在の終わりまで維持";
  return `現在の絵：${outingArts[outing.art]}（${wait}）／次の絵：${next}／場所の残り：${remaining}G`;
}

// Bring the change forward to zero games. The ordinary lever still decides
// whether the moment is quiet and whether enough of the stay is left.
export function setupOuting(state: () => GameState, commit: () => void) {
  const place = element(HTMLSelectElement, "#dailyPlace");
  const button = element(HTMLButtonElement, "#turnOuting");
  function display() {
    const s = state();
    const id = place.value;
    const hidden = !isDailyPlace(id);
    $("outingChoice").hidden = $("outingTools").hidden = hidden;
    const select = element(HTMLSelectElement, "#outingArt");
    if (select.dataset.place !== id) {
      select.dataset.place = id;
      select.replaceChildren(new Option("ランダム", ""));
      if (!hidden)
        for (const [i, [key, label]] of pictures[id].entries())
          select.add(new Option("ABC"[i] + "・" + label, key));
    }
    if (hidden) return;
    const active = s.daily.place === id;
    const text = active
      ? status(s)
      : "この場所へ移動すると、絵の状態を表示します。";
    if ($("outingStatus").textContent !== text)
      $("outingStatus").textContent = text;
    button.disabled = !active || !s.daily.outing?.remaining;
  }
  place.addEventListener("change", display);
  button.onclick = () => {
    const { daily } = state();
    if (!daily.outing) return;
    state().daily = { ...daily, outing: { ...daily.outing, remaining: 0 } };
    commit();
  };
  return display;
}
