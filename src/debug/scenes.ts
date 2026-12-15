import { initial } from "../engine/game.ts";
import { challenges } from "../engine/practice.ts";
import { flags } from "../engine/rules.ts";
import type { Flag, GameState, HoldStory, Party } from "../engine/types.ts";
import { stories } from "../st-story.ts";
import type { Draft } from "./draw-fields.ts";

// These are drafts for the ordinary draw form. They never carry a second
// reservation, a saved scene ID, or a command for the game engine to run.
export interface Highlight {
  id: string;
  label: string;
  image: string;
  flag: Flag;
  details: Draft;
  guide: string;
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
      "1G遊ぶと次のレバーから2ビート目。最後の一音を止め、もう一度レバーで結果へ。",
  };
}

function freeze(flag: Party): Highlight {
  return {
    id: flag,
    label: flags[flag] + "・レバー停止",
    image: flag === "extra" ? "assets/wagakki" : "assets/session",
    flag,
    details: {
      game: "4",
      result: "now",
      role: "miss",
      freeze: flag === "cz" ? "green" : "red",
    },
    guide: "1G遊ぶと次のレバーで色付きのリール停止。2.5秒後に成功を確認。",
  };
}

function section(
  phase: "intro" | "main" | "st",
  name: string,
  left: string,
): Group {
  const lengths = { count: "2", answer: "3", unison: "5" };
  const story = (id: HoldStory): Highlight => {
    const { rank, title } = stories[id];
    const length = lengths[id];
    return {
      id: phase + "-" + id,
      label: left + "G・" + rank + " " + title,
      image: "assets/st-" + id,
      flag: "hold",
      details: {
        phase,
        left,
        track: id === "answer" ? "guitar" : "drum",
        hold: "judge",
        story: id,
        holdTotal: length,
        holdLeft: length,
        kind: "auto",
      },
      guide:
        "1G遊ぶと次のレバーから" +
        name +
        "で" +
        length +
        "Gの物語。最後まで止め、次のレバーでボーナス確定へ。",
    };
  };
  return {
    name: name + " " + left + "G",
    scenes: [story("count"), story("answer"), story("unison")],
  };
}

export function highlights(): Group[] {
  return [
    {
      name: "通常時",
      scenes: [
        {
          id: "park-red",
          label: "夜の公園・赤いセリフ",
          image: "assets/night-park",
          flag: "park",
          details: { gate: "101", left: "1", destination: "cz", tone: "red" },
          guide:
            "次のレバーで公園最後の赤いセリフ。3本止め、次のレバーで練習へ。",
        },
        {
          id: "park-duo",
          label: "夜の公園・二人の声",
          image: "assets/night-park",
          flag: "park",
          details: {
            gate: "251",
            left: "1",
            destination: "high",
            tone: "special",
          },
          guide:
            "次のレバーで二人が同時に話します。3本止め、次のレバーで練習へ。",
        },
        {
          id: "green-room",
          label: "高確・楽屋への掛け合い",
          image: "assets/green-room",
          flag: "boost",
          details: { boostPhase: "first", boost: "20" },
          guide:
            "次のレバーから2Gの会話。途中で別の当選がなければ3G目に楽屋へ。",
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
      scenes: [freeze("cz"), freeze("high"), freeze("extra")],
    },
    section("intro", "初回ST", "20"),
    section("main", "前半ST", "50"),
    section("st", "アンコールST", "10"),
    {
      name: "LIVE JUDGE・特化",
      scenes: [
        {
          id: "judge-blue",
          label: "青7・第3停止で枚数加算",
          image: "assets/judge-blue",
          flag: "judge",
          details: {
            kind: "blue",
            outcome: "auto",
          },
          guide:
            "1G遊び、確定画とLIVE JUDGEを各1G。青7が揃ったら0枚で始まり、1G目の第3停止で上乗せ。",
        },
        {
          id: "judge-double",
          label: "赤7ダブル・200枚",
          image: "assets/judge-double",
          flag: "judge",
          details: { kind: "double" },
          guide:
            "1G遊び、確定画とLIVE JUDGEを各1G。次のレバーで赤7が2列に揃います。",
        },
        {
          id: "drive",
          label: "DUAL DRIVE・開幕",
          image: "posters/legend",
          flag: "legend",
          details: { track: "guitar", left: "7" },
          guide:
            "1G遊び、ボーナス確定画でもう1G。次のレバーでサイレン、3本止めて上乗せ。",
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
    s.boost ||
    s.boostView ||
    s.stamps !== null ||
    s.returning ||
    s.live ||
    s.since + 3 >= (s.ceiling ?? 850)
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
    movies,
    scores,
    records,
    meters,
    setting,
    rhythm,
    mirror,
    scrollRate,
    manualBet,
    vibrate,
    subtitles,
    moviesMode,
    signal,
    setlist,
    timing,
  } = s;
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
    movies,
    scores,
    records,
    meters,
    setting,
    rhythm,
    mirror,
    scrollRate,
    manualBet,
    vibrate,
    subtitles,
    moviesMode,
    signal,
    setlist,
    timing,
  };
}

export function unavailable(s: GameState, flag: Flag) {
  if (
    s.moviesMode === "off" &&
    (flag === "cz" || flag === "high" || flag === "extra")
  )
    return "逆回転を見るには「演出動画」を「すべて再生」にしてください。";
  if ((flag === "park" || flag === "boost") && s.subtitles === "off")
    return "「遊技中のセリフ字幕」を「常に表示」にしてください。";
  return "";
}
