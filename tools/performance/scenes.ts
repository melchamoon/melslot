import assert from "node:assert/strict";
import { startDebug, stopDebug } from "../../src/debug/draw.ts";
import type { Draft } from "../../src/debug/draw-fields.ts";
import { describe } from "../../src/debug/draw-plans.ts";
import {
  debugPreferences,
  type DebugPreferences,
} from "../../src/debug/preferences.ts";
import { prepareStage, type StageId } from "../../src/debug/stages.ts";
import { choices, prepareParody } from "../../src/debug/parody.ts";
import { byPlace } from "../../src/engine/parody.ts";
import { lengths } from "../../src/engine/parody-lengths.ts";
import { progress, unlockGames } from "../../src/skills/progress.ts";
import { initial, roles } from "../../src/engine/game.ts";
import type { Flag, GameState } from "../../src/engine/types.ts";
import { enterBonus } from "../../e2e/bonus-entry.ts";

/** One stretch of play. Its first lever leads straight to what it is about. */
export interface Scene {
  id: string;
  label: string;
  levers: number;
  /** Plays right after loading, while the titles are still being prepared. */
  cold?: true;
  /** Milliseconds from a lever to the first stop, which cuts some of them off. */
  look?: number;
  /** Milliseconds to watch the last picture instead of going on from it. */
  rest?: number;
  /** Buttons to press after the final game, e.g. to complete a visit. */
  buttons?: readonly string[];
  seed: () => Seed;
}
export interface Seed {
  s: GameState;
  debug: DebugPreferences;
}

function game(values: Partial<GameState> = {}): Seed {
  // Node draws this place outside the page's repeatable random stream.
  // Fix it and give the player enough medals never to stop for a loan.
  return {
    s: {
      ...initial({ place: "night", remaining: 40, pending: false }),
      coins: 3000,
      ...values,
    },
    debug: debugPreferences(),
  };
}
/** Leaves a draw to the next lever, as the debug menu does. */
function queue(seed: Seed, flag: Flag, details?: Draft) {
  seed.debug.force = flag;
  if (!details) return seed;
  const { data } = describe(flag, details);
  for (const [name, value] of Object.entries(details))
    assert.equal(data[name], value, `${flag} ignores ${name}`);
  seed.debug.details = data;
  return seed;
}
function played(seed: Seed, flag: Flag, details?: Draft) {
  queue(seed, flag, details);
  assert(
    startDebug(seed.s, seed.debug, () => 0.93),
    flag,
  );
  for (const reel of seed.s.spin?.nav ?? [0, 1, 2])
    assert(stopDebug(seed.s, seed.debug, reel), flag);
  return seed;
}
function stage(id: StageId, choice: Partial<DebugPreferences>): Seed {
  const { s, debug } = game();
  const state = prepareStage(s, id, () => 0.93);
  assert(state, id);
  state.daily = s.daily;
  return { s: state, debug: { ...debug, ...choice } };
}
function gifts() {
  const seed = game();
  enterBonus(seed.s, "bonus");
  played(seed, "miss");
  seed.s.points = 95;
  return queue(seed, "strong");
}
function parody(key: keyof typeof choices): Scene {
  const id = key === "rpg" ? "pledge" : "parody-" + key;
  return {
    id,
    label: "中段チェリー・" + choices[key],
    // Include the lever that confirms the award or returns to the payout.
    levers: lengths[key === "mai" ? "shop" : key] + 1,
    seed: () => {
      const seed = game();
      const preview = prepareParody(seed.s, key);
      assert(preview, key);
      const { state } = preview;
      const place = state.daily.place;
      state.daily =
        byPlace[place] === key ? { ...seed.s.daily, place } : seed.s.daily;
      return queue({ ...seed, s: state }, "middleCherry");
    },
  };
}
function lastPayout() {
  const seed = stage("pay", {});
  // With room for the shop film the cherry would hide the note effect.
  while (seed.s.left > roles.bell[1]) played(seed, "bell");
  seed.debug.payNote = 500;
  return seed;
}
function autoSpin() {
  const seed = game({ games: 6000, at: 1 });
  const skills = progress(seed.s);
  skills.introduced = true;
  skills.levels = { autoPlay: 2, waitCut: 5 };
  return queue(seed, "replay");
}
const draw = (flag: Flag, details?: Draft) => () =>
  queue(game(), flag, details);

/** Long enough for a title that the first stop would clear. */
const titled = 3500;

