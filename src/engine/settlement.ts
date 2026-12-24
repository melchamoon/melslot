import { sessionEntry } from "./session-run.ts";
import { livePointLimit } from "./live-points.ts";
import { medalDifference } from "./medals.ts";
import { normalCeiling } from "./ceiling.ts";
import { emptyMeter } from "./counters.ts";
import { beginJudge } from "./live-judge.ts";
import { rightFor } from "./judge-right.ts";
import type {
  Instrument,
  Clip,
  Party,
  Spin,
  GameState,
  Verdict,
} from "./types.ts";
import { currentLegend, startLegend, legendGain } from "./legend.ts";
import { settlePledge } from "./pledge.ts";
import { finalSong, inPractice } from "./practice.ts";
import { boostPhase, settleBoost } from "./boost.ts";
import { settleTalk } from "../training-room.ts";
import { settleNormal } from "./normal.ts";
import {
  openLive,
  closeLive,
  qualifyingNet,
  readyForFinale,
} from "./results.ts";
import { baseSkills, rushGames, settleHold } from "./rush.ts";
import { applySkill, openGifts, awardPoints, resetGifts } from "./gifts.ts";
import {
  bonusConsumption,
  finaleGames,
  lotteryRole,
  roles,
  spilledBell,
} from "./rules.ts";
import { sessionGames } from "./session-cz.ts";
import { beginReels, leftVictory, leftVictoryRole } from "./reels.ts";
import { showVerdict } from "./verdict.ts";
function log(s: GameState, label: string, game = s.games) {
  s.history.unshift({ g: game, label, diff: medalDifference(s) });
  if (s.history.length > 30) s.history.pop();
}
// Keep tier information in the history, never in a live or restored LCD cue.
function liveCaption(label: string) {
  return label
    .replace(/上位ライブ[ 　]*再セット/g, "再セット")
    .replace(/上位[ 　]*/g, "");
}
function announce(s: GameState, clip: Clip, label: string) {
  s.lastClip = clip;
  s.message = liveCaption(label);
  log(s, label);
}

// A new win on a failed story's announcement lever uses that very spin
// as the bonus confirmation game. An already secured revival keeps its plan.
export function rewriteStoryFailure(s: GameState, verdict: Verdict | null) {
  const spin = s.spin;
  if (
    !spin ||
    verdict?.won !== false ||
    verdict.kind !== "hold" ||
    s.rematch?.right
  )
    return;
  const right = spin.rush?.right ?? spin.rush?.hold?.right;
  if (!right) return;
  beginJudge(s, right, spin.setting);
  spin.rush = null;
  const meter = (s.meters[spin.setting] ??= emptyMeter());
  meter.hits++;
  meter.judging++;
  s.message = "ボーナス確定！";
  log(s, s.message, s.games + 1);
  const win = { ...verdict, kind: "judge", won: true, clip: "bonus" } as const;
  s.verdict = win;
  beginReels(s);
  showVerdict(s, win);
  spin.verdict = win;
}
function upperAward(s: GameState, drive = false) {
  if (!s.live) openLive(s);
  if (drive) {
    startLegend(s);
    return announce(s, "legend", "DUAL DRIVE！");
  }
  s.upper = true;
  s.top++;
  s.mode = "rush";
  s.phase = "main";
  s.left = rushGames.main;
  announce(s, "live", "上位ライブRUSH！");
}
function beginCZ(s: GameState, type: Party, drive = false) {
  const guaranteed = type === "extra" && s.upperTicket;
  s.upper = false;
  s.bonusType = "";
  s.phase = "";
  s.high = type === "high";
  s.upperTicket = false;
  delete s.run;
  s.left = sessionGames[type];
  if (type === "extra") {
    if (!s.live && (s.mode === "normal" || s.mode === "cz")) {
      s.earned = 0;
      s.chain = 0;
      openLive(s);
    }
    s.mode = "extra";
    s.extra++;
    s.points = 0;
    if (guaranteed) return upperAward(s, drive);
    announce(s, "session", "和楽器セッション突入！");
  } else {
    s.live = null;
    s.cz++;
    s.mode = "cz";
    announce(s, "session", s.high ? "超セッション！" : "セッション開始！");
  }
}
function beginAT(s: GameState, track: Instrument, upper = false) {
  openLive(s);
  resetGifts(s);
  s.upperTicket = false;
  s.at++;
  s.since = 0;
  s.upper = upper;
  s.ceiling = normalCeiling;
  s.returning = false;
  s.skills = baseSkills();
  s.doubleNext = false;
  s.hold = s.rematch = null;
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
  s.resume = rushGames[s.phase];
  s.left = 100;
}
function finishAT(s: GameState) {
  s.upperTicket = false;
  s.skills = baseSkills();
  s.doubleNext = false;
  resetGifts(s);
  closeLive(s);
  s.liveEnded = true;
  s.since = 0;
  s.returning = s.upper;
  s.ceiling =
    s.mode === "extra"
      ? 250
      : s.upper
        ? normalCeiling
        : s.phase === "intro"
          ? 600
          : null;
  s.mode = "normal";
  s.left = 0;
  s.phase = "";
  s.upper = false;
  s.points = 0;
  s.message = "ライブ終了　" + s.earned + "枚";
  log(s, (s.chain ? s.chain + "連　" : "") + "払出 " + s.earned + "枚");
}
function advanceRush(s: GameState, drive?: boolean) {
  if (s.points >= livePointLimit && (s.phase === "st" || !s.left)) {
    if (!s.upper) return beginCZ(s, "extra", drive);
    s.points -= livePointLimit;
    s.phase = "main";
    s.left = rushGames.main;
    announce(s, "encore", "上位RUSH 復活！");
  }
  if (s.left > 0) return;
  if (s.phase === "main") {
    s.phase = "st";
    s.left = rushGames.st;
    s.message = "アンコール！";
  } else finishAT(s);
}
// Charge subsequent thresholds from the same nominal balance as the first.
function playFinale(
  s: GameState,
  track: Instrument,
  special: boolean | undefined,
) {
  if (!s.live || s.mode === "normal" || s.mode === "cz") beginAT(s, track);
  if (!s.live) throw new Error("Missing live at finale");
  s.live.anchor = qualifyingNet(s);
  resetGifts(s);
  s.upperTicket = false;
  s.skills = baseSkills();
  s.hold = s.rematch = null;
  s.doubleNext = false;
  s.legend = null;
  s.bonusType = "";
  s.mode = "finale";
  s.phase = "main";
  s.left = finaleGames;
  s.points = 0;
  s.resume = rushGames.main;
  s.finaleDrive = !!special;
  s.finales++;
  announce(s, "finale", "グランドフィナーレ");
}

