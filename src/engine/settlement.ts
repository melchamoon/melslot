import { beginJudge } from "./live-judge.ts";
import { rightFor } from "./judge-right.ts";
import type {
  Bonus,
  Instrument,
  Clip,
  Party,
  Attack,
  Spin,
  GameState,
} from "./types.ts";
import { currentLegend, startLegend, legendGain } from "./legend.ts";
import { inPractice } from "./practice.ts";
import { winningVerdict } from "./verdict.ts";
import { boostPhase, settleBoost } from "./boost.ts";
import { settleNormal } from "./normal.ts";
import {
  openLive,
  closeLive,
  qualifyingNet,
  readyForFinale,
} from "./results.ts";
import { total } from "./attack.ts";
import { baseSkills, settleHold } from "./rush.ts";
import {
  applySkill,
  beginRewards,
  openGifts,
  awardPoints,
  resetGifts,
} from "./gifts.ts";
import { roles, amounts, isBonus } from "./rules.ts";
function log(s: GameState, label: string) {
  s.history.unshift({ g: s.games, label, diff: s.coins - 500 - s.loan });
  if (s.history.length > 30) s.history.pop();
}
// Keep tier information in the history, never in a live or restored LCD cue.
export function liveCaption(label: string) {
  return label
    .replace(/上位ライブ[ 　]*再セット/g, "再セット")
    .replace(/上位[ 　]*/g, "");
}
function announce(s: GameState, clip: Clip, label: string) {
  s.lastClip = clip;
  s.message = liveCaption(label);
  log(s, label);
}
function leaveCZ(s: GameState) {
  s.passed = s.czAnnounced = false;
  s.czActor = "";
}
function upperAward(s: GameState, drive = false, revive = false) {
  leaveCZ(s);
  if (!s.live) openLive(s);
  if (drive) {
    startLegend(s);
    return announce(s, "legend", "DUAL DRIVE！");
  }
  s.upper = true;
  s.top++;
  s.mode = "rush";
  s.phase = "main";
  s.left = 50;
  announce(s, "live", revive ? "復活！　上位ライブへ" : "上位ライブRUSH！");
}
function beginCZ(s: GameState, type: Party, drive = false) {
  const guaranteed = type === "extra" && s.upperTicket;
  s.upper = false;
  s.bonusType = "";
  s.phase = "";
  s.high = type === "high";
  leaveCZ(s);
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
    if (guaranteed) return upperAward(s, drive);
    announce(s, "session", "和楽器セッション突入！");
  } else {
    s.live = null;
    s.cz++;
    s.mode = "cz";
    s.left = 8;
    announce(s, "session", s.high ? "超セッション！" : "セッション開始！");
  }
}
function beginAT(s: GameState, track: Instrument, upper = false) {
  leaveCZ(s);
  openLive(s);
  resetGifts(s);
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
  openPrologue(s, upper);
  if (upper) s.top++;
  announce(s, "live", upper ? "上位ライブRUSH！" : "ライブRUSH！");
}
// The prologue BONUS returns to the first ST, or to the upper first half.
export function openPrologue(s: GameState, upper: boolean) {
  s.mode = "bonus";
  s.bonusType = "opening";
  s.phase = upper ? "main" : "intro";
  s.resume = upper ? 50 : 20;
  s.left = 100;
}
// Older saves could have up to nine CZ games left after earning V.
// Never invent another wager, turn, payout or random draw while loading.
export function restoreEarnedV(s: GameState) {
  if (s.spin || !s.passed || (s.mode !== "cz" && s.mode !== "extra")) return;
  const r = s.meters[s.setting];
  if (s.mode === "extra") {
    upperAward(s);
    s.legacyUpgrade = true;
    if (r) {
      r.extraAttempts++;
      r.extraClear++;
    }
  } else {
    if (r) {
      r[s.high ? "highAttempts" : "attempts"]++;
      r[s.high ? "highClear" : "clearance"]++;
      r.at++;
    }
    beginAT(s, s.track, s.returning);
  }
  s.verdict = winningVerdict(s);
  s.movies.live = (s.movies.live || 0) + 1;
}

