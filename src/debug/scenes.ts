import { climbGames } from "../engine/climb.ts";
import { activeCeiling } from "../engine/ceiling.ts";
import { initial } from "../engine/game.ts";
import { challenges } from "../engine/practice.ts";
import { flags } from "../engine/rules.ts";
import { rushGames } from "../engine/rush.ts";
import type { Flag, GameState, HoldStory, Party } from "../engine/types.ts";
import { moves } from "../engine/hold-story.ts";
import { omens } from "../engine/pledge.ts";
import { omenArt, omenVow } from "../omen-lines.ts";
import { premiereIds, premieres } from "../premiere.ts";
import { shotFile } from "../cue-shot.ts";
import { type Draft, omenNames } from "./draw-fields.ts";

// These are drafts for the ordinary draw form. They never carry a second
// reservation, a saved scene ID, or a command for the game engine to run.
export interface Highlight {
  id: string;
  label: string;
  image: string;
  flag: Flag;
  details: Draft;
  guide: string;
  // Keep the chosen result: an ordinary role never rewrites it.
  fixed?: true;
}
interface Group {
  name: string;
  scenes: Highlight[];
}

function song(flag: Flag, track: keyof typeof challenges): Highlight {
  return {
    id: flag,
    label: challenges[track][0] + "・終盤",
    image: "assets/challenge-" + track,
    flag,
    details: {
      songGame: "2",
      game: "8",
      prize: track === "duo" ? "high" : "cz",
      mark1: "1",
      mark3: "2",
      mark6: "3",
    },
    guide:
      "次のレバーから2ビート目。最後の一音を止め、もう一度レバーで結果へ。",
  };
}

function sessionWin(flag: Party): Highlight {
  return {
    id: flag,
    label: flags[flag] + (flag === "extra" ? "・合奏突破" : "・ユニゾン突破"),
    image: {
      cz: "assets/cz-win",
      high: "assets/high-win",
      extra: "assets/wa-win",
    }[flag],
    flag,
    details: {
      game: "4",
      result: "now",
      role: "miss",
    },
    guide: "第3停止で集中線が入り、次のレバーでセッション柄が揃います。",
  };
}

function section(phase: keyof typeof rushGames, name: string): Group {
  const left = String(rushGames[phase]);
  const lengths = { count: "2", answer: "3", unison: "4" };
  const story = (id: HoldStory): Highlight => {
    const move = { count: 1, answer: 5, unison: 9 }[id];
    const title = moves[move - 1];
    const length = lengths[id];
    return {
      id: phase + "-" + id,
      label: name + "・" + title,
      image: "assets/st-move-" + move,
      flag: "hold",
      details: {
        phase,
        left,
        track: id === "answer" ? "guitar" : "drum",
        hold: move === 9 ? "overturn" : "judge",
        move: String(move === 9 ? 6 : move),
        holdTotal: length,
        holdLeft: length,
        kind: "auto",
      },
      guide:
        "次のレバーから" +
        name +
        "で" +
        length +
        "Gの必殺ライブチャレンジ。" +
        (move === 9
          ? "失敗画面で3つ止めると、次のレバーで復活技が発動。"
          : "判定後のレバーでボーナス確定へ。"),
    };
  };
  return {
    name: name + " " + left + "G",
    scenes: [story("count"), story("answer"), story("unison")],
  };
}

// The first picture of each omen, and the calling card of the chain.
const omenScenes = omens.map(([omen]): Highlight => ({
  id: "omen-" + omen,
  // Its conditions choose the words of a chain.
  label: omenNames[omen].split("・")[0],
  image: shotFile(omenArt(omen)[0] ?? "glance").replace(/\.jpg$/, ""),
  flag: "omen",
  details: { omen, award: "at" },
  guide:
    "通常時なら今のステージのまま、次のレバーから3ゲームの予告。最後の第3停止で「" +
    omenVow(omen) +
    "」、次のレバーで告知します。",
}));