// Only the accepted lever after all three stops reveals the saved route.
export function leaveFinale(s: GameState) {
  if (s.mode !== "finale" || s.left) return;
  if (!s.finaleDrive) {
    if (!s.upper) s.top++;
    s.upper = true;
    s.mode = "rush";
    s.left = s.resume;
    log(s, "フィナーレ → 上位ライブ！");
    return;
  }
  s.finaleDrive = false;
  startLegend(s);
  log(s, "フィナーレ → DUAL DRIVE！");
  // This award occurs outside the usual third-stop accounting.
  const meter = (s.meters[s.setting] ??= emptyMeter());
  meter.hits++;
  meter.legend++;
  s.verdict = { won: true, kind: "legend", clip: "finale" };
  prepareDriveJudge(s, s.setting);
}
export function prepareDriveJudge(s: GameState, setting: GameState["setting"]) {
  s.judge = { step: "win", floor: "double", setting, drive: true };
}
function payout(s: GameState, { role, answer }: Spin) {
  if (s.lastRole === role) return roles[role][1];
  return answer ? spilledBell : 0;
}
// The words after a navigated bell that did not pay in full.
function spillCaption({ nav, stopped }: Spin) {
  if (!nav) return "";
  return stopped.some((n, i) => n !== nav[i]) ? "押し順ミス" : "目押しミス";
}
export function paySpin(s: GameState, spin: Spin) {
  const { role } = spin;
  if (!spin.idle) {
    s.boostView = spin.boostView ?? boostPhase(s);
    settleTalk(s, spin);
  }
  // What the machine itself would have let the player win.
  const nominal = spin.answer && !spin.nav ? spilledBell : roles[role][1];
  s.pay = payout(s, spin);
  s.coins += s.pay;
  s.totalOut += s.pay;
  s.replay = role === "replay";
  s.message = s.lastRole === role ? "" : spillCaption(spin);
  s.common = !!spin.common;
  if (s.mode === "normal" || s.mode === "cz") {
    if (!spin.idle) s.since++;
  } else {
    s.earned += s.pay;
    if (s.live && nominal > s.pay)
      s.live.missed = (s.live.missed ?? 0) + nominal - s.pay;
    s.best = Math.max(s.best, s.earned);
  }
}

function advanceBonus(s: GameState, spin: Spin) {
  s.left -= bonusConsumption(spin);
  if (s.bonusType === "opening") {
    if (spin.openingSkill) applySkill(s, spin.openingSkill);
  } else if (spin.points) awardPoints(s, spin.points);
  if (s.left > 0) return;
  if (readyForFinale(s)) return playFinale(s, spin.track, spin.afterFinale);
  openGifts(s);
  s.mode = "rush";
  s.left = s.resume;
  if (s.bonusType !== "opening")
    announce(s, "encore", s.phase === "st" ? "アンコール！" : "ライブRUSH！");
  advanceRush(s, spin.ticketDrive);
}

