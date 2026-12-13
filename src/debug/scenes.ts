import { broke } from "../engine/game.ts";
import { challenges, inPractice } from "../engine/practice.ts";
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
    image: "posters/" + track,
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
    label: flags[flag] + "・3段ロック",
    image: flag === "extra" ? "assets/wagakki" : "assets/session",
    flag,
    details: {
      game: "4",
      result: "now",
      role: "miss",
      lock: "3",
      color: flag === "high" ? "green" : "blue",
      actor: flag === "high" ? "N" : "M",
    },
    guide:
      "次のレバーでLOCK 1。1本ずつ止めてFREEZEまで進み、次のレバーで成功を確認。",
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
          label: "青7・4回の枚数加算",
          image: "assets/judge-blue",
          flag: "judge",
          details: {
            kind: "blue",
            outcome: "miss",
            lever: "5",
            first: "15",
            second: "30",
            third: "50",
          },
          guide:
            "1G遊び、確定画とLIVE JUDGEを各1G。レバーで青7、次の1Gで300枚から400枚へ。",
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
            "1G遊んで次のレバーで特化ゾーンへ。3本ずつ止めて枚数を上乗せします。",
        },
      ],
    },
  ];
}

// Only the shortcut needs a clean handoff. The ordinary editor can still
// queue a future draw while the player finishes the current one.
export function unavailable(s: GameState, flag: Flag) {
  if (s.spin) return "回転中です。3本とも止めてください。";
  if (s.judge || s.amount) return "判定と枚数決定を終えてください。";
  if (s.verdict || s.attack || s.hold || s.legacyUpgrade)
    return "進行中の演出と結果を先に確認してください。";
  if (s.mode === "bonus" || s.mode === "legend")
    return "ボーナスの終了後に予約できます。";
  if (s.cue && !inPractice(s.cue))
    return "今の楽曲を演奏し終えてから予約してください。";
  if (broke(s)) return "メダルを借りてから予約してください。";
  if (
    flag.startsWith("song") &&
    s.mode === "normal" &&
    s.ceiling !== null &&
    s.since + 3 >= s.ceiling
  )
    return "天井が近いため、楽曲を最後まで再現できません。";
  if (
    s.moviesMode === "off" &&
    (flag === "cz" || flag === "high" || flag === "extra")
  )
    return "ロックを見るには「演出動画」を「すべて再生」にしてください。";
  if (flag === "boost" && (s.mode !== "normal" || s.cue))
    return "会話の1G目から見るには通常ステージで予約してください。";
  if ((flag === "park" || flag === "boost") && s.subtitles === "off")
    return "「遊技中のセリフ字幕」を「常に表示」にしてください。";
  return "";
}
