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

DUAL DRIVE の上乗せ中は、hitoshi by Senses Circuit の「The BigFour」を使います。
払い出しの DUAL BONUS は、赤7ダブルと同じ `bonus-theme.mp3` です。

## 日常ステージ・特訓場と課題曲の BGM 5 点

Gemini で生成したインスト曲のメイン部分を16小節（64拍）に編集し、44.1kHzのステレオMP3として `public/audio/` に配置します。ゲーム内の曲名とテンポは引き継ぎます。
「三日月の帰り道」は旧題「三日月アーケード」から曲名だけを改めたもので、音源とテンポは変えていません。
生成時の原本は `assets/source/bgm/` に保管し、編集済みのループだけを非公開リポジトリで管理します。

| 曲名                 | 原本                    | 配布用ファイル   | BPM | ループ時間 |
| -------------------- | ----------------------- | ---------------- | --- | ---------- |
| 三日月の帰り道       | `normal-gemini.mp3`     | `normal.mp3`     | 120 | 32.00秒    |
| 星屑スネア           | `songDrum-gemini.mp3`   | `songDrum.mp3`   | 156 | 24.62秒    |
| 群青リフレイン       | `songGuitar-gemini.mp3` | `songGuitar.mp3` | 174 | 22.07秒    |
| 彗星ユニゾン         | `songDuo-gemini.mp3`    | `songDuo.mp3`    | 186 | 20.65秒    |
| ないしょのリハーサル | `training-gemini.mp3`   | `training.mp3`   | 144 | 26.67秒    |

長いイントロや終止の余韻を除き、拍を合わせて切り出します。ループの継ぎ目は短いクロスフェードで調整し、編集中の原本と中間ファイルは配布しません。

## 効果音 72 点

`assets/source/se/` のうち 63 点を `assets/cabinet.sfx` の 63 音に収めます。
旧確定音と未採用の 9 点はパックへ収録せず、そのまま保管します。
演出音の音量調整には原本を加工せず、[入力表](/tools/sound-inputs.ts)の各ファイル名の次の数値を使います。
この値を 100 で割った値が再生ゲインです。

### PSV01

| 現在のファイル名   | 元のファイル名                    | 用途              |
| ------------------ | --------------------------------- | ----------------- |
| `spin-start.wav`   | `PSV01_001_始動音.wav`            | 未採用（保管）    |
| `blackout.wav`     | `PSV01_002_ブラックアウト.wav`    | 未採用（保管）    |
| `rise-effect.wav`  | `PSV01_003_上昇音.wav`            | 未採用（保管）    |
| `chance-stop.wav`  | `PSV01_004_停止音_チャンス系.wav` | 未採用（保管）    |
| `rapid-stop.wav`   | `PSV01_005_停止音_連打系.wav`     | ST必殺技開始      |
| `confirmation.wav` | `PSV01_006_確定音.wav`            | 未採用（保管）    |
| `bonus-title.wav`  | `PSV01_007_ボーナスタイトル.wav`  | ST必殺技の第3停止 |
| `cut-in.wav`       | `PSV01_008_カットイン.wav`        | 未採用（保管）    |

### PSV08

| 現在のファイル名  | 元のファイル名                    | 用途                  |
| ----------------- | --------------------------------- | --------------------- |
| `build-up.wav`    | `PSV08_001_上昇音.wav`            | ST 決着・DUAL 上乗せ  |
| `suspense.wav`    | `PSV08_002_煽り音.wav`            | 未採用（保管）        |
| `hot-cut.wav`     | `PSV08_004_激熱カットイン.wav`    | ST の虹・赤カットほか |
| `siren-low.wav`   | `PSV08_005_激熱サイレン_低音.wav` | 未採用（保管）        |
| `siren-high.wav`  | `PSV08_006_激熱サイレン_高音.wav` | DUAL DRIVE 開始       |
| `tremor.wav`      | `PSV08_007_振動音.wav`            | 未採用（保管）        |
| `mechanism.wav`   | `PSV08_008_大当り役物音.wav`      | 青7 逆回転            |
| `jackpot-hit.wav` | `PSV08_009_大当り音.wav`          | 7 揃い                |

