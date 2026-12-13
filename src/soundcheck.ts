import { $ } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import "./styles/soundcheck.css";
import { soundCheck, closeStage, syncSound } from "./audio.ts";
import { checkBeats, clickPeriod, estimate, hearTap } from "./timing.ts";

const signed = (ms: number) => (ms > 0 ? "+" : "") + ms + " ms";

export function calibrate(
  s: GameState,
  dialog: Dialog,
  save: Action,
  back: Action,
) {
  const taps = new Map<number, number>();
  const control = new AbortController();
  const { signal } = control;
  let frame = 0,
    track: ReturnType<typeof soundCheck> | null,
    done = false;
  function close() {
    if (done) return;
    done = true;
    control.abort();
    cancelAnimationFrame(frame);
    closeStage();
  }
  function menu(result: ReturnType<typeof estimate> | null) {
    close();
    if (result) {
      s.timing = result.offset;
      save();
    }
    syncSound(true, s);
    back();
    $("timing").scrollIntoView({ block: "center" });
    $("timing").focus({ preventScroll: true });
  }
  function finish(note?: string) {
    closeStage();
    track = null;
    cancelAnimationFrame(frame);
    const result = note ? null : estimate(taps);
    $("tapTest").hidden = true;
    $("checkMessage").textContent =
      note ||
      (result
        ? "補正の候補は " + signed(result.offset) + " です。"
        : "拍がそろいませんでした。音に合わせて、もう一度どうぞ。");
    $("checkState").textContent = result ? signed(result.offset) : "RETRY";
    $("checkHint").textContent = result
      ? "現在 " +
        signed(s.timing) +
        " ／ 有効 " +
        taps.size +
        " 拍 ／ ばらつき " +
        result.spread +
        " ms"
      : "現在の補正値 " + signed(s.timing) + " を維持します。";
    $("checkAgain").hidden = false;
    $("applyCheck").hidden = !result;
    $("applyCheck").onclick = () => menu(result);
    $("checkAgain").onclick = () => {
      close();
      calibrate(s, dialog, save, back);
    };
  }
  dialog(
    "演奏タイミングを合わせる",
    '<div id="soundCheck"><p id="checkMessage">4拍のカウントのあと、音に合わせて8回タップ。PCはスペースキーで叩けます。</p><div id="checkState">READY</div><div id="timingLamps">' +
      "<i></i>".repeat(checkBeats) +
      '</div><button id="tapTest">TAP</button><p class="hint" id="checkHint">5拍以上そろうと補正値を提案します。<br>適用するまで設定は変わりません。</p></div>' +
      '<button id="applyCheck" class="primary" hidden>この補正値を使う</button><button id="checkAgain" hidden>再測定</button><button id="cancelCheck">設定に戻る</button>',
  );
  $("cancelCheck").onclick = () => menu(null);
  $("panel").addEventListener("close", close, { signal, capture: true });
  const pad = $("tapTest");
  const lamps = $("timingLamps").children;
  function tap() {
    if (!track || !hearTap(taps, track.now())) return;
    lamps[taps.size - 1].classList.add("heard");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      pad.animate(
        [
          { transform: "scale(.91)", filter: "brightness(1.55)" },
          { transform: "scale(1)", filter: "brightness(1)" },
        ],
        { duration: 140 },
      );
  }
  pad.onpointerdown = (e) => {
    if (e.button === 0) {
      e.preventDefault();
      tap();
    }
  };
  pad.onclick = (e) => {
    if (!e.detail) tap();
  };
  document.addEventListener(
    "keydown",
    (e) => {
      if (
        track &&
        e.code === "Space" &&
        !e.altKey &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        e.preventDefault();
        if (!e.repeat) tap();
      }
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (track && document.hidden)
        finish("画面が非表示になったため測定を中止しました。");
    },
    { signal },
  );
  function tick() {
    if (!track) return;
    const t = track.now();
    const left = Math.ceil(-t / clickPeriod);
    if (t > (checkBeats - 1) * clickPeriod + 280) return finish();
    const value =
      left > 4
        ? "READY"
        : left > 0
          ? String(left)
          : taps.size + " / " + checkBeats;
    if ($("checkState").textContent !== value)
      $("checkState").textContent = value;
    frame = requestAnimationFrame(tick);
  }
  try {
    track = soundCheck(s);
    tick();
  } catch {
    finish("音声を再生できません。端末のサウンド設定をご確認ください。");
  }
}