export function advanceGame(s: GameState, spin: Spin) {
  if (spin.idle) return;
  // The success announcement settles its payout before the new ST starts.
  if (spin.verdict?.kind === "upper") return;
  if (settlePledge(s, spin)) return;
  const { event, role, track } = spin;
  const songCleared = finalSong(s);
  if (s.mode === "finale") {
    s.left--;
    return;
  }
  const blueAmount =
    s.amount?.kind === "blue" || s.amountResult?.kind === "blue";
  if (
    role === "middleCherry" &&
    (s.mode === "rush" || s.mode === "bonus") &&
    !currentLegend(s)
  ) {
    if (!blueAmount) s.points = Math.max(livePointLimit, s.points);
    s.upperTicket = !s.upper;
  }
  // A paid reveal and the one LIVE JUDGE game settle their real small
  // roles. Neither advances the ST timer or starts a second story.
  if (s.judge) {
    if (s.judge.step === "live") s.judge.step = "ready";
    if (!s.judge.drive && role === "middleCherry") {
      s.judge.floor = "double";
      s.judge.middle = true;
    }
    return;
  }
  if (blueAmount) return;
  if (s.rematch?.right && spin.rush?.pursuit && spin.rush.right) {
    const { right } = spin.rush;
    const peak = spin.verdict?.rim === 5 ? 4 : spin.verdict?.rim;

    s.hold = {
      part: s.rematch.part,
      story: "unison",
      total: 2,
      left: 1,
      pursuit: true,
      peak,
      move: 9,
      right,
      ...(right.middle ? { middle: true as const } : {}),
    };
    s.rematch = null;
    return;
  }
  const h = s.hold;
  if (h?.story && spin.rush?.final && !h.pursuit && !event) {
    const right = spin.rush.right;
    if (!right || h.revival === "win") {
      s.rematch = {
        story: h.story,
        part: h.part,
        ...(right ? { right } : {}),
      };
      s.hold = null;
      return;
    }
  }
  if (spin.rush?.right || event === "judge") {
    const outside = s.mode !== "rush";
    if (event === "judge") {
      if (outside) beginAT(s, track, s.returning);
      s.mode = "rush";
      s.phase = "main";
      s.left = rushGames.main;
      s.cue = s.park = s.legend = s.stamps = null;
      s.boost = 0;
      s.boostView = "";
      delete s.boostTalk;
      delete s.boostRare;
    }
    beginJudge(s, spin.rush?.right ?? rightFor(s), spin.setting);
    // A win from outside the ST has not spent a game of its first half.
    if (outside) s.resume = rushGames.main;
    return announce(s, "bonus", "ボーナス確定！");
  }
  s.rematch = null;
  const entry = spin.rush?.hold;
  if (entry?.guaranteed && !s.hold) {
    const matched = leftVictoryRole(role)
      ? leftVictory(s, spin)
      : s.lastRole === role;
    if (!matched) entry.vMissed = true;
  }
  if (s.mode === "rush" && settleHold(s, spin.rush)) return;
  if (event && event !== "pass") {
    s.park = null;
    resetGifts(s);
    s.stamps = null;
    s.cue = null;
    s.legend = null;
    s.boost = 0;
    s.hold = s.rematch = null;
  }
  if (event === "finale") return playFinale(s, track, false);
  if (event === "legend") {
    if (s.mode === "extra") return upperAward(s, true);
    // The history must not tell this live from one with an ordinary bonus.
    if (s.mode === "normal" || s.mode === "cz") beginAT(s, track, s.returning);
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
    s.left = rushGames.main;
    return announce(s, "encore", "上位ライブRUSH！");
  }
  if (event === "hold") {
    if (s.mode !== "rush") {
      beginAT(s, track);
      s.lastClip = "";
      s.mode = "rush";
      s.left = rushGames.intro;
      s.cue = null;
      s.stamps = null;
    }
    settleHold(s, {
      hold: {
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
      s.ceiling = normalCeiling;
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
        : event === "boost"
          ? (spin.cue ?? null)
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
  switch (s.mode) {
    case "extra":
    case "cz":
      if (event === "pass") {
        if (s.mode === "cz") return beginAT(s, track, s.returning);
        return upperAward(s);
      }
      if (sessionEntry(spin.verdict) && !s.run) return;
      if (s.run) {
        if (s.left > 0) {
          s.left--;
          return;
        }
        if (s.run.locked || lotteryRole(spin) !== "miss") return;
      } else if (--s.left > 0) return;
      if (s.mode === "extra") return finishAT(s);
      if (s.since >= 101) s.returning = false;
      s.mode = "normal";
      break;
    case "bonus":
      return advanceBonus(s, spin);
    case "rush":
      s.left--;
      advanceRush(s, spin.ticketDrive);
      break;
  }
}