### 従来の効果音

| 現在のファイル名          | 元のファイル名           | 用途             |
| ------------------------- | ------------------------ | ---------------- |
| `reel-stop.wav`           | `PSV09_003_停止音.wav`   | リール停止       |
| `jackpot.wav`             | `PSV09_006_大当り.wav`   | ボーナス確定     |
| `symbol-upgrade.wav`      | `PSV09_008_図柄昇格.wav` | 図柄昇格・V      |
| `st-entry.wav`            | `PSV09_009_ST.wav`       | 各 ST の開始     |
| `drive-blackout.wav`      | `freeze01_2.wav`         | DUAL DRIVE 暗転  |
| `reel-lock.wav`           | `freeze01_1.wav`         | リールロック     |
| `reel-reverse.wav`        | `sakibare_01.wav`        | 逆回転の開始     |
| `normal-cut.mp3`          | `power.mp3`              | ST の通常カット  |
| `training-entry.mp3`      | `training-gemini.mp3`    | 特訓場への突入   |
| `dialogue.mp3`            | `get.mp3`                | セリフの表示     |
| `bonus-result.mp3`        | `j_22.mp3`               | ボーナス終了     |
| `session-accent.mp3`      | `power_up2.mp3`          | セッション目・ST |
| `failure.mp3`             | `しょげる.mp3`           | 失敗画面         |
| `koke.mp3`                | `koke.mp3`               | 宝箱が空のとき   |
| `bell-win.mp3`            | `出題2.mp3`              | ベル入賞         |
| `watermelon-win.mp3`      | `get_5.mp3`              | スイカ入賞       |
| `cherry-win.mp3`          | `start_game.mp3`         | 通常チェリー入賞 |
| `practice-blue.mp3`       | `get_3.mp3`              | 練習の青         |
| `practice-green.mp3`      | `get_4.mp3`              | 練習の緑         |
| `practice-red.mp3`        | `hanatsu (1).mp3`        | 練習の赤         |
| `bonus-notice-unused.mp3` | `j_24.mp3`               | 旧確定音（保管） |

`bell-win.mp3` は Springin’ Sound Stock の `出題2.mp3` をステレオ44.1kHzのまま0、280、560ミリ秒の位置で加算し、ピークを0.92にそろえて320kbpsのMP3にしたものです。

`training-entry.mp3` は `training-gemini.mp3` の冒頭からスネアとハイハットの一打を切り出し、2拍（約0.83秒）に並べたステレオMP3です。専用曲はこの2拍が終わる拍から始まります。

`symbol-upgrade.wav` は、セッション突入と ST の物語の開始時にセッション柄が揃う音です。
LIVE JUDGE の開始レバーと、ST の V 確定を知らせる第3停止でも同じ音を鳴らします。
LIVE JUDGE の逆回転は、赤7シングルと赤7ダブルでは `reel-reverse.wav`、青7では `mechanism.wav` を使います。
どの 7 も揃った瞬間に逆回転音を消し、停止音と `jackpot-hit.wav` を一度だけ鳴らします。
ボーナス確定のセッション柄揃いには `jackpot.wav` の高音を合わせるので、図柄昇格音を重ねません。
`session-accent.mp3` は弱・強セッション目の入賞と、ST の物語で縁が青・黄・緑・赤に変わるときに使います。
赤から虹に進むレバーでは、代わりに `hot-cut.wav` を一度だけ鳴らします。

決着のレバーでは縁の色を保ち、点灯音を重ねずに `build-up.wav` を一度鳴らします。
第1停止でカットインが出たときは、通常は `normal-cut.mp3`、赤は `hot-cut.wav` に切り替えます。
縁が虹のまま決着するときは当選が決まっているため、カットインを出さず、上昇音を続けます。
練習の赤カットにも `hot-cut.wav` を使います。
これらの音は次の演出や次ゲームの開始に合わせて 25 ms で消します。

