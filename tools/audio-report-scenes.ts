import type { BonusMusic } from "../src/bonus-track.ts";
import type { Cue } from "../src/sample-bank.ts";
import type { Track } from "../src/tracks.ts";
import type { Part } from "../src/zone-score.ts";

// The choices of the two filters, in the order the report lists them.
export const kindList = [
  "操作・停止",
  "小役の入賞",
  "ナビ・セリフ",
  "予告・カットイン",
  "開始・場面転換",
  "成功・確定",
  "上乗せ・獲得",
  "花火",
  "失敗",
  "保管素材",
] as const;
export const placeList = [
  "共通",
  "通常・夜の公園",
  "特訓場（高確）",
  "練習",
  "楽曲チャレンジ",
  "セッション",
  "ST",
  "LIVE JUDGE・7揃い",
  "ボーナス",
  "SKY BONUS",
  "DUAL DRIVE・DUAL BONUS",
  "グランドフィナーレ",
  "使用なし",
] as const;
export type Kind = (typeof kindList)[number];
export type Place = (typeof placeList)[number];
export type Music = [places: Place[], scene: string];
// A sound heard in most of the game is "共通" instead of listing every place.
export type Use = [kinds: Kind[], places: Place[], scene: string];

export const trackScenes: Record<Track, Music> = {
  normal: [["通常・夜の公園"], "通常時の日常ステージ。"],
  training: [["特訓場（高確）"], "秘密の特訓場（高確）。"],
  songDrum: [["楽曲チャレンジ"], "ドラムの楽曲チャレンジと映像の試写。"],
  songGuitar: [["楽曲チャレンジ"], "ギターの楽曲チャレンジと映像の試写。"],
  songDuo: [["楽曲チャレンジ"], "合奏の楽曲チャレンジと映像の試写。"],
  finale: [
    ["グランドフィナーレ"],
    "完走後の10Gボーナス「グランドフィナーレ」（屋上の花火）と映像の試写。",
  ],
};

export const partScenes: Record<Part, [title: string, ...Music]> = {
  rehearsal: ["ループ#160", ["練習"], "ドラム・ギターの練習。"],
  session: [
    "ループTAZ#04",
    ["セッション"],
    "セッション・超セッションとセッション映像の試写。",
  ],
  festival: ["ループ#158", ["セッション"], "和楽器セッション。"],
  live: [
    "ループTAZ#1",
    ["ST"],
    "初回・前半 ST。効果音を切った状態でのライブ開幕映像の試写にも使う。",
  ],
  park: ["ループ#164", ["通常・夜の公園"], "夜の公園。"],
  stChance: [
    "火花のユニゾン",
    ["ST"],
    "STの必殺ライブチャレンジ。サビから16小節をループ。失敗で停止し、復活技で再開。",
  ],
  encore: ["ループ#10", ["ST"], "アンコール ST。"],
  starMine: [
    "STAR MINE",
    ["SKY BONUS"],
    "青7の SKY BONUS で枚数を決めている間。冒頭の4小節は最初の1回だけ流れる。",
  ],
};

export const bonusScenes: Record<BonusMusic, Music> = {
  originalBonus: [
    ["ボーナス", "DUAL DRIVE・DUAL BONUS"],
    "赤7ダブル、DUAL BONUS の払い出し、ボーナス以外での3D演奏背景の試写。",
  ],
  prologueBonus: [
    ["ボーナス"],
    "プロローグBONUS。確定画面の次のレバーで流れ始める。そのBGMを使用中の3D演奏背景の試写にも使う。",
  ],
  singleBonus: [
    ["ボーナス"],
    "赤7シングルの払い出しと、そのBGMを使用中の3D演奏背景の試写。",
  ],
  blueBonus: [
    ["ボーナス", "SKY BONUS"],
    "青7の払い出し。SKY BONUS で枚数が決まったあとに流れ始める。そのBGMを使用中の3D演奏背景の試写にも使う。",
  ],
  driveBonus: [
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVE の上乗せ区間。そのBGMを使用中の3D演奏背景の試写にも使う。",
  ],
};

