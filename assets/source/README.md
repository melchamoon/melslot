# ゲーム用音源の原本

ここは音源の差し替え・再パックに使うローカルの保管場所です。
Git ではこの一覧だけを管理します。音声ファイルは公開せず、必要な場合だけ正規の原本を用意してください。
通常の開発・ビルド・オフライン版の作成では、[非公開リポジトリから復元したパック](/docs/testing.md#非公開音源の準備)を使います。

原本は下の「現在のファイル名」にそろえ、旧名のコピーは残しません。
[パックの入力名](/tools/sound-inputs.ts)はゲーム内の曲名・クレジットと独立しています。
再パックの方法と各音の使用条件は[音源の更新手順](/docs/balance.md)を参照してください。

## BGM 13 点

`assets/source/bgm/` の WAV 7 点と FLAC 1 点を `assets/stage.score` にまとめます。
ボーナス用の MP3 は 5 曲とも、再エンコードせず 1 曲ずつ別のパックに収めます。
出力ファイル名と[再パックの手順](/docs/balance.md#ボーナス曲を更新するとき)を確認してください。

| 現在のファイル名      | 元のファイル名                 | 用途                                   |
| --------------------- | ------------------------------ | -------------------------------------- |
| `night-park.wav`      | `loop164.wav`                  | 夜の公園                               |
| `practice.wav`        | `loop_160.wav`                 | 練習                                   |
| `session.wav`         | `Loop_TAZ_04.wav`              | セッション・超                         |
| `wagakki-session.wav` | `loop_158_loop.wav`            | 和楽器セッション                       |
| `live-rush.wav`       | `Loop_TAZ_01.wav`              | 初回・前半ST                           |
| `encore-rush.wav`     | `loop_10.wav`                  | アンコールST                           |
| `st-chance.wav`       | `melslot-st-chance.wav`        | 必殺ライブチャレンジ（火花のユニゾン） |
| `star-mine.flac`      | `bgm-mine.mp3`                 | STAR MINE（青7の枚数決定）             |
| `bonus-single.mp3`    | `明日を照らそう.mp3`           | 赤7シングル                            |
| `bonus-blue.mp3`      | `空へ解き放て.mp3`             | 青7                                    |
| `bonus-theme.mp3`     | `最高のスリルを抱きしめて.mp3` | 赤7ダブルほか                          |
| `dual-drive.mp3`      | `bigfour.mp3`                  | DUAL DRIVE                             |
| `bonus-prologue.mp3`  | `終焉の薔薇.mp3`               | プロローグBONUS                        |

必殺ライブチャレンジ用の `st-chance.wav` は、原曲の第9小節から16小節を切り出してループの継ぎ目を調整した64拍の編集版です。

`star-mine.flac` は、Gemini で生成したインスト曲から150BPM・48拍を切り出した編集版です。
冒頭の16拍は最初の1回だけ流し、17拍目から後ろを繰り返します。

次の4曲は、元のファイルの前後にある無音を切り取った編集版です。元のファイルをそのまま使うと、ボーナス開始から曲が聞こえるまでに間が空きます。
編集版は、`assets/` にある各曲の `.encore` を展開しても取り出せます。

| 現在のファイル名     | 元の長さ | 切り取った先頭 | 切り取った末尾 | 編集版の長さ |
| -------------------- | -------- | -------------- | -------------- | ------------ |
| `bonus-single.mp3`   | 181.55秒 | 1.25秒         | 1.72秒         | 178.57秒     |
| `bonus-blue.mp3`     | 182.05秒 | 0.44秒         | 2.40秒         | 179.20秒     |
| `bonus-theme.mp3`    | 180.82秒 | 0.99秒         | 2.22秒         | 177.61秒     |
| `bonus-prologue.mp3` | 170.19秒 | 0.86秒         | 2.01秒         | 167.31秒     |

`bonus-single.mp3` は、最初の打音の前で小さく膨らむ音も切り取り、打音の直前から始めます。

DUAL DRIVE の上乗せ中は、hitoshi by Senses Circuit の「The BigFour」を使います。
払い出しの DUAL BONUS は、赤7ダブルと同じ `bonus-theme.mp3` です。

## 日常ステージ・特訓場・課題曲とボーナス確定画面の BGM 6 点

Gemini で生成したインスト曲のメイン部分を16小節（64拍）に編集し、44.1kHzのステレオMP3として `public/audio/` に配置します。ゲーム内の曲名とテンポは引き継ぎます。
「開演前のロック」は、ボーナス確定の画面が開いてから次のレバーまで流す曲です。8小節を2回繰り返して16小節にしています。
「三日月の帰り道」は旧題「三日月アーケード」から曲名だけを改めたもので、音源とテンポは変えていません。
生成時の原本は `assets/source/bgm/` に保管し、編集済みのループだけを非公開リポジトリで管理します。

| 曲名                 | 原本                    | 配布用ファイル   | BPM    | ループ時間 |
| -------------------- | ----------------------- | ---------------- | ------ | ---------- |
| 三日月の帰り道       | `normal-gemini.mp3`     | `normal.mp3`     | 120    | 32.00秒    |
| 星屑スネア           | `songDrum-gemini.mp3`   | `songDrum.mp3`   | 156    | 24.62秒    |
| 群青リフレイン       | `songGuitar-gemini.mp3` | `songGuitar.mp3` | 174    | 22.07秒    |
| 彗星ユニゾン         | `songDuo-gemini.mp3`    | `songDuo.mp3`    | 186    | 20.65秒    |
| ないしょのリハーサル | `training-gemini.mp3`   | `training.mp3`   | 144    | 26.67秒    |
| 開演前のロック       | `judgeIntro-gemini.mp3` | `judgeIntro.mp3` | 144.98 | 26.49秒    |

長いイントロや終止の余韻を除き、拍を合わせて切り出します。ループの継ぎ目は短いクロスフェードで調整し、編集中の原本と中間ファイルは配布しません。

課題曲は、1周目だけ始め方が違います。位置は[曲の一覧](/src/tracks.ts)に書きます。

- 「群青リフレイン」のファイルには、64拍のループの前に、原本に残っていたドラムの前奏が0.52秒付いています。前奏は1周目だけ流し、2周目からは0.52秒の位置に戻ります。
- 「星屑スネア」のファイルは小節の4拍目から始まります。1周目は4拍目を飛ばし、小節の頭の15ミリ秒手前（0.4026秒）から流します。

## 効果音 138 点

`assets/source/se/` のうち 118 点を、`assets/basic.sfx` の 6 音と `assets/cabinet.sfx` の 112 音に分けて収めます。
PSV01・PSV08・PSV09・HSS02・freeze01・sakibare の 30 点と `move-title.mp3` は、WAV を [MP3 に圧縮](/docs/balance.md#遊技中の効果音)したものです。
WAV のまま収めるのは、押した瞬間に鳴らす `reel-stop.wav` だけです。
旧確定音と未採用の 20 点はパックへ収録せず、そのまま保管します。
演出音の音量調整には原本を加工せず、[入力表](/tools/sound-inputs.ts)の各ファイル名の次の数値を使います。
この値を 100 で割った値が再生ゲインです。

### PSV01

| 現在のファイル名   | 元のファイル名                    | 用途                                               |
| ------------------ | --------------------------------- | -------------------------------------------------- |
| `spin-start.wav`   | `PSV01_001_始動音.wav`            | 未採用（保管）                                     |
| `blackout.wav`     | `PSV01_002_ブラックアウト.wav`    | 未採用（保管）                                     |
| `rise-effect.wav`  | `PSV01_003_上昇音.wav`            | 未採用（保管）                                     |
| `chance-stop.wav`  | `PSV01_004_停止音_チャンス系.wav` | 未採用（保管）                                     |
| `rapid-stop.mp3`   | `PSV01_005_停止音_連打系.wav`     | ST の初回必殺技と復活技の開始                      |
| `confirmation.mp3` | `PSV01_006_確定音.wav`            | SKY BONUS と DUAL DRIVE の上乗せの合計枚数         |
| `bonus-title.mp3`  | `PSV01_007_ボーナスタイトル.wav`  | ST 必殺技の第3停止、STAR MINE と DUAL DRIVE の開始 |
| `cut-in.wav`       | `PSV01_008_カットイン.wav`        | 未採用（保管）                                     |

### PSV08

| 現在のファイル名  | 元のファイル名                    | 用途                         |
| ----------------- | --------------------------------- | ---------------------------- |
| `build-up.mp3`    | `PSV08_001_上昇音.wav`            | 使用場面なし（パックに収録） |
| `suspense.wav`    | `PSV08_002_煽り音.wav`            | 未採用（保管）               |
| `hot-impact.wav`  | `PSV08_003_激熱インパクト.wav`    | 未採用（保管）               |
| `hot-cut.mp3`     | `PSV08_004_激熱カットイン.wav`    | ST の赤カット                |
| `siren-low.wav`   | `PSV08_005_激熱サイレン_低音.wav` | 未採用（保管）               |
| `siren-high.mp3`  | `PSV08_006_激熱サイレン_高音.wav` | DUAL DRIVE 開始              |
| `tremor.wav`      | `PSV08_007_振動音.wav`            | 未採用（保管）               |
| `mechanism.mp3`   | `PSV08_008_大当り役物音.wav`      | 青7 逆回転                   |
| `jackpot-hit.mp3` | `PSV08_009_大当り音.wav`          | 7 揃い、当選の見出し         |

### 従来の効果音

| 現在のファイル名          | 元のファイル名               | 用途                 |
| ------------------------- | ---------------------------- | -------------------- |
| `bet-press.wav`           | `PSV09_001_BET音.wav`        | 未採用（保管）       |
| `reel-start.wav`          | `PSV09_002_リール始動音.wav` | 未採用（保管）       |
| `reel-stop.wav`           | `PSV09_003_停止音.wav`       | リール停止           |
| `replay-chime.wav`        | `PSV09_004_リプレイ.wav`     | 未採用（保管）       |
| `bell-chime.wav`          | `PSV09_005_ベル.wav`         | 未採用（保管）       |
| `jackpot.mp3`             | `PSV09_006_大当り.wav`       | ボーナス確定         |
| `chance-notice.wav`       | `PSV09_007_チャンス.wav`     | 未採用（保管）       |
| `symbol-upgrade.mp3`      | `PSV09_008_図柄昇格.wav`     | セッション柄揃い     |
| `st-entry.mp3`            | `PSV09_009_ST.wav`           | 各 ST の開始         |
| `drive-blackout.mp3`      | `freeze01_2.wav`             | DUAL DRIVE 暗転      |
| `reel-lock.mp3`           | `freeze01_1.wav`             | リールロック         |
| `reel-reverse.mp3`        | `sakibare_01.wav`            | 逆回転の開始         |
| `dialogue.mp3`            | `get.mp3`                    | セリフの表示         |
| `bonus-result.mp3`        | `j_22.mp3`                   | ボーナス終了         |
| `session-accent.mp3`      | `power_up2.mp3`              | 弱セッション目の入賞 |
| `failure.mp3`             | `しょげる.mp3`               | 失敗画面             |
| `practice-red.mp3`        | `hanatsu (1).mp3`            | 未採用（保管）       |
| `bonus-notice-unused.mp3` | `j_24.mp3`                   | 旧確定音（保管）     |

`symbol-upgrade.mp3` は、セッション突入と ST の物語の開始時にセッション柄が揃う音です。
LIVE JUDGE の逆回転は、赤7シングルと赤7ダブルでは `reel-reverse.mp3`、青7では `mechanism.mp3` を使います。
どの 7 も揃った瞬間に逆回転音を消し、停止音と `jackpot-hit.mp3` を一度だけ鳴らします。
ボーナス確定のセッション柄揃いには `jackpot.mp3` の高音を合わせるので、図柄昇格音を重ねません。
`session-accent.mp3` は弱セッション目の入賞に使います。
第1停止でカットインが出たときは、通常は `cut-in-normal.mp3`、赤は `hot-cut.mp3`、復活技の虹は `rainbow-cut.mp3` を鳴らします。
これらの音は次の演出や次ゲームの開始に合わせて 25 ms で消します。

DUAL DRIVE の暗転開始時に `drive-blackout.mp3`、見出しが始まるときに `siren-high.mp3` を一度ずつ鳴らします。
サイレンは停止音や上乗せ音と重ねて再生します。

DUAL DRIVE と DUAL BONUS の上乗せでは、[上乗せの演出](/docs/dual-drive.md#音と数字をそろえる仕組み)がこのパックの打音と結果音を組み合わせて鳴らします。

### 効果音ラボ

| 現在のファイル名     | 元のファイル名          | 用途                                                             |
| -------------------- | ----------------------- | ---------------------------------------------------------------- |
| `session-rewind.mp3` | `162493_1739698-lq.mp3` | 通常・超・和楽器セッションの巻き戻し（Vinyl rewind）             |
| `stage-scratch.mp3`  | `dj-scratch1.mp3`       | 日常ステージのページめくり（効果音ラボ「DJのスクラッチ1」）      |
| `revival-title.mp3`  | `sceneswitch1.mp3`      | ST の復活の「今のはノーカン！」（効果音ラボ「シーン切り替え1」） |
| `episode-hit.mp3`    | `don-1.mp3`             | ST 必殺ライブチャレンジの3段表示（Killy／効果音ラボ、試聴版）    |
| `move-title.mp3`     | `metal-title-one.mp3`   | ST 必殺技タイトル                                                |

[演出・アニメ](https://soundeffect-lab.info/sound/anime/)の「金属タイトル表示1」を、冒頭25msの無音の後に120ms間隔で4回配置したステレオ44.1kHzの WAV を、MP3 に圧縮したものです。最初の3音は90msから30msかけて音量を0にし、最後は原音の余韻を残します。再生ゲインは入力表で2.0に設定します。原本MP3はローカルに保存します。

### Freesound

| 現在のファイル名 | 元のファイル名     | 用途             |
| ---------------- | ------------------ | ---------------- |
| `rare-nav.mp3`   | `New Skill 02.wav` | びっくりナビ出現 |

[LilMati の New Skill 02.wav](https://freesound.org/people/LilMati/sounds/523754/)（CC0）の高音質試聴版 MP3 を使用します。

### HSS02 上乗せ効果音

導入 8 音と結果 8 音を収録します。`half` と `one` は元の素材名にある導入の区分です。ファイル全体の長さは導入が 2 秒、結果が 5 秒です。
ゲームからの再生には [効果音のキー](/tools/sound-inputs.ts) を使います。
導入音と結果音の組み合わせは[上乗せ効果音の共通ルール](/docs/balance.md#上乗せ効果音の共通ルール)を参照してください。

| 現在のファイル名               | 元のファイル名                    | 区分               |
| ------------------------------ | --------------------------------- | ------------------ |
| `overlay-intro-a-half.mp3`     | `HSS02_001_上乗せ_導入A_0.5s.wav` | 導入 A（0.5 秒版） |
| `overlay-intro-a-one.mp3`      | `HSS02_002_上乗せ_導入A_1.0s.wav` | 導入 A（1.0 秒版） |
| `overlay-intro-b-half.mp3`     | `HSS02_003_上乗せ_導入B_0.5s.wav` | 導入 B（0.5 秒版） |
| `overlay-intro-b-one.mp3`      | `HSS02_004_上乗せ_導入B_1.0s.wav` | 導入 B（1.0 秒版） |
| `overlay-intro-c-half.mp3`     | `HSS02_005_上乗せ_導入C_0.5s.wav` | 導入 C（0.5 秒版） |
| `overlay-intro-c-one.mp3`      | `HSS02_006_上乗せ_導入C_1.0s.wav` | 導入 C（1.0 秒版） |
| `overlay-intro-d-half.mp3`     | `HSS02_007_上乗せ_導入D_0.5s.wav` | 導入 D（0.5 秒版） |
| `overlay-intro-d-one.mp3`      | `HSS02_008_上乗せ_導入D_1.0s.wav` | 導入 D（1.0 秒版） |
| `overlay-result-small-a.mp3`   | `HSS02_011_上乗せ_結果_小_A.wav`  | 結果 小 A          |
| `overlay-result-small-b.mp3`   | `HSS02_012_上乗せ_結果_小_B.wav`  | 結果 小 B          |
| `overlay-result-medium-a.mp3`  | `HSS02_013_上乗せ_結果_中_A.wav`  | 結果 中 A          |
| `overlay-result-medium-b.mp3`  | `HSS02_014_上乗せ_結果_中_B.wav`  | 結果 中 B          |
| `overlay-result-large-a.mp3`   | `HSS02_015_上乗せ_結果_大_A.wav`  | 結果 大 A          |
| `overlay-result-large-b.mp3`   | `HSS02_016_上乗せ_結果_大_B.wav`  | 結果 大 B          |
| `overlay-result-rainbow-a.mp3` | `HSS02_017_上乗せ_結果_虹_A.wav`  | 結果 虹 A          |
| `overlay-result-rainbow-b.mp3` | `HSS02_018_上乗せ_結果_虹_B.wav`  | 結果 虹 B          |

### STAR MINE の打音

| 現在のファイル名    | 元のファイル名       | 用途                                                                      |
| ------------------- | -------------------- | ------------------------------------------------------------------------- |
| `sky-tom-low.flac`  | `sky-tom-low.flac`   | 未採用（保管）                                                            |
| `sky-tom-mid.flac`  | `sky-tom-mid.flac`   | 玉を込めるゲームのリール停止、DUAL DRIVE で月へ加速する拍                 |
| `sky-kick.flac`     | `sky-kick.flac`      | 玉が筒に入る音、DUAL DRIVE で月へ加速する拍                               |
| `sky-crash.flac`    | `sky-crash.flac`     | 開始・復活のレバー、DUAL DRIVE の月への移動                               |
| `sky-clap.flac`     | `sky-clap.flac`      | DUAL BONUS の100枚以上の上乗せ                                            |
| `sky-power.flac`    | `sky-power.flac`     | DUAL DRIVE の開始・復活のレバー、月への移動、退場（ギター）               |
| `sky-riser.flac`    | `sky-riser.flac`     | DUAL DRIVE で月に着く前と、DUAL BONUS の300枚以上の数字が決まる前の上昇音 |
| `sky-boom.flac`     | `sky-boom.flac`      | 大きな花火の爆発、DUAL DRIVE の月への移動と見出し                         |
| `sky-burst.flac`    | `sky-burst.flac`     | 100枚未満の花火の爆発                                                     |
| `sky-whistle.flac`  | `sky-whistle.flac`   | 花火が上がる笛                                                            |
| `sky-soar.flac`     | `sky-soar.flac`      | 締めの大玉が上がる笛、DUAL DRIVE の月への移動と退場                       |
| `sky-crackle.flac`  | `sky-crackle.flac`   | 大きな花火のあとに散る火花                                                |
| `session-chime.mp3` | `free_sound1063.mp3` | 100枚未満の玉が筒に入る音、DUAL BONUS の上乗せが払い出しの表示に届く音    |

FLAC の12点は、Gemini で生成した太鼓・シンバル・花火・ギターの録音から1打ずつ切り出しました。
太鼓・爆発の音は、2つの録音を重ねて作りました。
`session-chime.mp3` はキラキラ効果音工房の「キュイン4」です。
DUAL DRIVE と DUAL BONUS の上乗せでも、一部の場面でこの表の打音を使います。

### 通常・超・和楽器セッションの巻き戻し

`session-rewind.mp3` は [Vinyl rewind](https://freesound.org/people/TasmanianPower/sounds/162493/)（TasmanianPower、CC0 1.0）の試聴用音源を加工したものです。音色は変えずに約4.5dB上げ、ほぼモノラルだった250Hzより上の音を左右に広げました。冒頭1.07秒を再生し、最後の120msでフェードアウトします。

### 自作の効果音 68 点

シンセサイザー・打楽器・ギターの音をプログラムで合成し、ステレオ44.1kHzのWAVに書き出したものです。
楽曲チャレンジの開始音 `song-entry-drum.mp3`、`song-entry-guitar.mp3`、`song-entry-duo.mp3` だけは、Gemini で生成した演奏から切り出しました。
ドラムは8連打（0.513秒）、ギターと二人はスネアからタムへ下りる2拍（0.699秒と0.645秒）のフィルです。フィルが終わる拍は、効果音では打たずに課題曲に任せます。
ギターのフィルは、課題曲の前奏に重ねて鳴らします。
`wagakki-title.mp3` の和太鼓は、`sky-tom-low.flac` と `sky-tom-mid.flac` の録音の音程を下げ、合成した胴鳴りと三味線に重ねたものです。
`hot-dialogue.mp3` と `practice-invite.mp3` は、通常のセリフの音（`dialogue.mp3`）と間隔や高さを似せた3音を一から合成したものです。`dialogue.mp3` は配布元の[利用規約](https://senses-circuit.com/terms/non-commercial-terms-and-conditions-of-use)が原形を損なう改変を禁じているので、録音は加工しません。
`training-fill.mp3` は2拍（約0.83秒）のタムのフィルです。特訓場の専用曲は、この2拍が終わる拍から始まります。
ゲーム内の音量は書き出し時に合わせてあるので、入力表の数値は50にします。書き出すと音割れする `super-session-title.mp3` は62、`drive-space.mp3` は60、`drive-bolt.mp3` は83です。パックにはVBR（V0）のMP3を収めます。
`question.mp3` と `cross-wind.mp3` は[すれ違って遠ざかる音](/docs/sound-design.md#すれ違って遠ざかる音)で、`cross-wind.mp3` はチャンス演出や画面の切り替わりに使う候補です。
作り方と音量の決め方は[効果音制作](/docs/sound-design.md)を参照してください。

| 現在のファイル名          | 元のファイル名     | 用途                                           |
| ------------------------- | ------------------ | ---------------------------------------------- |
| `bell-pay.mp3`            | `bell_a.wav`       | ベル入賞                                       |
| `melon-pay.mp3`           | `suika_a.wav`      | スイカ入賞                                     |
| `cherry-pay.mp3`          | `cherry_a.wav`     | 通常チェリー入賞                               |
| `practice-step-blue.mp3`  | `prac_blue.wav`    | 練習の青                                       |
| `practice-step-green.mp3` | `prac_green.wav`   | 練習の緑                                       |
| `cut-in-normal.mp3`       | `cut_a.wav`        | ST の通常カット                                |
| `chest-empty.mp3`         | `miss_a.wav`       | 宝箱が空のとき                                 |
| `order-nav.mp3`           | `navi_a.wav`       | 押し順ナビ出現時のレバーオン                   |
| `practice-step-red.mp3`   | `prac_red.wav`     | 練習の赤                                       |
| `bet.mp3`                 | `bet_a.wav`        | MAX BET                                        |
| `wait-tone.mp3`           | `wait_c.wav`       | ウェイトでリールを待っている間                 |
| `replay-win.mp3`          | `replay_a.wav`     | 未採用（保管）                                 |
| `order-bell.mp3`          | `bellnavi_a.wav`   | 押し順ナビに従ったベル入賞                     |
| `nav-miss.mp3`            | `miss_f.wav`       | 押し順ナビのベルを取り損ねた第3停止            |
| `strong-session.mp3`      | `sesstrong_a.wav`  | 強セッション目の入賞                           |
| `middle-cherry.mp3`       | `chudan_a.wav`     | 中段チェリーの入賞                             |
| `gauge-max.mp3`           | `gaugemax_a.wav`   | ST の中段チェリーで必殺ゲージMAX               |
| `practice-invite.mp3`     | `invite_f.wav`     | 練習への誘い                                   |
| `stamp-card.mp3`          | `stamp_a.wav`      | スタンプカードの獲得と満了                     |
| `practice-start.mp3`      | `pstart_a.wav`     | 未採用（保管）                                 |
| `practice-retry.mp3`      | `next_a.wav`       | 「もう一回！」の題字                           |
| `question.mp3`            | `cross_tone.wav`   | 楽曲チャレンジの結果を問う画面                 |
| `cross-wind.mp3`          | `cross_wind.wav`   | 未採用（保管）                                 |
| `night-park-entry.mp3`    | `park_a.wav`       | 夜の公園への移動                               |
| `hot-dialogue.mp3`        | `talkred_b.wav`    | 赤文字のセリフ                                 |
| `session-stop-one.mp3`    | `cz-stop_a0.wav`   | セッションの第1停止                            |
| `session-stop-two.mp3`    | `cz-stop_a1.wav`   | セッションの第2停止                            |
| `session-stop-three.mp3`  | `cz-stop_a2.wav`   | セッションの第3停止                            |
| `part-clear.mp3`          | `part_b.wav`       | セッションのパート突破                         |
| `judge-start.mp3`         | `judge-bolt.wav`   | LIVE JUDGE を始めるレバー                      |
| `rainbow-cut.mp3`         | `rainbow_a.wav`    | ST の復活技の虹カット                          |
| `victory.mp3`             | `vwin_a.wav`       | ST の V 確定                                   |
| `bonus-start.mp3`         | `bonusstart_a.wav` | 「BONUS START」の題字                          |
| `finale-award.mp3`        | `award_a.wav`      | グランドフィナーレの締め                       |
| `song-entry-drum.mp3`     | `drum-trim.wav`    | ドラムの楽曲チャレンジの開始                   |
| `song-entry-guitar.mp3`   | `guitar-fl2.wav`   | ギターの楽曲チャレンジの開始                   |
| `song-entry-duo.mp3`      | `duo-tom.wav`      | 二人の楽曲チャレンジの開始                     |
| `training-fill.mp3`       | `train_c.wav`      | 特訓場への突入                                 |
| `charge-green.mp3`        | `chargec1.wav`     | ST チャージの枠が緑になるレバー                |
| `charge-red.mp3`          | `chargec3.wav`     | ST チャージの枠が赤になるレバー                |
| `session-title.mp3`       | `sess_c0.wav`      | 「セッションチャレンジ」の題字                 |
| `super-session-title.mp3` | `super_b0.wav`     | 「セッションチャレンジ」に「超」が乱入する瞬間 |
| `wagakki-title.mp3`       | `t-wagakki_a0.wav` | 「和楽器セッション」の題字                     |
| `sky-volley.mp3`          | `sky-fire_a0.wav`  | STAR MINE の打ち上げのレバー                   |
| `sky-shot-small.mp3`      | `sky-shell_a0.wav` | STAR MINE の打ち上げの停止（100枚未満の玉）    |
| `sky-shot-large.mp3`      | `sky-shell_a1.wav` | STAR MINE の打ち上げの停止（100枚以上の玉）    |
| `sky-heat-green.mp3`      | `sky-heat_c0.wav`  | STAR MINE の緑の予告                           |
| `sky-heat-red.mp3`        | `sky-heat_c1.wav`  | STAR MINE の赤の予告                           |
| `sky-heat-rainbow.mp3`    | `cymheat_a2.wav`   | STAR MINE の虹の予告                           |
| `sky-skip.mp3`            | `sky-next_c0.wav`  | STAR MINE の演出を飛ばすレバー                 |
| `drive-heat-green.mp3`    | `d-green.wav`      | DUAL DRIVE の緑の予告                          |
| `drive-heat-red.mp3`      | `d-red.wav`        | DUAL DRIVE の赤の予告                          |
| `drive-heat-rainbow.mp3`  | `d-rainbow.wav`    | DUAL DRIVE の虹の予告                          |
| `drive-rise.mp3`          | `d-rise.wav`       | DUAL DRIVE で次の場面へ昇る音                  |
| `drive-space.mp3`         | `d-space.wav`      | DUAL DRIVE で大気圏へ昇る音                    |
| `drive-ignite.mp3`        | `d-ignite.wav`     | DUAL DRIVE で月へ飛び出す直前の点火            |
| `drive-depart.mp3`        | `d-depart.wav`     | DUAL DRIVE の終わりに飛び去る音                |
| `drive-bolt.mp3`          | `drive-bolt.wav`   | DUAL DRIVE の見出しに黄金の雷が落ちる音        |
| `drive-skip.mp3`          | `d-skip.wav`       | DUAL DRIVE の演出を飛ばすレバー                |
| `pay-charge-one.mp3`      | `db-pay_a0.wav`    | DUAL BONUS の上乗せの第1停止                   |
| `pay-charge-two.mp3`      | `db-pay_a1.wav`    | DUAL BONUS の上乗せの第2停止                   |
| `pay-gain-small.mp3`      | `db-pay_a2.wav`    | DUAL BONUS の上乗せ（50枚未満）                |
| `pay-gain-large.mp3`      | `db-pay_a3.wav`    | DUAL BONUS の上乗せ（50枚）                    |
| `pay-press.mp3`           | `press_d0.wav`     | DUAL BONUS の100枚以上の上乗せの第3停止        |
| `omen-beat-lever.mp3`     | `o-beat_d0.wav`    | 前兆「止まらないリズム」のレバー               |
| `omen-beat-one.mp3`       | `o-beat_d1.wav`    | 前兆「止まらないリズム」の1ゲーム目の停止      |
| `omen-beat-two.mp3`       | `o-beat_d2.wav`    | 前兆「止まらないリズム」の2ゲーム目の停止      |
| `omen-beat-three.mp3`     | `o-beat_d3.wav`    | 前兆「止まらないリズム」の3ゲーム目の停止      |