DUAL DRIVE の暗転開始時に `drive-blackout.wav`、2.4 秒後のロゴ出現時に `siren-high.wav` を一度ずつ鳴らします。
サイレンは停止音や上乗せ音と重ねて再生します。

DUAL DRIVE と DUAL BONUS の上乗せ音は、有効な第3停止で今回加算した枚数に応じて選びます。
1〜99 枚なら `build-up.wav`、100 枚以上なら `hot-cut.wav` を 1 回鳴らします。
合計枚数は判定に使いません。上乗せがなければ上乗せ音は鳴りません。

### 効果音ラボ

| 現在のファイル名    | 元のファイル名          | 用途                                                             |
| ------------------- | ----------------------- | ---------------------------------------------------------------- |
| `vinyl-rewind.mp3`  | `162493_1739698-lq.mp3` | 通常・超・和楽器セッションの巻き戻し（Vinyl rewind）             |
| `stage-scratch.mp3` | `dj-scratch1.mp3`       | 日常ステージのページめくり（効果音ラボ「DJのスクラッチ1」）      |
| `revival-title.mp3` | `sceneswitch1.mp3`      | ST の復活の「今のはノーカン！」（効果音ラボ「シーン切り替え1」） |
| `episode-hit.mp3`   | `don-1.mp3`             | ST 必殺ライブチャレンジの3段表示（Killy／効果音ラボ、試聴版）    |
| `move-title.wav`    | `metal-title-one.mp3`   | ST 必殺技タイトル                                                |

