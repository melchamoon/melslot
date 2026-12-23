import type { BonusMusic } from "../src/bonus-track.ts";
import type { Cue } from "../src/sample-bank.ts";
import type { Track } from "../src/tracks.ts";
import type { Part } from "../src/zone-score.ts";

export const trackScenes: Record<Track, string> = {
  normal: "通常時の日常ステージ。",
  training: "秘密の特訓場（高確）。",
  songDrum: "ドラムの楽曲チャレンジと映像の試写。",
  songGuitar: "ギターの楽曲チャレンジと映像の試写。",
  songDuo: "合奏の楽曲チャレンジと映像の試写。",
  finale:
    "完走後の10Gボーナス「グランドフィナーレ」（屋上の花火）と映像の試写。",
};

export const partScenes: Record<Part, [title: string, scene: string]> = {
  rehearsal: ["ループ#160", "ドラム・ギターの練習。"],
  session: ["ループTAZ#04", "セッション・超セッションとセッション映像の試写。"],
  festival: ["ループ#158", "和楽器セッション。"],
  live: [
    "ループTAZ#1",
    "初回・前半 ST。効果音を切った状態でのライブ開幕映像の試写にも使う。",
  ],
  park: ["ループ#164", "夜の公園。"],
  stChance: [
    "火花のユニゾン",
    "STの必殺ライブチャレンジ。サビから16小節をループ。失敗で停止し、復活技で再開。",
  ],
  encore: ["ループ#10", "アンコール ST。"],
  starMine: [
    "STAR MINE",
    "青7の SKY BONUS で枚数を決めている間。冒頭の4小節は最初の1回だけ流れる。",
  ],
};

export const bonusScenes: Record<BonusMusic, string> = {
  originalBonus:
    "赤7ダブル、DUAL BONUS の払い出し、ボーナス以外での3D演奏背景の試写。",
  prologueBonus:
    "プロローグBONUS。確定画面の次のレバーで流れ始める。そのBGMを使用中の3D演奏背景の試写にも使う。",
  singleBonus: "赤7シングルの払い出しと、そのBGMを使用中の3D演奏背景の試写。",
  blueBonus:
    "青7の払い出し。SKY BONUS で枚数が決まったあとに流れ始める。そのBGMを使用中の3D演奏背景の試写にも使う。",
  driveBonus:
    "DUAL DRIVE の上乗せ区間。そのBGMを使用中の3D演奏背景の試写にも使う。",
};

type CabinetCue =
  | Exclude<Cue, `overlay${string}`>
  | "overlayResultRainbowA"
  | "overlayResultRainbowB";
