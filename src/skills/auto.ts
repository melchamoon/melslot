import { AutoPace, autoInterval } from "../auto-pace.ts";
import { $, type Dialog } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { showAutoSettings } from "./auto-settings.ts";
import { levelOf, progress } from "./progress.ts";

// The speed selector never grants an unearned speed. Running is per-tab and
// deliberately stops on a reload, a menu, a credit request or a hidden tab.
export class SkillAuto extends AutoPace {
  skipEffects = false;
  rate = 1;
  private lastGame = -1;
  constructor(
    state: () => GameState,
    redraw: () => void,
    begin: () => void,
    save: () => void,
    dialog: Dialog,
  ) {
    super();
    $("spinSettings").onclick = () => showAutoSettings(state(), dialog, save);
    $("spinFold").onclick = () => {
      const p = progress(state());
      if (p.autoCompact) delete p.autoCompact;
      else p.autoCompact = true;
      save();
      this.show(state(), false);
    };
    $("spinRun").onclick = () => {
      if (this.running) this.stop();
      else if (levelOf(state(), "autoPlay")) {
        begin();
        this.skipEffects = !!state().skills?.autoSkipEffects;
        this.running = true;
      }
      redraw();
    };
    $("spinRate").onclick = () => {
      const max = this.max(state());
      this.rate = this.rate >= max ? 1 : this.rate * 2;
      this.nextAt = 0;
      redraw();
    };
  }
  max(s: GameState) {
    const lv = levelOf(s, "autoPlay");
    return lv ? 2 ** (lv - 1) : 0;
  }
  get skipping() {
    return this.running && this.skipEffects;
  }
  stop() {
    this.running = false;
    this.nextAt = 0;
    this.lastGame = -1;
  }
  show(s: GameState, other: boolean) {
    const max = this.max(s);
    if (!max || other) this.stop();
    if (this.rate > max) this.rate = 1;
    $("spinControls").hidden = !max;
    if (!max) return;
    const compact = !!s.skills?.autoCompact;
    for (const id of ["spinRun", "spinRate", "spinSettings"])
      $(id).hidden = compact;
    $("spinFold").setAttribute("aria-expanded", String(!compact));
    $("spinFold").title = compact ? "オート操作を展開" : "オート操作を最小化";
    $("spinFold").setAttribute("aria-label", $("spinFold").title);
    $("spinSettings").toggleAttribute(
      "data-configured",
      !!s.skills?.autoStops?.length || !!s.skills?.autoSkipEffects,
    );
    $("spinRate").disabled = max === 1;
    $("spinRate").textContent = "×" + this.rate;
    $("spinLabel").textContent = this.running ? "停止" : "オート";
    $("spinRun").setAttribute(
      "aria-label",
      this.running ? "オートスピンを停止" : "オートスピンを開始",
    );
    $("spinRun").setAttribute("aria-pressed", String(this.running));
  }
  skipDelay(s: GameState, wait: number) {
    // Keep the cadence independent of repaints and the draw's running time.
    const now = performance.now();
    if (this.lastGame !== s.games || !this.nextAt) {
      const interval = autoInterval(wait, this.rate);
      this.nextAt = Math.max(now, (this.nextAt || now) + interval);
      this.lastGame = s.games;
    }
    return Math.max(0, this.nextAt - now);
  }
}