type CabinetCue = Exclude<Cue, `overlay${string}`> | "overlayResultRainbowA";
export const cueScenes: Record<CabinetCue, Use> = {
  freeze: [
    ["予告・カットイン"],
    ["使用なし"],
    "予備のリールロック音。現行のゲーム内では使用場面なし。",
  ],
  reveal: [
    ["開始・場面転換", "成功・確定"],
    ["セッション", "ST", "LIVE JUDGE・7揃い"],
    "セッション突入・STのチャレンジ開始、赤7シングル・ダブルの逆回転開始。セッション映像の試写にも使う。",
  ],
  power: [
    ["開始・場面転換"],
    ["特訓場（高確）"],
    "秘密の特訓場に移るレバー。専用曲の直前の2拍。",
  ],
  dialogue: [
    ["ナビ・セリフ"],
    ["共通"],
    "新しいセリフや映像の字幕が表示されたとき。赤文字のセリフと練習への誘いでは鳴らない。",
  ],
  result: [
    ["上乗せ・獲得"],
    ["ボーナス", "グランドフィナーレ"],
    "ボーナス終了後のMAX BETで合計払い出し枚数を表示するとき。完走の獲得枚数表示にも使う。",
  ],
  session: [["小役の入賞"], ["共通"], "弱セッション目が入賞したとき。"],
  navLever: [
    ["ナビ・セリフ"],
    ["ボーナス", "DUAL DRIVE・DUAL BONUS", "グランドフィナーレ"],
    "押し順ベルのナビを表示するゲームのレバーオン（ボーナス・グランドフィナーレなど）。上乗せ区間の非表示ナビやレア小役のびっくりナビでは鳴らない。",
  ],
  rareNav: [
    ["ナビ・セリフ"],
    ["共通"],
    "レア小役のびっくりナビが液晶に出現したとき。",
  ],
  rapidStop: [["開始・場面転換"], ["ST"], "STの初回必殺技と復活技の開始時。"],
  bonusTitle: [
    ["操作・停止", "開始・場面転換"],
    ["ST", "SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STの必殺技の第3停止。STAR MINEとDUAL DRIVEが始まるレバー。",
  ],
  sessionRewind: [
    ["開始・場面転換"],
    ["セッション"],
    "通常・超・和楽器セッションで同じパートに再挑戦するレバー。",
  ],
  pageTurn: [
    ["開始・場面転換"],
    ["通常・夜の公園"],
    "日常ステージのページをめくる瞬間（DJのスクラッチ1）。",
  ],
  revivalTitle: [
    ["開始・場面転換"],
    ["ST"],
    "STの復活で「今のはノーカン！」を出すゲームのレバーオン（シーン切り替え1）。",
  ],
  episodeHit: [
    ["開始・場面転換"],
    ["ST", "DUAL DRIVE・DUAL BONUS"],
    "必殺ライブチャレンジの開始時、3段の文字が出るたびに1回。「DUAL DRIVE」の題字に黄金の雷が落ちる瞬間。",
  ],
  moveTitle: [
    ["予告・カットイン"],
    ["ST"],
    "STの必殺技名の出現時。4回、120ms間隔、90msからフェードし、最後の余韻を残す。",
  ],
  reelStop: [
    ["操作・停止"],
    ["共通"],
    "通常のリール停止。7揃いでは大当り音と重なる。",
  ],
  jackpot: [
    ["成功・確定"],
    ["セッション", "ST", "ボーナス"],
    "セッション成功やボーナス確定の逆回転から確定画面まで。上位への突入・復帰告知や擬似導光板のプレビューにも使う。",
  ],
  stEntry: [
    ["開始・場面転換"],
    ["ST"],
    "各 ST の開始やボーナス後の復帰の初回レバー。ST 映像の試写にも使う。",
  ],
  giftMiss: [
    ["失敗"],
    ["ボーナス"],
    "開封した宝箱がすべて空で、煙が出るとき。",
  ],
  failure: [
    ["失敗"],
    ["楽曲チャレンジ", "セッション", "ST"],
    "楽曲チャレンジ・セッション・ST の物語の失敗画面が出るとき。",
  ],
  bell: [
    ["小役の入賞"],
    ["共通"],
    "ベル（共通ベルを含む）が第3停止で入賞したとき。押し順ナビを表示しているゲームでは鳴らない。",
  ],
  melon: [["小役の入賞"], ["共通"], "スイカが第3停止で入賞したとき。"],
  cherry: [["小役の入賞"], ["共通"], "通常チェリーが第3停止で入賞したとき。"],
  skillUp: [
    ["予告・カットイン"],
    ["練習"],
    "練習で青のマスが新しく点灯したとき（3段階の1段目）。",
  ],
  fullCombo: [
    ["予告・カットイン"],
    ["練習"],
    "練習で緑のマスが新しく点灯したとき（3段階の2段目）。",
  ],
  rise: [
    ["開始・場面転換"],
    ["セッション", "ST"],
    "セッション突入・STのチャレンジ開始でセッション柄が揃うとき。セッション映像の試写にも使う。",
  ],
  buildUp: [
    ["予告・カットイン"],
    ["使用なし"],
    "予備の上昇音。現行のゲーム内では使用場面なし。",
  ],
  normalCut: [
    ["予告・カットイン"],
    ["ST"],
    "STの必殺技の第1停止で通常カットが出たとき。",
  ],
  hotCut: [["予告・カットイン"], ["ST"], "STの必殺技の第1停止の赤カット。"],
  mechanism: [
    ["成功・確定"],
    ["LIVE JUDGE・7揃い"],
    "青7の逆回転が始まるとき。",
  ],
  jackpotHit: [
    ["成功・確定", "上乗せ・獲得", "開始・場面転換"],
    ["ボーナス", "LIVE JUDGE・7揃い", "SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "7 が揃った瞬間。STAR MINEとDUAL DRIVEの復活。DUAL DRIVEの月への到着と、DUAL BONUSの300枚以上の上乗せ。上位ライブRUSHとDUAL DRIVEの確定画面の題字の2打、「DUAL DRIVE」の2語が激突する瞬間。",
  ],
  driveBlackout: [
    ["開始・場面転換", "成功・確定"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVE の確定画面が暗転する瞬間。",
  ],
  sirenHigh: [
    ["開始・場面転換", "成功・確定"],
    ["DUAL DRIVE・DUAL BONUS"],
    "暗転が明けて「DUAL DRIVE」の題字が始まる瞬間。",
  ],
  overlayResultRainbowA: [
    ["予告・カットイン", "上乗せ・獲得"],
    ["ST", "SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STの復活技の技名表示。STAR MINEで200枚の玉と250枚以上の締めの大玉が出たとき。DUAL DRIVEで月に着いた瞬間と、DUAL BONUSの300枚以上の上乗せ。",
  ],
  skyTomMid: [
    ["操作・停止", "開始・場面転換"],
    ["SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STAR MINEの玉を込めるゲームの各リール停止。DUAL DRIVEで月へ加速する拍と、DUAL BONUSで枚数が増えていく拍。",
  ],
  skyKick: [
    ["花火", "開始・場面転換"],
    ["SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STAR MINEの花火玉が筒に入った瞬間。DUAL DRIVEで月へ加速する拍。",
  ],
  skyCrash: [
    ["開始・場面転換", "上乗せ・獲得"],
    ["SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STAR MINEとDUAL DRIVEの開始と復活のレバー。DUAL DRIVEで月へ飛び出す瞬間と着いた瞬間、DUAL BONUSの100枚以上の数字が当たった瞬間。",
  ],
  skyClap: [
    ["上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL BONUSの100枚以上の上乗せの数字が当たった瞬間。",
  ],
  skyPower: [
    ["開始・場面転換"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEの開始と復活のレバー、月へ飛び出す瞬間と着いた瞬間。",
  ],
  skyRiser: [
    ["予告・カットイン"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEで月に着く直前と、DUAL BONUSの300枚以上の数字が決まる直前。",
  ],
  skyBoom: [
    ["上乗せ・獲得", "花火", "開始・場面転換"],
    ["SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STAR MINEの100枚以上の花火と締めの大玉が開いた瞬間。DUAL DRIVEで月へ飛び出す瞬間と着いた瞬間、DUAL BONUSの100枚以上の数字が当たった瞬間。「DUAL DRIVE」の題字が飛び去る瞬間。",
  ],
  skyBurst: [
    ["花火"],
    ["SKY BONUS"],
    "STAR MINEの100枚未満の花火が開いた瞬間。",
  ],
  skyWhistle: [["花火"], ["SKY BONUS"], "STAR MINEの花火が筒から上がるとき。"],
  skySoar: [
    ["花火", "開始・場面転換"],
    ["SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STAR MINEの締めの大玉が上がるとき。DUAL DRIVEで月へ飛び出す瞬間。",
  ],
  skyCrackle: [
    ["花火"],
    ["SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STAR MINEの100枚以上の花火と締めの大玉が開いたあとの火花。DUAL BONUSの300枚以上の数字が決まったあとの紙吹雪。",
  ],
  skyChime: [
    ["予告・カットイン", "花火", "上乗せ・獲得"],
    ["SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "STAR MINEの100枚未満の花火玉が筒に入った瞬間。DUAL DRIVEの第1・第2停止の上乗せ。DUAL BONUSの100枚以上の上乗せが払い出しの表示に届いたとき。",
  ],
  practiceRed: [
    ["予告・カットイン"],
    ["練習"],
    "練習で赤のマスが新しく点灯したとき（3段階の3段目）。",
  ],
  orderBell: [
    ["小役の入賞"],
    ["ボーナス", "DUAL DRIVE・DUAL BONUS", "グランドフィナーレ"],
    "押し順ナビを表示しているゲーム（ボーナス・グランドフィナーレなど）でベルが入賞したとき。",
  ],
  navMiss: [
    ["失敗"],
    ["ST", "ボーナス", "DUAL DRIVE・DUAL BONUS", "グランドフィナーレ"],
    "押し順ナビを表示したベルを、押し順ミスか目押しミスで取り損ねた第3停止。",
  ],
  strongSession: [
    ["小役の入賞"],
    ["共通"],
    "強セッション目が第3停止で入賞したとき。練習の赤マスが同時に点灯したゲームでは鳴らない。",
  ],
  middleCherry: [
    ["小役の入賞"],
    ["共通"],
    "中段チェリーが第3停止で入賞したとき。STでは必殺ゲージMAX、ボーナスではライブポイントMAXの音に替わる。",
  ],
  gaugeMax: [
    ["小役の入賞"],
    ["ST"],
    "STで中段チェリーを引き、第3停止で必殺ゲージがMAXになったとき。",
  ],
  invitation: [
    ["予告・カットイン"],
    ["通常・夜の公園", "特訓場（高確）"],
    "日常ステージ・夜の公園・特訓場の第3停止で練習に誘われたとき。ほかの入賞音がある場合は0.35秒あとに鳴る。",
  ],
  stampCard: [
    ["上乗せ・獲得"],
    ["通常・夜の公園"],
    "スタンプカードを獲得し、カードが画面に着地したとき。12個目のスタンプがたまった第3停止でも鳴る。",
  ],
  practiceRetry: [
    ["開始・場面転換"],
    ["練習"],
    "「もう一歩…」の失敗画面が「もう一回！」に変わってギター練習へ続くレバー。0.12秒あとに鳴る。",
  ],
  question: [
    ["予告・カットイン"],
    ["楽曲チャレンジ"],
    "楽曲チャレンジの第3停止で、結果を問いかける画面が出たとき。",
  ],
  nightPark: [["開始・場面転換"], ["通常・夜の公園"], "夜の公園に移る瞬間。"],
  hotDialogue: [
    ["ナビ・セリフ", "予告・カットイン"],
    ["共通"],
    "赤文字のセリフが表示されたとき。",
  ],
  czStop1: [
    ["操作・停止"],
    ["セッション"],
    "通常・超・和楽器セッションの第1停止。",
  ],
  czStop2: [
    ["操作・停止"],
    ["セッション"],
    "通常・超・和楽器セッションの第2停止。",
  ],
  czStop3: [
    ["操作・停止"],
    ["セッション"],
    "通常・超・和楽器セッションの第3停止。",
  ],
  partClear: [
    ["開始・場面転換", "成功・確定"],
    ["セッション"],
    "通常・超・和楽器セッションで次のパートへ進むレバー。",
  ],
  judgeStart: [
    ["開始・場面転換"],
    ["LIVE JUDGE・7揃い"],
    "LIVE JUDGEの開始レバー。",
  ],
  judgeStop1: [["操作・停止"], ["LIVE JUDGE・7揃い"], "LIVE JUDGEの第1停止。"],
  judgeStop2: [["操作・停止"], ["LIVE JUDGE・7揃い"], "LIVE JUDGEの第2停止。"],
  judgeStop3: [["操作・停止"], ["LIVE JUDGE・7揃い"], "LIVE JUDGEの第3停止。"],
  rainbowCut: [
    ["予告・カットイン"],
    ["ST"],
    "STの復活技の第1停止で虹カットが出たとき。",
  ],
  victory: [
    ["成功・確定"],
    ["ST", "通常・夜の公園"],
    "STのV確定を知らせる停止と、虹枠の3ゲーム目に二人が宣言する第3停止。",
  ],
  bonusStart: [
    ["開始・場面転換"],
    ["ボーナス"],
    "「BONUS START」の題字が出るレバー。0.39〜0.5秒あと、2語が激突する瞬間に鳴る。",
  ],
  drumEntry: [
    ["開始・場面転換"],
    ["楽曲チャレンジ"],
    "ドラムの楽曲チャレンジが始まるレバー。連打が終わる拍から課題曲が始まる。映像の試写にも使う。",
  ],
  guitarEntry: [
    ["開始・場面転換"],
    ["楽曲チャレンジ"],
    "ギターの楽曲チャレンジが始まるレバー。課題曲の前奏に重ねて鳴り、終わる拍でリードギターが入る。映像の試写にも使う。",
  ],
  duoEntry: [
    ["開始・場面転換"],
    ["楽曲チャレンジ"],
    "合奏の楽曲チャレンジが始まるレバー。フィルが終わる拍から課題曲が始まる。映像の試写にも使う。",
  ],
  chargeGreen: [
    ["予告・カットイン"],
    ["ST"],
    "STのチャージ2G目、枠が緑になるレバー。",
  ],
  chargeRed: [
    ["予告・カットイン"],
    ["ST"],
    "STのチャージ3G目、枠が赤になるレバー。",
  ],
  wagakkiTitle: [
    ["開始・場面転換"],
    ["セッション"],
    "「和楽器セッション」の題字に重なる和太鼓と三味線。",
  ],
  skyVolley: [
    ["花火", "操作・停止"],
    ["SKY BONUS"],
    "STAR MINEを打ち上げるゲームのレバー。",
  ],
  skyShot: [
    ["花火", "操作・停止"],
    ["SKY BONUS"],
    "STAR MINEを打ち上げるゲームのリール停止。その筒が100枚未満の玉だけのとき。",
  ],
  skyShotLarge: [
    ["花火", "操作・停止"],
    ["SKY BONUS"],
    "STAR MINEを打ち上げるゲームのリール停止。その筒に100枚以上の玉があるとき。",
  ],
  skyGreen: [
    ["予告・カットイン"],
    ["SKY BONUS"],
    "STAR MINEの緑の予告のレバー。",
  ],
  skyRed: [
    ["予告・カットイン"],
    ["SKY BONUS"],
    "STAR MINEの赤の予告のレバー。",
  ],
  skyRainbow: [
    ["予告・カットイン"],
    ["SKY BONUS"],
    "STAR MINEの虹の予告のレバー。",
  ],
  skySkip: [
    ["上乗せ・獲得", "操作・停止"],
    ["SKY BONUS"],
    "STAR MINEの打ち上げを飛ばして合計を出すレバー。",
  ],
  driveGreen: [
    ["予告・カットイン"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEの緑の予告のレバー。",
  ],
  driveRed: [
    ["予告・カットイン"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEの赤の予告のレバー。",
  ],
  driveRainbow: [
    ["予告・カットイン"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEの虹の予告のレバー。",
  ],
  driveGain: [
    ["上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEの第3停止で100枚未満を上乗せしたとき。",
  ],
  driveSlam: [
    ["上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEの第3停止で100〜299枚を上乗せしたとき。鳴り始めから0.31秒後の打点で数字が落ちる。",
  ],
  driveRise: [
    ["開始・場面転換"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEで大気圏より下の場面へ昇るとき。鳴り始めから0.66秒後の打点で次の場面に出る。",
  ],
  driveSpace: [
    ["開始・場面転換"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEで大気圏へ昇るとき。鳴り始めから0.88秒後の打点で次の場面に出る。",
  ],
  driveSkip: [
    ["上乗せ・獲得", "操作・停止"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEの途中の演出を飛ばして合計を出すレバー。",
  ],
  payChargeOne: [
    ["操作・停止", "上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL BONUSで枚数が増えるゲームの第1停止。",
  ],
  payChargeTwo: [
    ["操作・停止", "上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL BONUSで枚数が増えるゲームの第2停止。100枚以上増えるときは少し大きく鳴る。",
  ],
  payGain: [
    ["上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL BONUSの第3停止で50枚未満を上乗せしたとき。",
  ],
  payGainRich: [
    ["上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL BONUSの第3停止で50枚を上乗せしたとき。",
  ],
  beatLever: [
    ["予告・カットイン"],
    ["通常・夜の公園"],
    "直撃と天井の前兆「止まらないリズム」のレバー。",
  ],
  beatOne: [
    ["予告・カットイン"],
    ["通常・夜の公園"],
    "直撃と天井の前兆「止まらないリズム」の1ゲーム目の各停止。",
  ],
  beatTwo: [
    ["予告・カットイン"],
    ["通常・夜の公園"],
    "直撃と天井の前兆「止まらないリズム」の2ゲーム目の各停止。",
  ],
  beatThree: [
    ["予告・カットイン"],
    ["通常・夜の公園"],
    "直撃と天井の前兆「止まらないリズム」の3ゲーム目の第1・第2停止。",
  ],
  driveSlamTop: [
    ["上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEの第3停止で300枚以上を上乗せしたとき。鳴り始めから0.31秒後の打点で数字が落ちる。",
  ],
  driveIgnite: [
    ["開始・場面転換", "上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEで月へ昇るゲームの、飛び出す直前の点火。",
  ],
  driveDepart: [
    ["開始・場面転換"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL DRIVEが終わり、ギターが画面の外へ飛び去るとき。鳴り始めから0.2秒後に飛び出す。",
  ],
  payPress: [
    ["操作・停止", "上乗せ・獲得"],
    ["DUAL DRIVE・DUAL BONUS"],
    "DUAL BONUSで100枚以上増えるゲームの第3停止。",
  ],
  confirmation: [
    ["上乗せ・獲得"],
    ["SKY BONUS", "DUAL DRIVE・DUAL BONUS"],
    "SKY BONUSとDUAL DRIVEで、上乗せの合計が液晶の中央に決まった瞬間。",
  ],
  bet: [["操作・停止"], ["共通"], "MAX BET。リザルトを開くBETでは鳴らない。"],
  sessionTitle: [
    ["開始・場面転換"],
    ["セッション"],
    "「セッションチャレンジ」の題字が現れる瞬間。鳴り始めから0.33秒後の打点で題字が着地する。超セッションでは「超」が乱入する瞬間に消える。",
  ],
  superSessionTitle: [
    ["開始・場面転換"],
    ["セッション"],
    "セッションチャレンジの題字に「超」が乱入する瞬間。鳴り始めから0.12秒後の打点で「超」が着地する。",
  ],
  finaleAward: [
    ["上乗せ・獲得"],
    ["グランドフィナーレ"],
    "グランドフィナーレの映像の締めくくり。",
  ],
};