export const cueScenes: Record<CabinetCue, string> = {
  freeze: "予備のリールロック音。現行のゲーム内では使用場面なし。",
  reveal:
    "セッション突入・STのチャレンジ開始、赤7シングル・ダブルの逆回転開始。セッション映像の試写にも使う。",
  power: "秘密の特訓場に移るレバー。専用曲の直前の2拍。",
  dialogue:
    "新しいセリフや映像の字幕が表示されたとき。赤文字のセリフと練習への誘いでは鳴らない。",
  result:
    "ボーナス終了後のMAX BETで合計払い出し枚数を表示するとき。完走の獲得枚数表示にも使う。",
  session: "弱セッション目が入賞したとき。",
  navLever:
    "押し順ベルのナビを表示するゲームのレバーオン（ボーナス・グランドフィナーレなど）。上乗せ区間の非表示ナビやレア小役のびっくりナビでは鳴らない。",
  rareNav: "レア小役のびっくりナビが液晶に出現したとき。",
  rapidStop: "STの初回必殺技と復活技の開始時。",
  bonusTitle: "STの必殺技の第3停止。STAR MINEが始まるレバー。",
  sessionRewind: "通常・超・和楽器セッションで同じパートに再挑戦するレバー。",
  pageTurn: "日常ステージのページをめくる瞬間（DJのスクラッチ1）。",
  revivalTitle:
    "STの復活で「今のはノーカン！」を出すゲームのレバーオン（シーン切り替え1）。",
  episodeHit: "必殺ライブチャレンジの開始時、3段の文字が出るたびに1回。",
  moveTitle:
    "STの必殺技名の出現時。4回、120ms間隔、90msからフェードし、最後の余韻を残す。",
  reelStop:
    "通常のリール停止。DUAL DRIVEの上乗せ中も各停止で鳴る。7揃いでは大当り音と重なる。",
  jackpot:
    "セッション成功やボーナス確定の逆回転から確定画面まで。上位への突入・復帰告知や擬似導光板のプレビューにも使う。",
  stEntry:
    "各 ST の開始やボーナス後の復帰の初回レバー。ST 映像の試写にも使う。",
  giftMiss: "開封した宝箱がすべて空で、煙が出るとき。",
  failure: "楽曲チャレンジ・セッション・ST の物語の失敗画面が出るとき。",
  bell: "ベル（共通ベルを含む）が第3停止で入賞したとき。押し順ナビを表示しているゲームでは鳴らない。",
  melon: "スイカが第3停止で入賞したとき。",
  cherry: "通常チェリーが第3停止で入賞したとき。",
  skillUp: "練習で青のマスが新しく点灯したとき（3段階の1段目）。",
  fullCombo: "練習で緑のマスが新しく点灯したとき（3段階の2段目）。",
  excellent: "STAR MINEを打ち上げるゲームのレバーと、赤・虹の予告のレバー。",
  rise: "セッション突入・STのチャレンジ開始でセッション柄が揃うとき。セッション映像の試写にも使う。",
  buildUp: "予備の上昇音。現行のゲーム内では使用場面なし。",
  normalCut: "STの必殺技の第1停止で通常カットが出たとき。",
  hotCut:
    "STの必殺技の第1停止の赤カット、DUAL DRIVEで100〜299枚の上乗せを示唆する第1停止の赤カット。",
  mechanism: "青7の逆回転が始まるとき。",
  jackpotHit:
    "7 が揃った瞬間。STAR MINEの復活と、500枚以上の合計が決まったあとの紙吹雪。",
  driveBlackout: "DUAL DRIVE の確定画面が暗転する瞬間。",
  sirenHigh: "DUAL DRIVE のロゴ出現。",
  overlayResultRainbowA:
    "STの復活技の技名表示、DUAL DRIVEで300枚以上の上乗せを示唆する第1停止の虹カット。STAR MINEで200枚の玉、250枚以上の締めの大玉、450枚以上の合計が出たとき。",
  overlayResultRainbowB:
    "DUAL DRIVEの最終停止後、MAX BETで合計枚数のリザルトを開いたとき。",
  skyTomLow: "STAR MINEを打ち上げるゲームの各リール停止。",
  skyTomMid: "STAR MINEの玉を込めるゲームの各リール停止。",
  skyKick: "STAR MINEの花火玉が筒に入った瞬間。",
  skyCrash:
    "STAR MINEの開始と復活のレバー、合計が中央に決まった瞬間、打ち上げを飛ばして合計を出すレバー。",
  skyClap: "STAR MINEの合計が中央に決まった瞬間。",
  skyPower: "STAR MINEを打ち上げるゲームのレバー。",
  skyRiser: "STAR MINEで450枚以上の合計が決まる直前。",
  skyBoom:
    "STAR MINEの100枚以上の花火と締めの大玉が開いた瞬間、合計が中央に決まった瞬間。",
  skyBurst: "STAR MINEの100枚未満の花火が開いた瞬間。",
  skyWhistle: "STAR MINEの花火が筒から上がるとき。",
  skySoar: "STAR MINEの締めの大玉が上がるとき。",
  skyCrackle:
    "STAR MINEの100枚以上の花火と締めの大玉が開いたあとの火花、500枚以上の合計が決まったあとの紙吹雪。",
  skyChime:
    "STAR MINEの100枚未満の花火玉が筒に入った瞬間と、緑の予告のレバー。",
  practiceRed: "練習で赤のマスが新しく点灯したとき（3段階の3段目）。",
  replay:
    "リプレイが第3停止で入賞したとき。上乗せがあるゲームとスタンプカードが満了したゲームでは鳴らない。",
  orderBell:
    "押し順ナビを表示しているゲーム（ボーナス・グランドフィナーレなど）でベルが入賞したとき。",
  strongSession:
    "強セッション目が第3停止で入賞したとき。練習の赤マスが同時に点灯したゲームでは鳴らない。",
  middleCherry:
    "中段チェリーが第3停止で入賞したとき。STでは必殺ゲージMAX、ボーナスではライブポイントMAXの音に替わる。",
  gaugeMax: "STで中段チェリーを引き、第3停止で必殺ゲージがMAXになったとき。",
  invitation:
    "日常ステージの第3停止で練習に誘われたとき。ほかの入賞音がある場合は0.35秒あとに鳴る。",
  stampCard:
    "スタンプカードを獲得し、カードが画面に着地したとき。12個目のスタンプがたまった第3停止でも鳴る。",
  practiceStart: "「練習開始！」の題字が出るレバー。",
  practiceRetry:
    "ギター練習で「もう一回！」の題字が出るレバー。0.55秒あとに鳴る。",
  question: "楽曲チャレンジの第3停止で、結果を問いかける画面が出たとき。",
  nightPark: "夜の公園に移る瞬間。",
  hotDialogue: "赤文字のセリフが表示されたとき。",
  czStop1: "通常・超・和楽器セッションの第1停止。",
  czStop2: "通常・超・和楽器セッションの第2停止。",
  czStop3: "通常・超・和楽器セッションの第3停止。",
  partClear: "通常・超・和楽器セッションで次のパートへ進むレバー。",
  judgeStart: "LIVE JUDGEの開始レバー。",
  judgeStop1: "LIVE JUDGEの第1停止。",
  judgeStop2: "LIVE JUDGEの第2停止と、STのチャージ中の第3停止。",
  judgeStop3: "LIVE JUDGEの第3停止。",
  rainbowCut: "STの復活技の第1停止で虹カットが出たとき。",
  victory: "STのV確定を知らせる停止。",
  bonusStart: "「BONUS START」の看板が出るレバー。0.25秒あとに鳴る。",
  drumEntry:
    "ドラムの楽曲チャレンジが始まるレバー。決めの一打に課題曲の1拍目が重なる。映像の試写にも使う。",
  guitarEntry:
    "ギターの楽曲チャレンジが始まるレバー。5音目に課題曲の1拍目が重なる。映像の試写にも使う。",
  duoEntry:
    "合奏の楽曲チャレンジが始まるレバー。決めの一打に課題曲の1拍目が重なる。映像の試写にも使う。",
  chargeGreen: "STのチャージ2G目、枠が緑になるレバー。",
  chargeRed: "STのチャージ3G目、枠が赤になるレバー。",
  bet: "MAX BET。リザルトを開くBETでは鳴らない。",
  finaleAward: "グランドフィナーレの映像の締めくくり。",
};
