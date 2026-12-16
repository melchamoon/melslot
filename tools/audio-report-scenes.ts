import type { BonusMusic } from "../src/bonus-track.ts";
import type { Cue } from "../src/sample-bank.ts";
import type { Track } from "../src/tracks.ts";
import type { Part } from "../src/zone-score.ts";

export const trackScenes: Record<Track, string> = {
  normal:
    "通常時の町・楽屋、オープニング。夜の公園の音源を読み込めない場合にも流れる。",
  chance: "練習用のパック音源を読み込めない場合。",
  songDrum: "ドラムの楽曲チャレンジと映像の試写。",
  songGuitar: "ギターの楽曲チャレンジと映像の試写。",
  songDuo: "合奏の楽曲チャレンジと映像の試写。",
  cz: "セッション系 CZ のパック音源を読み込めない場合。",
  rush: "通常 AT でパック音源を読み込めない場合。",
  bonus: "ボーナス曲のパック音源を読み込めない場合。",
  legend:
    "選曲表に登録されている DUAL DRIVE の旧曲。現行の遊技では再生箇所を確認できず。",
  upper: "上位 AT のパック音源を読み込めない場合。",
  finale: "完走後、屋上で花火を見るフィナーレと映像の試写。",
};

export const partScenes: Record<Part, [title: string, scene: string]> = {
  rehearsal: ["ループ#160", "ドラム・ギターの練習。"],
  session: ["ループTAZ#04", "セッション・超セッションとセッション映像の試写。"],
  festival: ["ループ#158", "和楽器セッション。"],
  live: [
    "ループTAZ#1",
    "初回・前半 ST。効果音を切った状態での ST 映像の試写にも使う。",
  ],
  park: ["ループ#164", "夜の公園。"],
  encore: ["ループ#10", "アンコール ST。"],
};

export const bonusScenes: Record<BonusMusic, string> = {
  originalBonus:
    "赤7ダブル、DUAL BONUS の払い出し、通常時に試写するボーナスライブ映像。",
  prologueBonus: "プロローグBONUS。確定画面の次のレバーで流れ始める。",
  singleBonus: "赤7シングル。",
  blueBonus: "青7。SKY BONUS の枚数決定から払い出しまで続く。",
  driveBonus: "DUAL DRIVE の上乗せ区間と、DUAL DRIVE 映像の試写。",
};

type CabinetCue = Exclude<Cue, `overlay${string}`> | "overlayResultRainbowB";
export const cueScenes: Record<CabinetCue, string> = {
  freeze: "レバーでリールロックが始まるとき。",
  reveal: "セッション突入・ST の物語開始、赤7シングル・ダブルの逆回転開始。",
  power: "楽屋に移るとき。",
  dialogue: "新しいセリフが表示されたとき。",
  result: "ボーナス終了の最後の停止。",
  session:
    "弱・強セッション目の入賞、練習への誘い、ST の物語で縁が青・黄・緑・赤に変わるとき、青7の枚数決定中のリール停止。",
  reelStop: "通常のリール停止。7 揃いでは大当り音と重なる。",
  jackpot:
    "ボーナス確定の逆回転から確定画面まで。上位への復帰告知や擬似導光板のプレビューにも使う。",
  stEntry:
    "各 ST の開始やボーナス後の復帰の初回レバー。ST 映像の試写にも使う。",
  bell: "ベルが第3停止で入賞したとき。",
  melon: "スイカが第3停止で入賞したとき。",
  cherry: "通常チェリーが第3停止で入賞したとき。",
  skillUp: "練習で青のマスが新しく点灯したとき。",
  fullCombo: "練習で緑のマスが新しく点灯したとき。",
  excellent: "練習で赤のマスが新しく点灯したとき。",
  rise: "セッション突入・ST の物語開始でセッション柄が揃うとき、ST の V 確定の第3停止、LIVE JUDGE の開始レバー。",
  buildUp: "ST の決着レバー。",
  normalCut: "ST の決着で、第1停止に通常カットが出たとき。楽屋移行と同じ素材。",
  hotCut: "ST の虹点灯・赤カット、練習の赤、青7の合計枚数確定。",
  mechanism: "青7の逆回転が始まるとき。",
  jackpotHit: "7 が揃った瞬間。",
  judgeStick: "LIVE JUDGE 第1停止。めるちゃものスティック。",
  judgeGuitar: "LIVE JUDGE 第2停止。ナギのギター。",
  judgeImpact: "LIVE JUDGE 第3停止。「レバーを叩け！」の衝撃音。",
  driveBlackout: "DUAL DRIVE の確定画面が暗転する瞬間。",
  sirenHigh: "DUAL DRIVE のロゴ出現と、DUAL DRIVE 映像の試写。",
  overlayResultRainbowB:
    "DUAL DRIVE の最終停止後、BET で合計枚数のリザルトを開いたとき。",
};