export function highlights(): Group[] {
  return [
    {
      name: "通常時",
      scenes: [
        ...omenScenes,
        {
          id: "park-red",
          label: "夜の公園・赤いセリフ",
          image: "assets/night-park",
          flag: "park",
          details: {
            gate: "101",
            left: "2",
            destination: "cz",
            tone: "red",
            line: "next",
          },
          guide:
            "次のレバーで公園に入り、その次のレバーでチェリーが成立して赤いセリフが出ます。3本止め、次のレバーで練習へ。",
        },
        {
          id: "park-duo",
          label: "夜の公園・二人の声",
          image: "assets/night-park",
          flag: "park",
          details: {
            gate: "251",
            left: "2",
            destination: "high",
            tone: "special",
            line: "next",
          },
          guide:
            "次のレバーで公園に入り、その次のレバーで二人が同時に話します。3本止め、次のレバーで練習へ。",
        },
        {
          id: "training-room",
          label: "高確・特訓場への突入",
          image: "assets/training-room",
          flag: "boost",
          details: {
            boostPhase: "first",
            boostTalk: "daily.invite.snack",
            boost: "20",
          },
          guide:
            "次のレバーから2Gの会話。途中で別の当選がなければ3G目に特訓場へ。",
        },
        {
          id: "training-miss",
          label: "高確・同じ会話の見送り",
          image: "assets/daily-walk",
          flag: "boost",
          details: { boostPhase: "miss", boostTalk: "daily.invite.snack" },
          guide:
            "次のレバーから突入と同じ2Gの会話。3G目はひと言で寄り道し、日常が続きます。",
        },
        {
          id: "training-key",
          label: "高確・借りた鍵の会話",
          image: "assets/cue-glance",
          flag: "boost",
          details: {
            boostPhase: "first",
            boostTalk: "daily.key.borrowed",
            boost: "20",
          },
          guide:
            "レア役のときに一部で出る会話。詳細の「開始位置」を「見送り」にすると同じ会話の見送りを確認できます。",
        },
      ],
    },
    {
      name: "楽曲チャレンジ",
      scenes: [
        song("songDrum", "drum"),
        song("songGuitar", "guitar"),
        song("songDuo", "duo"),
      ],
    },
    {
      name: "セッション",
      scenes: [sessionWin("cz"), sessionWin("high"), sessionWin("extra")],
    },
    section("intro", "初回ST"),
    section("main", "前半ST"),
    section("st", "アンコールST"),
    {
      name: "STチャンス演出",
      scenes: [
        {
          id: "st-fixed",
          label: "必殺ライブチャレンジ・結果固定",
          image: "assets/st-move-9",
          flag: "hold",
          details: {
            phase: "main",
            hold: "overturn",
            move: "4",
            cutIn: "normal",
          },
          guide:
            "次のレバーから必殺技の演出へ。途中の小役で結果は変わりません。",
          fixed: true,
        },
      ],
    },
    {
      name: "LIVE JUDGE・特化",
      scenes: [
        {
          id: "rare-navigation",
          label: "びっくりナビ・グランドフィナーレ",
          image: "assets/finale",
          flag: "finale",
          details: { track: "guitar", left: String(rushGames.main) },
          guide:
            "押すとすぐに完走へ。続けて「役」の「通常チェリー」を予約してレバーオン。3本のびっくりナビを確認できます。",
        },
        {
          id: "judge-blue",
          label: "青7・STAR MINE",
          image: "assets/judge-blue",
          flag: "judge",
          details: { kind: "blue" },
          guide:
            "確定画とLIVE JUDGEを各1G。青7が揃ったら、次のレバーから STAR MINE が始まります。",
        },
        {
          id: "judge-double",
          label: "赤7ダブル・200枚",
          image: "assets/judge-double",
          flag: "judge",
          details: { kind: "double" },
          guide: "確定画とLIVE JUDGEを各1G。次のレバーで赤7が2列に揃います。",
        },
        ...premiereIds.map((id) => ({
          id: "premiere-" + id,
          label: "プレミア・" + premieres[id].title,
          image: premieres[id].art,
          flag: "judge" as const,
          details: { kind: "bonus", premiere: id },
          guide:
            "次のレバーで通常どおりボーナス確定。告知の絵だけが少し遅れて替わります。",
        })),
        {
          id: "drive",
          label: "DUAL DRIVE・開幕",
          image: "posters/sky-climb",
          flag: "legend",
          details: { track: "guitar", left: String(climbGames) },
          guide:
            "確定画とLIVE JUDGEを各1G。次のレバーで暗転し、その次のゲームからギターで昇ります。",
        },
      ],
    },
  ];
}

export function needsSceneReset(s: GameState) {
  return !!(
    s.mode !== "normal" ||
    s.spin ||
    s.bet ||
    s.replay ||
    s.verdict ||
    s.resultNotice ||
    s.bonusNotice ||
    s.bonusResult ||
    s.judge ||
    s.amount ||
    s.amountResult ||
    s.cue ||
    s.park ||
    s.pledge ||
    s.boost ||
    s.boostView ||
    s.stamps !== null ||
    s.returning ||
    s.live ||
    // A conversation of three games, and then the omen of the ceiling.
    s.since + 6 >= activeCeiling(s)
  );
}

export function resetForScene(s: GameState): GameState {
  const {
    coins,
    loan,
    games,
    at,
    hits,
    cz,
    best,
    lives,
    totalIn,
    totalOut,
    forced,
    extra,
    top,
    legends,
    history,
    graph,
    finales,
    meters,
    setting,
    vibrate,
    skipParody,
  } = s;
  // A reset abandons the pending seven selection. Keep historical wins
  // but exclude unclassified entries from the per-setting breakdown.
  const settled = structuredClone(meters);
  for (const meter of Object.values(settled)) {
    meter.hits -= meter.judging;
    meter.judging = 0;
  }
  return {
    ...initial(),
    coins,
    loan,
    games,
    at,
    hits,
    cz,
    best,
    lives,
    totalIn,
    totalOut,
    forced,
    extra,
    top,
    legends,
    history,
    graph,
    finales,
    meters: settled,
    setting,
    vibrate,
    skipParody,
  };
}
