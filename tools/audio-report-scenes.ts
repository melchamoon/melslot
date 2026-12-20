import type { BonusMusic } from "../src/bonus-track.ts";
import type { Cue } from "../src/sample-bank.ts";
import type { Track } from "../src/tracks.ts";
import type { Part } from "../src/zone-score.ts";

export const trackScenes: Record<Track, string> = {
  normal: "通常時の町・楽屋。夜の公園の音源を読み込めない場合にも流れる。",
  chance: "練習用のパック音源を読み込めない場合。",
  songDrum: "ドラムの楽曲チャレンジと映像の試写。",
  songGuitar: "ギターの楽曲チャレンジと映像の試写。",
  songDuo: "合奏の楽曲チャレンジと映像の試写。",
  cz: "セッション系 CZ のパック音源を読み込めない場合。",
  rush: "通常 AT でパック音源を読み込めない場合。",
  bonus:
    "プロローグBONUS・各7BONUS・DUAL DRIVE／DUAL BONUSのパック音源を読み込めない場合。",
  legend:
    "選曲表に登録されている DUAL DRIVE の旧曲。現行の遊技では未使用（パック音源の読み込み失敗時も bonus にフォールバック）。",
  upper: "上位 AT のパック音源を読み込めない場合。",
  finale:
    "完走後の10Gボーナス「グランドフィナーレ」（屋上の花火）と映像の試写。",
};

export const partScenes: Record<Part, [title: string, scene: string]> = {
  rehearsal: ["ループ#160", "ドラム・ギターの練習。"],
  session: ["ループTAZ#04", "セッション・超セッションとセッション映像の試写。"],
  festival: ["ループ#158", "和楽器セッション。"],
  live: [
    "ループTAZ#1",
    "初回・前半 ST。効果音を切った状態での初回ST・アンコールST映像の試写にも使う。",
  ],
  park: ["ループ#164", "夜の公園。"],
  stChance: [
    "火花のユニゾン",
    "STの必殺ライブチャレンジ。失敗で停止し、復活技で再開。",
  ],
  encore: ["ループ#10", "アンコール ST。"],
};

export const bonusScenes: Record<BonusMusic, string> = {
  originalBonus:
    "赤7ダブル、DUAL BONUS の払い出し、ボーナス以外での3D演奏背景の試写。",
  prologueBonus:
    "プロローグBONUS。確定画面の次のレバーで流れ始める。そのBGMを使用中の3D演奏背景の試写にも使う。",
  singleBonus: "赤7シングルの払い出しと、そのBGMを使用中の3D演奏背景の試写。",
  blueBonus:
    "青7。SKY BONUS の枚数決定から払い出しまで続く。そのBGMを使用中の3D演奏背景の試写にも使う。",
  driveBonus:
    "DUAL DRIVE の上乗せ区間。そのBGMを使用中の3D演奏背景の試写にも使う。",
};

type CabinetCue =
  | Exclude<Cue, `overlay${string}`>
  | "overlayResultMediumA"
  | "overlayResultRainbowA"
  | "overlayResultRainbowB";
export const cueScenes: Record<CabinetCue, string> = {
  freeze: "レバーでリールロックが始まるとき。",
  reveal:
    "セッション突入・STのチャレンジ開始、赤7シングル・ダブルの逆回転開始。セッション映像の試写にも使う。",
  power: "楽屋に移るとき。",
  dialogue: "新しいセリフや映像の字幕が表示されたとき。",
  result:
    "ボーナス終了後のMAX BETで合計払い出し枚数を表示するとき。完走の獲得枚数表示にも使う。",
  session:
    "弱・強セッション目の入賞、練習への誘い、LIVE JUDGEとSKY BONUSの枚数決定中の各リール停止。",
  navLever:
    "押し順ベルのナビを表示するゲームのレバーオン（ボーナス・グランドフィナーレなど）。上乗せ区間の非表示ナビやレア小役のびっくりナビでは鳴らない。",
  rareNav: "レア小役のびっくりナビが液晶に出現したとき。",
  rapidStop: "STの初回必殺技と復活技の開始時。",
  bonusTitle: "STの必殺技の第3停止。",
  moveTitle:
    "STの必殺技名の出現時。4回、120ms間隔、90msからフェードし、最後の余韻を残す。",
  reelStop:
    "通常のリール停止。DUAL DRIVEの上乗せ中も各停止で鳴る。7揃いでは大当り音と重なる。",
  jackpot:
    "ボーナス確定の逆回転から確定画面まで。上位への突入・復帰告知や擬似導光板のプレビューにも使う。",
  stEntry:
    "各 ST の開始やボーナス後の復帰の初回レバー。ST 映像の試写にも使う。",
  giftMiss: "開封した宝箱がすべて空で、煙が出るとき。",
  failure: "楽曲チャレンジ・セッション・ST の物語の失敗画面が出るとき。",
  bell: "ベル（共通ベルを含む）が第3停止で入賞したとき。出題2を280ミリ秒間隔で3回重ねた素材。",
  melon: "スイカが第3停止で入賞したとき。",
  cherry: "通常チェリーが第3停止で入賞したとき。",
  skillUp: "練習で青のマスが新しく点灯したとき。",
  fullCombo: "練習で緑のマスが新しく点灯したとき。",
  excellent: "練習で赤のマスが新しく点灯したとき。",
  rise: "セッション突入・STのチャレンジ開始でセッション柄が揃うとき、STのV確定を知らせる停止、LIVE JUDGEの開始レバー。セッション映像の試写にも使う。",
  buildUp: "予備の上昇音。現行のゲーム内では使用場面なし。",
  normalCut:
    "STの必殺技の第1停止で通常カットが出たとき、練習継続のカットイン。楽屋移行と同じ素材。",
  hotCut:
    "STの必殺技の第1停止の赤カット、復活技の赤・虹カット、練習の赤カット、青7の合計枚数確定、DUAL DRIVEで100〜299枚の上乗せを示唆する第1停止の赤カット。",
  mechanism: "青7の逆回転が始まるとき。",
  jackpotHit: "7 が揃った瞬間。",
  driveBlackout: "DUAL DRIVE の確定画面が暗転する瞬間。",
  sirenHigh: "DUAL DRIVE のロゴ出現。",
  overlayResultMediumA:
    "STの復活技（アルティメットユニゾン以外）のレバーオン。",
  overlayResultRainbowA:
    "STのアルティメットユニゾンの復活レバー、DUAL DRIVEで300枚以上の上乗せを示唆する第1停止の虹カット。",
  overlayResultRainbowB:
    "DUAL DRIVEの最終停止後、MAX BETで合計枚数のリザルトを開いたとき。",
};