[演出・アニメ](https://soundeffect-lab.info/sound/anime/)の「金属タイトル表示1」を、冒頭25msの無音の後に120ms間隔で4回配置したステレオ44.1kHzのPCM WAVです。最初の3音は90msから30msかけて音量を0にし、最後は原音の余韻を残します。再生ゲインは入力表で2.0に設定します。原本MP3はローカルに保存します。

### Mixkit

| 現在のファイル名 | 元のファイル名 | 用途                         |
| ---------------- | -------------- | ---------------------------- |
| `nav-lever.wav`  | `2066.wav`     | 押し順ナビ出現時のレバーオン |

[Video game treasure](https://mixkit.co/free-sound-effects/game/)（[Mixkit Free License](https://mixkit.co/license/modal/sfxFree/)）の原本 WAV です。

### Freesound

| 現在のファイル名 | 元のファイル名     | 用途             |
| ---------------- | ------------------ | ---------------- |
| `rare-nav.mp3`   | `New Skill 02.wav` | びっくりナビ出現 |

[LilMati の New Skill 02.wav](https://freesound.org/people/LilMati/sounds/523754/)（CC0）の高音質試聴版 MP3 を使用します。

### HSS02 上乗せ効果音

導入 8 音と結果 8 音を収録します。`half` と `one` は元の素材名にある導入の区分です。ファイル全体の長さは導入が 2 秒、結果が 5 秒です。
ゲームからの再生には [効果音のキー](/tools/sound-inputs.ts) を使います。
DUAL DRIVE と DUAL BONUS で使う組み合わせは[上乗せ効果音の共通ルール](/docs/balance.md#上乗せ効果音の共通ルール)を参照してください。

| 現在のファイル名               | 元のファイル名                    | 区分               |
| ------------------------------ | --------------------------------- | ------------------ |
| `overlay-intro-a-half.wav`     | `HSS02_001_上乗せ_導入A_0.5s.wav` | 導入 A（0.5 秒版） |
| `overlay-intro-a-one.wav`      | `HSS02_002_上乗せ_導入A_1.0s.wav` | 導入 A（1.0 秒版） |
| `overlay-intro-b-half.wav`     | `HSS02_003_上乗せ_導入B_0.5s.wav` | 導入 B（0.5 秒版） |
| `overlay-intro-b-one.wav`      | `HSS02_004_上乗せ_導入B_1.0s.wav` | 導入 B（1.0 秒版） |
| `overlay-intro-c-half.wav`     | `HSS02_005_上乗せ_導入C_0.5s.wav` | 導入 C（0.5 秒版） |
| `overlay-intro-c-one.wav`      | `HSS02_006_上乗せ_導入C_1.0s.wav` | 導入 C（1.0 秒版） |
| `overlay-intro-d-half.wav`     | `HSS02_007_上乗せ_導入D_0.5s.wav` | 導入 D（0.5 秒版） |
| `overlay-intro-d-one.wav`      | `HSS02_008_上乗せ_導入D_1.0s.wav` | 導入 D（1.0 秒版） |
| `overlay-result-small-a.wav`   | `HSS02_011_上乗せ_結果_小_A.wav`  | 結果 小 A          |
| `overlay-result-small-b.wav`   | `HSS02_012_上乗せ_結果_小_B.wav`  | 結果 小 B          |
| `overlay-result-medium-a.wav`  | `HSS02_013_上乗せ_結果_中_A.wav`  | 結果 中 A          |
| `overlay-result-medium-b.wav`  | `HSS02_014_上乗せ_結果_中_B.wav`  | 結果 中 B          |
| `overlay-result-large-a.wav`   | `HSS02_015_上乗せ_結果_大_A.wav`  | 結果 大 A          |
| `overlay-result-large-b.wav`   | `HSS02_016_上乗せ_結果_大_B.wav`  | 結果 大 B          |
| `overlay-result-rainbow-a.wav` | `HSS02_017_上乗せ_結果_虹_A.wav`  | 結果 虹 A          |
| `overlay-result-rainbow-b.wav` | `HSS02_018_上乗せ_結果_虹_B.wav`  | 結果 虹 B          |

### STAR MINE の打音

| 現在のファイル名    | 元のファイル名       | 用途                                      |
| ------------------- | -------------------- | ----------------------------------------- |
| `sky-tom-low.flac`  | `sky-tom-low.flac`   | 打ち上げるゲームのリール停止              |
| `sky-tom-mid.flac`  | `sky-tom-mid.flac`   | 玉を込めるゲームのリール停止              |
| `sky-kick.flac`     | `sky-kick.flac`      | 玉が筒に入る音                            |
| `sky-crash.flac`    | `sky-crash.flac`     | 開始・復活・合計の決定                    |
| `sky-clap.flac`     | `sky-clap.flac`      | 合計の決定                                |
| `sky-power.flac`    | `sky-power.flac`     | 打ち上げるゲームのレバー（ギター）        |
| `sky-riser.flac`    | `sky-riser.flac`     | 450枚以上の合計が決まる前の上昇音         |
| `sky-boom.flac`     | `sky-boom.flac`      | 大きな花火の爆発と合計の決定              |
| `sky-burst.flac`    | `sky-burst.flac`     | 100枚未満の花火の爆発                     |
| `sky-whistle.flac`  | `sky-whistle.flac`   | 花火が上がる笛                            |
| `sky-soar.flac`     | `sky-soar.flac`      | 締めの大玉が上がる笛                      |
| `sky-crackle.flac`  | `sky-crackle.flac`   | 大きな花火のあとに散る火花                |
| `session-chime.mp3` | `free_sound1063.mp3` | 100枚未満の玉が筒に入る音と、緑の予告の音 |

FLAC の12点は、Gemini で生成した太鼓・シンバル・花火・ギターの録音から1打ずつ切り出しました。
太鼓・爆発の音は、2つの録音を重ねて作りました。
`session-chime.mp3` はキラキラ効果音工房の「キュイン4」です。

### 通常・超・和楽器セッションの巻き戻し

`vinyl-rewind.mp3` は [Vinyl rewind](https://freesound.org/people/TasmanianPower/sounds/162493/)（TasmanianPower、CC0 1.0）の試聴用音源を使用。冒頭1.07秒を再生し、最後の120msでフェードアウトします。
