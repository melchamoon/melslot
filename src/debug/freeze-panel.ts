import { $, element } from "../dom.ts";
import {
  colors,
  defaults,
  freezePlan,
  route,
  type Plan,
  type Wait,
} from "../freeze-plan.ts";

const names: Record<Wait, string> = {
  blueGreen: "青 → 緑",
  blueRed: "青 → 赤",
  blueRainbow: "青 → 虹",
  blue: "青 → 判定",
  green: "緑 → 判定",
  red: "赤 → 判定",
  rainbow: "虹 → 告知",
};
const limit = 10000;
export function freezePanel() {
  return `<section class="freeze-panel">
 <div class="debug-heading"><h3>リールロック（最大2回）</h3><span>プレビュー</span></div>
 <label class="debug-row">ステージ<select id="trialStage"><option>セッション</option><option>超セッション</option><option>和楽器セッション</option></select></label>
 <label class="debug-row">最終色<select id="trialColor"><option>青</option><option>緑</option><option selected>赤</option><option>虹</option></select></label>
 <label class="debug-row">結果<select id="trialResult"><option>当たり</option><option>外れ</option></select></label>
 <div class="debug-heading"><h3>停止後の待機時間</h3><button id="resetLocks">全色を初期値に</button></div>
 <div id="lockWaits"></div>
 <p>リールが止まってから次の動きまで。0〜10,000 ms の間で1 msずつ調整できます。昇格と判定は別設定です。</p>
 <div class="debug-films"><button id="playFreeze">再生<small id="lockTotal"></small></button></div>
 </section>`;
}
export function bindFreeze(start: (plan: Plan) => void) {
  const color = element(HTMLSelectElement, "#trialColor");
  const result = element(HTMLSelectElement, "#trialResult");
  const stage = element(HTMLSelectElement, "#trialStage");
  const play = element(HTMLButtonElement, "#playFreeze");
  const waits = { ...defaults };
  const selected = () => colors[color.selectedIndex];
  const plan = () =>
    freezePlan(
      selected(),
      result.selectedIndex === 0,
      (["studio", "high", "paper"] as const)[stage.selectedIndex],
      waits,
    );
  function update() {
    play.disabled = !!$("lockWaits").querySelector(":invalid");
    $("lockTotal").textContent = play.disabled
      ? "入力値を確認してください"
      : "レバーONから当落まで " + plan().duration / 1000 + "秒";
  }
  function row(key: Wait) {
    const line = document.createElement("div");
    line.className = "lock-wait";
    line.innerHTML = `<label for="wait-${key}">${names[key]}</label>
     <button aria-label="${names[key]}から50ミリ秒引く">-50</button>
     <input id="wait-${key}" type="number" inputmode="numeric" min="0" max="${limit}" step="1" required>
     <button aria-label="${names[key]}に50ミリ秒足す">＋50</button>`;
    const input = line.querySelector("input")!;
    input.valueAsNumber = waits[key];
    function change() {
      if (input.validity.valid) waits[key] = input.valueAsNumber;
      update();
    }
    input.oninput = change;
    line.querySelectorAll("button").forEach((button, i) => {
      button.onclick = () => {
        input.valueAsNumber = Math.max(
          0,
          Math.min(limit, waits[key] + (i ? 50 : -50)),
        );
        change();
      };
    });
    return line;
  }
  function refresh() {
    result.disabled = selected() === "rainbow";
    if (result.disabled) result.selectedIndex = 0;
    $("lockWaits").replaceChildren(...route(selected()).map(row));
    update();
  }
  color.onchange = refresh;
  $("resetLocks").onclick = () => {
    Object.assign(waits, defaults);
    refresh();
  };
  play.onclick = () => start(plan());
  refresh();
}
