import { $, element } from "./dom.ts";
import type { Track } from "./tracks.ts";
import type { Take } from "./chart.ts";
import type { Action, Dialog } from "./dom.ts";
import type { Instrument, GameState, Grade } from "./engine/types.ts";
import { skillBook, level, formatSkill as fmtSkill } from "./skill.ts";
import { resultSkill } from "./skill-board.ts";
import { rehearsal, drills } from "./practice.ts";
import {
  newTake,
  hit,
  isInstrument,
  points,
  expire,
  bestScore,
  courses,
  rating,
} from "./chart.ts";
import { tracks } from "./tracks.ts";
import { asset } from "./files.ts";
import { buildField } from "./session-field.ts";
import {
  openStage,
  closeStage,
  speak,
  stopVoice,
  playLane,
  syncSound,
  chime,
} from "./audio.ts";

const fmt = (n: number) => n.toLocaleString("ja-JP");
const partTitle = { drum: "ドラム", guitar: "ギター" };
const labels = {
  drum: ["KICK", "SNARE", "CYMBAL"],
  guitar: ["RED", "GREEN", "BLUE"],
};
const buttons = (items: [string | number, string][], name: string) =>
  items
    .map(
      ([value, text]) =>
        "<button data-" + name + '="' + value + '">' + text + "</button>",
    )
    .join("");