export const scenes: Scene[] = [
  {
    id: "startup",
    label: "起動直後の通常時",
    levers: 3,
    cold: true,
    seed: draw("replay"),
  },
  {
    id: "daily",
    label: "通常時の会話と小役",
    levers: 5,
    seed: () => queue(game({ since: 50 }), "cherry"),
  },
  {
    id: "wipe",
    label: "日常の場所の移動",
    levers: 2,
    seed: () =>
      game({
        since: 5,
        daily: { place: "arcade", remaining: 0, pending: true },
      }),
  },
  {
    id: "training",
    label: "秘密の特訓場への突入",
    levers: 4,
    look: titled,
    seed: draw("boost", { boostPhase: "second" }),
  },
  {
    id: "park",
    label: "夜の公園",
    levers: 4,
    look: titled,
    seed: draw("park", {
      gate: "101",
      left: "3",
      destination: "cz",
      tone: "red",
    }),
  },
  {
    id: "omen",
    label: "直撃・天井の予告から当選",
    levers: 5,
    // The one with a ripple of light on every beat.
    seed: draw("omen", { omen: "beat", award: "at" }),
  },
  parody("rpg"),
  {
    id: "stamp",
    label: "楽曲失敗からスタンプカードの獲得",
    levers: 3,
    look: titled,
    // The card only falls in after a song that was lost.
    seed: () =>
      game({ cue: { left: 1, track: "drum", prize: "", card: true } }),
  },
  {
    id: "practice",
    label: "練習開始と目盛り",
    levers: 4,
    look: titled,
    seed: draw("practice8", { game: "1", prize: "cz", hint: "3" }),
  },
  {
    id: "song",
    label: "楽曲チャレンジから超セッション",
    levers: 6,
    look: titled,
    seed: draw("songDuo", { songGame: "1", game: "8", prize: "high" }),
  },
  {
    id: "retry",
    label: "楽曲失敗からもう一回",
    levers: 4,
    look: titled,
    seed: draw("songDrum", { songGame: "3", prize: "", route: "retry" }),
  },
  {
    id: "session",
    label: "セッションチャレンジ",
    levers: 4,
    seed: draw("cz", { game: "1" }),
  },
  {
    id: "session-win",
    label: "セッション成功からプロローグBONUS",
    levers: 5,
    seed: draw("high", { game: "4", result: "now", role: "miss" }),
  },
  {
    id: "wagakki",
    label: "和楽器セッション成功から超ライブRUSH",
    levers: 5,
    seed: draw("extra", { game: "4", result: "now", role: "miss" }),
  },
  {
    id: "rush",
    label: "プロローグBONUS終了からライブRUSH",
    levers: 6,
    seed: draw("at", { phase: "opening", left: "15" }),
  },
  {
    id: "encore",
    label: "前半STからアンコールRUSH",
    levers: 4,
    seed: draw("at", { phase: "main", left: "1", hold: "none" }),
  },
  {
    id: "hold",
    label: "必殺ライブチャレンジの失敗と復活",
    levers: 8,
    seed: draw("hold", {
      phase: "main",
      hold: "overturn",
      cutIn: "red",
      kind: "double",
    }),
  },
  {
    id: "judge",
    label: "LIVE JUDGE から赤7ダブルの3Dライブ",
    levers: 7,
    seed: draw("judge", { kind: "double" }),
  },
  {
    id: "gifts",
    label: "ボーナス中の宝箱",
    levers: 3,
    seed: gifts,
  },
  {
    id: "sky",
    label: "SKY BONUS（STAR MINE）",
    levers: 6,
    seed: () => stage("sky", { skyLuck: "big" }),
  },
  {
    id: "drive",
    label: "DUAL DRIVE の突入と上昇",
    levers: 8,
    seed: () => stage("climb", { climbLuck: "moon" }),
  },
  {
    id: "drive-back",
    label: "DUAL DRIVE の締めの画面から復活",
    // One of them only hurries the total along.
    levers: 4,
    seed: () => stage("climb", { climbLuck: "back" }),
  },
  {
    id: "pay",
    label: "DUAL BONUS の上乗せ",
    levers: 4,
    seed: () => stage("pay", { payNote: 300 }),
  },
  {
    id: "finale",
    label: "グランドフィナーレ",
    levers: 4,
    seed: draw("finale"),
  },
  {
    id: "pay-500",
    label: "DUAL BONUS 終盤の500枚上乗せ",
    levers: 1,
    // Let the last increase and both bursts of confetti finish.
    rest: 8000,
    seed: lastPayout,
  },
  {
    id: "shrine",
    label: "めるちゃも神社の参拝とお礼",
    levers: 1,
    seed: () => queue(game({ games: 99, since: 99 }), "replay"),
    buttons: ["#shrine-pray", "#shrine-back"],
  },
  {
    id: "skills",
    label: "スキル解放からツリーを開いて速打ちを取得",
    levers: 1,
    seed: () => queue(game({ games: unlockGames - 1, at: 1 }), "replay"),
    buttons: [
      "#skillOpen",
      '#skillFloor [data-id="waitCut"]',
      '#skillDetail [data-do="buy"]',
      "#skillShut",
      "#ok",
    ],
  },
  {
    id: "auto-spin",
    label: "通常時の倍速オートスピン",
    levers: 1,
    seed: autoSpin,
    buttons: ["#spinRate", "#spinRun", "#spinRun"],
  },
  ...(Object.keys(choices) as (keyof typeof choices)[])
    .filter((key) => key !== "rpg")
    .map(parody),
];

/** The scenes that were asked for, or all of them. A shard is "1/3". */
export function chosen(
  { scenes: ids = "", shard = "1/1" },
  known: readonly Scene[] = scenes,
) {
  const names = ids.split(/[\s,]+/).filter(Boolean);
  const unknown = names.filter((id) => !known.some((one) => one.id === id));
  if (unknown.length) throw Error(`ない場面です: ${unknown.join(", ")}`);
  const [index, total] = shard.split("/").map(Number);
  return known
    .filter(({ id }) => !names.length || names.includes(id))
    .filter((_, i) => i % total === index - 1);
}
