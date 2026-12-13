import type {
  Role,
  Bonus,
  Instrument,
  Clip,
  Party,
  Attack,
  Spin,
  GameState,
} from "./types.ts";
import { currentLegend, startLegend, legendGain } from "./legend.ts";
import { settleNormal } from "./normal.ts";
import {
  openLive,
  closeLive,
  qualifyingNet,
  readyForFinale,
} from "./results.ts";
import { total } from "./attack.ts";
import { baseSkills, settleHold, awardPoints } from "./rush.ts";
import { roles, amounts, isBonus } from "./rules.ts";
const rare: Partial<Record<Role, number>> = {
  strong: 1,
  chance: 0.62,
  cherry: 0.46,
  melon: 0.46,
};
function log(s: GameState, label: string) {
  s.history.unshift({ g: s.games, label, diff: s.coins - 500 - s.loan });
  if (s.history.length > 30) s.history.pop();
}
function announce(s: GameState, clip: Clip, label: string) {
  s.lastClip = clip;
  s.message = label;
  log(s, label);
}
function beginCZ(s: GameState, type: Party) {
  s.upper = false;
  s.bonusType = "";
  s.phase = "";
  s.high = type === "high";
  s.passed = type === "extra" && s.upperTicket;
  s.upperTicket = false;
  if (type === "extra") {
    if (!s.live && (s.mode === "normal" || s.mode === "cz")) {
      s.earned = 0;
      s.chain = 0;
      openLive(s);
    }
    s.mode = "extra";
    s.left = 10;
    s.extra++;
    s.points = 0;
    announce(s, "session", "上位CZ 突入！");
  } else {
    s.live = null;
    s.cz++;
    s.mode = "cz";
    s.left = 8;
    announce(s, "session", s.high ? "超セッション！" : "セッション開始！");
  }
}
function beginAT(s: GameState, track: Instrument, upper = false) {
  openLive(s);
  s.upperTicket = false;
  s.at++;
  s.since = 0;
  s.upper = upper;
  s.ceiling = 850;
  s.returning = false;
  s.skills = baseSkills();
  s.doubleNext = false;
  s.hold = null;
  s.track = track;
  s.points = 0;
  s.chain = 0;
  s.earned = 0;
  s.phase = "intro";
  s.resume = 20;
  s.left = 100;
  s.mode = "bonus";
  s.bonusType = "opening";
  if (upper) {
    s.top++;
    s.phase = "main";
    s.resume = 50;
  }
  announce(s, "live", upper ? "上位ライブRUSH！" : "ライブRUSH！");
}
function beginBonus(
  s: GameState,
  event: Bonus,
  track: Instrument,
  attack: Attack | null,
) {
  if (!["rush", "bonus", "legend"].includes(s.mode)) beginAT(s, track);
  if (event === "premium" && !s.upper) {
    s.upper = true;
    s.top++;
  }
  if (s.phase === "intro" || event === "premium") {
    s.phase = "main";
    s.resume = 50;
  } else if (s.phase === "st") s.resume = 10;
  else if (s.mode === "rush") s.resume = s.left - 1;
  s.doubleNext = false;
  s.hits++;
  s.chain++;
  s.mode = "bonus";
  s.bonusType = event;
  s.attack = attack ?? null;
  s.left = attack ? total(attack) : amounts[event];
  if (attack?.kind === "countdown")
    return announce(s, "countdown", "エクストラトラック！");
  announce(
    s,
    event,
    {
      premium: "EXCELLENT！",
      bonus: "BIG BONUS",
      double: "W BONUS",
      episode: "EPISODE",
      blue: "BLUE BONUS",
    }[event],
  );
}
function finishAT(s: GameState) {
  s.upperTicket = false;
  closeLive(s);
  s.since = 0;
  s.returning = s.upper;
  s.ceiling =
    s.mode === "extra" ? 250 : s.upper ? 850 : s.phase === "intro" ? 600 : null;
  s.mode = "normal";
  s.left = 0;
  s.phase = "";
  s.upper = false;
  s.points = 0;
  s.message = "ライブ終了　" + s.earned + "枚";
  log(s, (s.chain ? s.chain + "連　" : "") + "払出 " + s.earned + "枚");
}
function advanceRush(s: GameState) {
  if (
    s.phase !== "intro" &&
    s.points >= 1000 &&
    (s.phase === "st" || !s.left)
  ) {
    if (!s.upper) return beginCZ(s, "extra");
    s.points -= 1000;
    s.phase = "main";
    s.left = 50;
    announce(s, "encore", "上位RUSH 復活！");
  }
  if (s.left > 0) return;
  if (s.phase === "main") {
    s.phase = "st";
    s.left = 10;
    s.message = "ラストフレーズ！";
  } else finishAT(s);
}
// Charge subsequent thresholds from the same nominal balance as the first.
function playFinale(
  s: GameState,
  track: Instrument,
  special: boolean | undefined,
) {
  if (!s.live || s.mode === "normal" || s.mode === "cz")
    beginAT(s, track, true);
  if (!s.upper) s.top++;
  if (!s.live) throw new Error("Missing live at finale");
  s.live.anchor = qualifyingNet(s);
  s.upper = true;
  s.skills = baseSkills();
  s.hold = null;
  s.doubleNext = false;
  s.legend = null;
  s.bonusType = "";
  s.mode = "rush";
  s.phase = "main";
  s.left = 50;
  s.points = 0;
  s.resume = 50;
  if (special) {
    startLegend(s);
    s.movies.legend = (s.movies.legend || 0) + 1;
  }
  announce(
    s,
    "finale",
    special ? "フィナーレ → DUAL DRIVE！" : "フィナーレ → 上位ライブ！",
  );
}
export function settle(s: GameState, spin: Spin) {
  const { event, role, track } = spin;
  const nav = spin.nav;
  const mistake = nav && spin.stopped.some((n, i) => n !== nav[i]);
  const nominal = roles[role][1];
  s.pay = s.lastRole === role ? nominal : 0;
  s.coins += s.pay;
  s.totalOut += s.pay;
  s.replay = role === "replay";
  s.message = mistake ? "押し順ミス" : "";
  s.common = !!spin.common;
  if (s.mode === "normal" || s.mode === "cz") s.since++;
  else {
    s.earned += s.pay;
    if (s.live && nominal > s.pay)
      s.live.missed = (s.live.missed ?? 0) + nominal - s.pay;
    s.best = Math.max(s.best, s.earned);
  }
  if (
    role === "middleCherry" &&
    (s.mode === "rush" || s.mode === "bonus") &&
    !currentLegend(s)
  ) {
    s.points = Math.max(1000, s.points);
    s.upperTicket = !s.upper;
  }
  if (s.mode === "rush" && settleHold(s, spin.rush)) return;
  if (event && event !== "pass") {
    s.stamps = null;
    s.cue = null;
    s.legend = null;
    s.boost = 0;
    s.hold = null;
  }
  if (event === "finale") return playFinale(s, track, false);
  if (event === "legend") {
    if (s.mode === "normal" || s.mode === "cz") beginAT(s, track, true);
    startLegend(s);
    return announce(s, "legend", "DUAL DRIVE！");
  }
  if (!event && currentLegend(s)) {
    if (!legendGain(s, spin)) return;
    if (readyForFinale(s)) return playFinale(s, track, spin.repeat);
    if (spin.repeat) {
      startLegend(s);
      return announce(s, "legend", "DUAL DRIVE 再演！");
    }
    s.mode = "rush";
    s.legend = null;
    s.left = 50;
    return announce(s, "encore", "上位ライブRUSH！");
  }
  if (event === "hold") {
    if (s.mode !== "rush") {
      beginAT(s, track);
      s.lastClip = "";
      s.mode = "rush";
      s.left = 20;
      s.cue = null;
      s.stamps = null;
    }
    settleHold(s, {
      hold: {
        prize: s.upper || s.doubleNext ? "double" : "bonus",
        part: -1,
        left: 2,
      },
    });
    return;
  }
  if (event === "prelude" || event === "stamp" || event === "boost") {
    s.mode = "normal";
    s.since = 0;
    s.ceiling = 850;
    s.returning = false;
    s.boost = event === "boost" ? 35 : 0;
    s.secret = false;
    s.live = null;
    s.left = 0;
    s.phase = "";
    s.upper = false;
    s.stamps = event === "stamp" ? 0 : null;
    s.cue = event === "prelude" ? { track: "duo", left: 3, prize: "cz" } : null;
    if (s.cue) s.lastClip = s.cue.track;
    s.message =
      event === "boost"
        ? "変換高確！"
        : event === "prelude"
          ? "セッション予告！"
          : "スタンプ開始！";
    return;
  }
  if (s.mode === "normal" && !event) settleNormal(s, spin);
  if (event === "cz" || event === "high" || event === "extra")
    return beginCZ(s, event);
  if (event === "at" || event === "top")
    return beginAT(s, track, event === "top" || s.returning);
  if (isBonus(event)) return beginBonus(s, event, track, spin.attack);
  switch (s.mode) {
    case "extra":
    case "cz":
      if (event === "pass") s.passed = true;
      if (
        --s.left === 0 ||
        (s.mode === "cz" && s.since >= (s.ceiling ?? 850))
      ) {
        if (s.mode === "extra") {
          if (!s.passed) return finishAT(s);
          s.upper = true;
          s.top++;
          s.mode = "rush";
          s.phase = "main";
          s.left = 50;
          return announce(s, "live", "上位ライブRUSH！");
        }
        if (s.passed || s.since >= (s.ceiling ?? 850))
          return beginAT(s, track, s.returning);
        if (s.since >= 100) s.returning = false;
        s.mode = "normal";
        s.message = "リハーサルへ";
        s.retry = true;
      } else if (s.passed && rare[role]) s.message = "PERFECT！";
      break;
    case "bonus":
      s.left -= nominal;
      if (s.bonusType !== "opening") {
        awardPoints(
          s,
          spin.points ?? {
            gain: rare[role] ? 30 : s.replay ? 10 : 5,
            gifts: [],
          },
        );
      }
      if (s.left <= 0) {
        if (readyForFinale(s)) return playFinale(s, track, spin.afterFinale);
        s.mode = "rush";
        s.left = s.resume;
        if (s.bonusType === "opening") s.message = "演奏スタート！";
        else announce(s, "encore", "アンコール！");
        advanceRush(s);
      }
      break;
    case "rush":
      s.left--;
      advanceRush(s);
      break;
  }
}