let active: Action | null = null;
export function leaveSession() {
  active?.();
  active = null;
}
export function session(
  s: GameState,
  id: Track,
  dialog: Dialog,
  save: Action,
  back: Action,
  part: Instrument = "drum",
  course = 0,
) {
  let rate = 1,
    section = -1;
  const plan = () =>
    rehearsal(id, part, course, { section, rate, mirror: s.mirror });
  const [title, bpm, , image] = tracks[id];
  const key = () => [id, part, course].join("-");
  const band =
    '<div class="titleTrack"><img alt="" src="' +
    asset("assets/" + image + ".jpg") +
    '"><div><small>BPM ' +
    bpm +
    " ・ 16小節</small>" +
    title +
    "</div></div>";
  function setup() {
    leaveSession();
    stopVoice();
    syncSound(true, id);
    dialog(
      "リズムセッション",
      band +
        '<h3>パート</h3><div class="choices">' +
        buttons(Object.entries(partTitle), "instrument") +
        '</div><h3>難易度</h3><div class="choices">' +
        buttons(
          courses.map((t, n) => [n, t]),
          "course",
        ) +
        '</div><div id="takeInfo"></div>' +
        drills +
        '<p id="takeHelp"></p><p class="hint">画面下の3つのパッド、またはPCの Z・X・C か 1・2・3 で演奏します。メダルの消費はありません。</p>' +
        '<button class="primary" id="jamStart">演奏スタート</button><button id="songSelect">選曲へ戻る</button>',
    );
    const parts = [
      ...document.querySelectorAll<HTMLElement>("[data-instrument]"),
    ];
    const steps = [...document.querySelectorAll<HTMLElement>("[data-course]")];
    function info() {
      for (const b of parts)
        b.setAttribute("aria-pressed", String(b.dataset.instrument === part));
      for (const b of steps)
        b.setAttribute(
          "aria-pressed",
          String(Number(b.dataset.course) === course),
        );
      const { notes, bars, step, drill } = plan();
      const best = s.scores[key()];
      $("takeInfo").innerHTML =
        "<b>Lv. " +
        fmtSkill(level(id, part, course)) +
        "　" +
        notes.length +
        " NOTES</b>　" +
        Math.round((bars * 4 * step) / 1000) +
        " 秒<br>" +
        (drill
          ? "区間・スロー練習　記録対象外"
          : best
            ? "<strong>" +
              rating(best.score) +
              "　" +
              fmt(best.score) +
              (best.full ? "　FULL COMBO" : "") +
              "</strong><br>最大 " +
              best.max +
              " COMBO　" +
              fmt(best.plays) +
              " 回演奏"
            : "この譜面の記録はまだありません");
      $("jamStart").textContent = drill ? "練習スタート" : "演奏スタート";
      $("takeHelp").textContent =
        part === "drum"
          ? "上から流れるノーツが下の白いラインと重なったら、同じ色のパッドを叩こう。"
          : "下から流れるノーツが上の白いラインと重なったら、同じ色のフレットを押そう。";
    }
    for (const btn of parts)
      btn.onclick = () => {
        if (!isInstrument(btn.dataset.instrument)) return;
        part = btn.dataset.instrument;
        info();
      };
    for (const btn of steps)
      btn.onclick = () => {
        course = Number(btn.dataset.course);
        info();
      };
    $("reverseLane").checked = s.mirror;
    $("scrollRate").value = String(s.scrollRate);
    $("practiceSection").value = String(section);
    $("musicRate").value = String(rate);
    $("reverseLane").onchange = () => {
      s.mirror = $("reverseLane").checked;
      save();
      info();
    };
    $("scrollRate").onchange = () => {
      s.scrollRate = Number($("scrollRate").value);
      save();
    };
    $("musicRate").onchange = () => {
      rate = Number($("musicRate").value);
      info();
    };
    $("practiceSection").onchange = () => {
      section = Number($("practiceSection").value);
      info();
    };
    $("jamStart").onclick = perform;
    $("songSelect").onclick = back;
    info();
  }
  function finish(take: Take) {
    leaveSession();
    const { drill } = plan();
    const previous = skillBook(s.scores, part);
    const { record, score, full, grade, delta } = bestScore(
      drill ? { scores: {} } : s,
      key(),
      take,
    );
    const next = skillBook(s.scores, part);
    if (!drill) save();
    const { perfect, great, good, miss, max, early, late } = take.stats;
    const achievement = (score / 10000).toFixed(2);
    const rows = Object.entries({
      PERFECT: perfect,
      GREAT: great,
      GOOD: good,
      MISS: miss,
    })
      .map(
        ([g, n]) =>
          '<div class="grade ' +
          g.toLowerCase() +
          '"><span>' +
          g +
          "</span><b>" +
          n +
          "</b></div>",
      )
      .join("");
    dialog(
      drill ? "練習リザルト" : "演奏リザルト",
      band +
        '<div class="rankCard" data-grad="' +
        grade +
        '"><small>' +
        partTitle[part] +
        "　" +
        courses[course] +
        "</small><div><strong>" +
        grade +
        "</strong><b>" +
        fmt(score) +
        "</b></div><p>" +
        achievement +
        " %　" +
        max +
        " COMBO</p><span>" +
        (full ? "FULL COMBO　" : "") +
        (drill
          ? "練習　記録対象外"
          : record
            ? "NEW BEST"
            : delta === 0
              ? "自己ベストタイ"
              : "自己ベスト比 " + fmt(delta ?? 0)) +
        "</span></div>" +
        (drill ? "" : resultSkill(previous, next)) +
        rows +
        '<p class="hint">FAST ' +
        early +
        "　SLOW " +
        late +
        "　判定補正 " +
        s.timing +
        " ms</p>" +
        '<div class="pager"><button id="changePart">譜面選択</button>' +
        '<button id="retrySong" class="primary">もう一度</button></div><button id="songSelect">選曲へ戻る</button>',
    );
    $("retrySong").onclick = perform;
    $("changePart").onclick = setup;
    $("songSelect").onclick = back;
    if (score >= 600000) chime("reward");
    if (!drill && next.value > previous.value) {
      if (
        next.tint !== previous.tint &&
        (next.tint === "rainbow" || next.tint === "gold")
      ) {
        const other = skillBook(s.scores, part === "drum" ? "guitar" : "drum");
        void speak(
          next.tint === "rainbow"
            ? "rainbow"
            : other.value >= 59000
              ? "goldPlate"
              : "gold",
        );
        return;
      }
      if (!full) {
        void speak("target");
        return;
      }
    }
    void speak(
      score === 1000000
        ? "premium"
        : full
          ? "fullcombo"
          : score >= 600000
            ? "playClear"
            : drill
              ? "practice"
              : "tryAgain",
    );
  }
  async function perform() {
    stopVoice();
    const piece = plan();
    dialog(
      title,
      '<div class="concert"><div class="setInfo"><span>' +
        partTitle[part] +
        "　" +
        courses[course] +
        '</span><b id="takePoints">0</b></div>' +
        '<div class="setProgress"><i></i></div>' +
        '<div id="highway"><canvas id="field" aria-label="' +
        partTitle[part] +
        '演奏レーン"></canvas></div>' +
        '<div id="pads">' +
        (s.mirror ? labels[part].slice().reverse() : labels[part])
          .map(
            (name, i) =>
              '<button data-pad="' +
              i +
              '"><b>' +
              name +
              "</b><span>" +
              ["Z", "X", "C"][i] +
              "</span></button>",
          )
          .join("") +
        '</div><div class="pager"><button id="stopSet">演奏をやめる</button><button id="pauseSet" disabled>一時停止</button></div></div>',
    );
    const panel = $("panel");
    panel.classList.add("onStage");
    const lane = $("field");
    $("highway").style.backgroundImage =
      'url("' + asset("assets/" + image + ".jpg") + '")';
    const field = buildField(lane, part === "guitar", s.mirror);
    $("pads").classList.toggle("mirrored", s.mirror);
    const { step, bars } = piece;
    const take = newTake(piece.notes);
    const pads = [
      ...document.querySelectorAll<HTMLButtonElement>("#pads button"),
    ];
    const progress = element(".setProgress i");
    const control = new AbortController();
    const { signal } = control;
    const score = $("takePoints");
    const pause = $("pauseSet");
    let frame = 0,
      feedback:
        { result: Grade | "miss"; when: number; delta: number } | undefined,
      paused = false,
      ready = false,
      clock: ReturnType<typeof openStage>;
    const horizon =
      (course === 2 ? 870 : course === 1 ? 1090 : 1400) / s.scrollRate;
    const advance = () => clock.now() - s.timing;
    function cleanup() {
      control.abort();
      cancelAnimationFrame(frame);
      panel.classList.remove("onStage");
      closeStage();
    }
    active = cleanup;
    function draw() {
      if (!ready || signal.aborted) return;
      const now = advance();
      if (!paused) {
        if (expire(take, now))
          feedback = { result: "miss", when: now, delta: 0 };
        if (now >= step * bars * 4 + 250) return finish(take);
        progress.style.transform =
          "scaleX(" + Math.max(0, Math.min(1, now / step / (bars * 4))) + ")";
      }
      field.draw(take, now, step, horizon, feedback, paused);
      if (!paused) frame = requestAnimationFrame(draw);
    }
    function toggle() {
      if (!ready) return;
      paused = !paused;
      if (paused) clock.pause();
      else clock.resume();
      pause.textContent = paused ? "演奏再開" : "一時停止";
      for (const b of pads) b.disabled = paused;
      cancelAnimationFrame(frame);
      draw();
    }
    function strike(i: number) {
      if (paused || !ready || signal.aborted) return;
      const now = advance();
      const result = hit(take, i, now);
      if (result) {
        feedback = { ...result, when: now };
        score.textContent = fmt(points(take));
      }
      const b = pads[i];
      for (const a of b.getAnimations()) a.cancel();
      b.animate(
        [
          { filter: "brightness(1.9)", transform: "scale(.94)" },
          { filter: "brightness(1)", transform: "none" },
        ],
        { duration: 100 },
      );
      field.strike(i, now, result);
      playLane(
        s.mirror ? 2 - i : i,
        part,
        id,
        piece.start + Math.floor(Math.max(0, now) / step / 4),
      );
    }
    for (const [i, b] of pads.entries()) {
      b.onpointerdown = (e) => {
        if (e.button === 0) {
          e.preventDefault();
          strike(i);
        }
      };
      b.onclick = (e) => {
        if (e.detail === 0) strike(i);
      };
    }
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        const i = {
          KeyZ: 0,
          KeyX: 1,
          KeyC: 2,
          Digit1: 0,
          Digit2: 1,
          Digit3: 2,
        }[e.code];
        if (i != null) {
          e.preventDefault();
          strike(i);
        }
        if (e.code === "Space") {
          e.preventDefault();
          toggle();
        }
      },
      { signal },
    );
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden && !paused) toggle();
      },
      { signal },
    );
    $("stopSet").onclick = setup;
    pause.onclick = toggle;
    try {
      clock = openStage(id, piece);
      ready = await clock.begin();
      if (!ready || signal.aborted) return;
      pause.disabled = false;
      if (document.hidden) toggle();
      else draw();
    } catch {
      if (signal.aborted) return;
      leaveSession();
      dialog(
        "音源を再生できません",
        "<p>ブラウザの音声設定を確認して、もう一度お試しください。</p><button id='songSelect'>選曲へ戻る</button>",
      );
      $("songSelect").onclick = back;
    }
  }
  setup();
}
