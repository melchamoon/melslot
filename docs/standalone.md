# オフライン版と配布パックの再生成

ゲームだけを持ち出すときは `npm run portable`、解説動画や制作キットも配るときは
`npm run standalone` を実行します。どちらもデバッグ操作を除いた本番版を収めます。

## ゲームだけを作る

Git の管理ファイルと Node.js 24 があれば、リポジトリのルートで次の手順を実行できます。

1. `npm ci` で依存関係を入れます。
2. `npm run portable` で `standalone/melslot.html` を作ります。
3. できた HTML をブラウザで直接開きます。

Web 配信用には `npm run build:production` で `dist/` を作れます。
`npm run build` は開発用の `dist-local/` も作ります。
いずれも録画、映像編集、Blender の起動は行いません。

画像や動画は `public/`、遊技中の音は Git にある音源パックを使います。
画像の再生成や原本のダウンロードは不要です。
`assets/source/` の[音源原本](/assets/source/README.md)を使うのは曲や効果音を再パックするときだけです。

## 動画と制作キットも作る

Node.js 24 に加えて、次のツールを用意します。

- Python 3.10 以降の `python3`。標準ライブラリを使います。
- `ffmpeg` と `ffprobe`。H.264 の libx264、AAC、MJPEG、Opus の読み込みなどに対応した構成を使います。
- Chrome または Playwright の Chromium。Chrome がなければ、
  `npm ci` の後に `npx playwright install chromium` で導入できます。
  実行ファイルを選ぶ場合は環境変数 `CHROME_PATH` にパスを指定します。
- Blender 5.3 以降。環境変数 `BLENDER`、PATH 上の `blender`、
  macOS 標準のアプリケーションフォルダーの順で探します。

初回は空の配布先から始められます。リポジトリのルートで実行してください。

```sh
npm ci
npm run standalone
```

生成中は同じ作業場所でソースの変更や別のビルドを行わないでください。
15 区間の録画元やゲームのコードが途中で変わった場合は、別の版が混ざらないように生成を中止します。

### 作成されるファイル

`standalone/` に次の 16 点と、それらを `MEL-SLOT/` 以下に収めた
`melslot-pack.zip` ができます。ZIP をフォルダーごと展開し、`index.html` を開きます。

| 種類           | 出力                                                 |
| -------------- | ---------------------------------------------------- |
| ゲーム本体     | `melslot.html`                                       |
| メニュー       | `index.html`、`menu.css`、`dela.woff2`、`OFL.txt`    |
| 利用案内       | `README.txt`、`commits.txt`                          |
| 制作キット     | `studio.zip`（編集できる Blender シーン 5 本を含む） |
| 映像とポスター | 下表の 4 組                                          |

| 作品                | 動画                 | ポスター         | 章数 |
| ------------------- | -------------------- | ---------------- | ---- |
| ボーナスライブ      | `special-live.mp4`   | `stage.jpg`      | 5    |
| 遊技ガイド          | `play.mp4`           | `play.jpg`       | 41   |
| 開演前のふたり      | `highlights.mp4`     | `highlights.jpg` | 11   |
| 3色の導光板（無音） | `guide-lamps-v2.mp4` | `lamps.jpg`      | 3    |

## 既存の動画を使って更新する

`standalone/` に上表の動画とポスターの 4 組、`studio.zip` の計 9 点をそろえます。
`npm run standalone:menu` を実行すると、その 9 点は残して本体、メニュー、案内、配布 ZIP を更新します。
`python3` と `ffprobe` を使います。Chrome、動画の再エンコード、Blender は要りません。
ゲームの内容が動画や制作キットと変わったときは `npm run standalone` で収録からやり直します。

`npm run standalone:verify` は既存の配布物を再生せずに検査します。
4 本で合計 60 章あること、各章のタイトルと時刻、映像と音声の形式、制作キットの内容、
配布 ZIP の 16 点と展開前のファイルのバイト一致を確認します。
`npm run portable` で本体だけ作り直したときは、配布 ZIP も更新してから検査してください。

## 保守と保存先

- 録画の順序、ファイル名、各作品の章数は[共通の一覧](/tools/showcase/release.json)で管理します。
  通常の `npm test` でも実際のゲーム処理で全 15 区間を通し、ブラウザなしで進行を確認します。
- [録画](/tools/showcase/capture/run.ts)は消音した専用のブラウザで開発版を操作します。
  [編集](/tools/showcase/media/render.py)は録画とゲームの素材から映像・音声を組み立てます。
  [制作キット](/tools/showcase/studio/build.py)は同じ素材・コードから必要なファイルを収めます。
- 導光板の線画は毎秒 15 回点滅します。毎秒最大 60 コマの収録から明暗を交互に選び、
  毎秒 30 コマの配布動画では 1 周期を明暗 1 コマずつで表します。
  [動画の検査](/tools/showcase/media/video.py)では、書き出した動画から目と口の周りを 2.4 秒ずつ読み取り、
  線と背景の明るさの差が周期的に変わるかを調べます。既存の動画を使う更新では、この検査は行いません。
- 遊技ガイドは ST の 3 演目で、決着画と第 1 停止のカットインの有無、通常と赤の違いを見せます。
  「最後のユニゾン」では青・黄・緑・赤・虹と進む 5G と、同じ虹で決着する 1G を収録します。
  初回の「消えたカウント」とアンコールの「アドリブの応酬」のきっかけは、強制フラグを使わずに引いたリプレイです。
  [収録台本](/tools/showcase/capture/showplan.ts)で役と発展の乱数を決め、本体の抽選処理を通します。
  7 揃い、練習で顔に寄る瞬間、赤いカットなどの表示時刻を記録し、
  [編集時の効果音](/tools/showcase/media/soundtrack.py)をその時刻に合わせます。
- 連番の JPEG は区間を編集し終えるたびに削除します。
  一時作業用の空き容量は、OS の一時フォルダーと配布先の両方に確保してください。
  収録の確認時には、最も長い区間の JPEG だけで約 1.8 GiB を使いました。
  このほかに中間映像、制作キット、配布 ZIP などの空きも必要です。
  生成した配布物は検査を通してから入れ替えます。失敗した区間のデータは一時領域と一緒に片付けます。
- 収録対象にない開発用の試写や遊技記録は、上書きも ZIP への収録もしません。
  `standalone/` は Git と Vercel の送信対象外です。再生成できる配布物や音源の原本はコミットしません。
- 録画のタイミングやエンコーダーの版などで生成物のバイト列は変わります。
  配布物に記載する版は生成元の Git の履歴を使います。履歴がない環境では不明と表示します。

## 収録をせずに検査する

[CI](/.github/workflows/ci.yml) では次の検査も実行します。
ローカルでは Git の作業ツリーのルートから実行できます。
標準の Python だけで動き、動画や音声の書き出しは行いません。

```sh
python3 -B tools/showcase/test_sources.py
python3 -B tools/showcase/menu/test_build.py
python3 -B tools/showcase/media/test_render.py
```

最初の検査は Git のインデックス上で、同じ音声、動画、画像などが別の名前で登録されていないかを確認します。
`standalone/` と、一覧を除く `assets/source/` の登録も検出します。
残りの 2 本はメニューと ZIP の構成、動画の章や音源パックの並びなどを確認します。