// Only a legacy upper V whose 1/32 was never drawn can reach this branch.
export function finishLegacyDraw(s: GameState, roll: number) {
  s.legacyUpgrade = false;
  if (roll >= 1 / 32) return;
  startLegend(s);
  s.verdict = { won: true, kind: "legend", clip: "legend" };
  log(s, "DUAL DRIVE！");
  s.movies.legend = (s.movies.legend || 0) + 1;
  const r = s.meters[s.setting];
  if (r) {
    r.hits++;
    r.legend++;
  }
}
function beginBonus(
  s: GameState,
  event: Bonus,
  track: Instrument,
  attack: Attack | null,
) {
  // The special film changes only the announcement and its gallery entry.
  const clip =
    s.mode === "rush" && s.upper && event === "blue" ? "premium" : event;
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
  s.hits++;
  s.chain++;
  s.mode = "bonus";
  s.bonusType = event;
  beginRewards(s);
  s.attack = attack ?? null;
  s.left = attack ? total(attack) : amounts[event];
  if (attack?.kind === "countdown")
    return announce(s, "countdown", "エクストラトラック！");
  announce(
    s,
    clip,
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
  s.skills = baseSkills();
  s.doubleNext = false;
  resetGifts(s);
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
function advanceRush(s: GameState, drive?: boolean) {
  if (s.points >= 1000 && (s.phase === "st" || !s.left)) {
    if (!s.upper) return beginCZ(s, "extra", drive);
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
  resetGifts(s);
  s.upperTicket = false;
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
  s.boostView = spin.boostView ?? boostPhase(s);
  const songCleared =
    s.mode === "normal" && s.cue && !inPractice(s.cue) && s.cue.left === 1;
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
  // A paid reveal and the one LIVE JUDGE game settle their real small
  // roles. Neither advances the ST timer or starts a second story.
  if (s.judge) {
    if (s.judge.step === "live") s.judge.step = "ready";
    if (role === "middleCherry") {
      s.judge.floor = "double";
      s.judge.middle = true;
    }
    return;
  }
  if (s.amount?.kind === "blue" || s.amountResult?.kind === "blue") return;
  if (spin.rush?.right || event === "judge") {
    if (event === "judge") {
      if (s.mode !== "rush") beginAT(s, track);
      s.mode = "rush";
      s.phase = "main";
      s.left = 50;
      s.cue = s.park = s.legend = s.stamps = null;
      s.boost = 0;
      s.boostView = "";
      s.secret = false;
      s.attack = null;
    }
    beginJudge(s, spin.rush?.right ?? rightFor(s), spin.setting ?? s.setting);
    return announce(s, "bonus", "ボーナス確定！");
  }
  const guaranteedFloor =
    spin.rush?.final && (s.hold?.middle || role === "middleCherry");
  if (s.mode === "rush" && settleHold(s, spin.rush)) return;
  if (event && event !== "pass") {
    s.park = null;
    resetGifts(s);
    s.stamps = null;
    s.cue = null;
    s.legend = null;
    s.boost = 0;
    s.secret = false;
    s.hold = null;
  }
  if (event === "finale") return playFinale(s, track, false);
  if (event === "legend") {
    if (s.mode === "extra") return upperAward(s, true);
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
        prize: "",
        pending: true,
        right: rightFor(s),
        part: -1,
        left: 2,
      },
    });
    return;
  }
  if (event === "prelude" || event === "stamp" || event === "boost") {
    if (!spin.cue || s.mode !== "normal") {
      s.since = 0;
      s.ceiling = 850;
    }
    s.mode = "normal";
    s.returning = false;
    if (event === "boost") settleBoost(s, spin);
    s.live = null;
    s.left = 0;
    s.phase = "";
    s.upper = false;
    s.stamps = event === "stamp" ? 0 : null;
    s.cue =
      event === "prelude"
        ? (spin.cue ?? { track: "duo", left: 3, prize: "cz" })
        : null;
    if (s.cue && !inPractice(s.cue) && s.cue.left === 3)
      s.lastClip = s.cue.track;
    s.message =
      event === "boost"
        ? ""
        : event === "prelude"
          ? s.cue && inPractice(s.cue)
            ? ""
            : "楽曲チャレンジ！"
          : "スタンプ開始！";
    return;
  }
  if (s.mode === "normal" && !event) settleNormal(s, spin);
  if (event === "cz" || event === "high" || event === "extra") {
    beginCZ(s, event);
    if (songCleared && event !== "extra")
      s.message =
        event === "high" ? "CLEAR！　超セッション" : "CLEAR！　セッション";
    return;
  }
  if (event === "at" || event === "top")
    return beginAT(s, track, event === "top" || s.returning);
  if (isBonus(event)) {
    beginBonus(s, event, track, spin.attack);
    // Only the legacy episode award retains its middle cherry minimum.
    if (guaranteedFloor && event === "episode") s.left = Math.max(500, s.left);
    return;
  }
  switch (s.mode) {
    case "extra":
    case "cz":
      s.czActor = spin.session?.actor ?? "";
      if (
        s.passed ||
        event === "pass" ||
        (s.mode === "cz" && s.since >= (s.ceiling ?? 850))
      ) {
        if (s.mode === "cz") return beginAT(s, track, s.returning);
        // An old mid-spin save may predate the move of the 1/32 off the last game.
        s.legacyUpgrade = !spin.upperDrawn && !spin.forced && s.left > 1;
        return upperAward(s, false, spin.session?.reveal === "revive");
      }
      if (--s.left > 0) return;
      if (s.mode === "extra") return finishAT(s);
      if (s.since >= 101) s.returning = false;
      s.mode = "normal";
      s.retry = true;
      break;
    case "bonus":
      s.left -= nominal;
      if (s.bonusType === "opening") {
        if (spin.openingSkill) applySkill(s, spin.openingSkill);
      } else if (spin.points) awardPoints(s, spin.points);
      if (s.left <= 0) {
        if (readyForFinale(s)) return playFinale(s, track, spin.afterFinale);
        openGifts(s);
        s.mode = "rush";
        s.left = s.resume;
        if (s.bonusType !== "opening") announce(s, "encore", "アンコール！");
        advanceRush(s, spin.ticketDrive);
      }
      break;
    case "rush":
      s.left--;
      advanceRush(s, spin.ticketDrive);
      break;
  }
}
