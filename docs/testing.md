# ブラウザテストの選び方

[ビルドとテスト](/docs/game.md#ビルドとテスト)にコマンド一覧があります。
複数の試験をまとめて指定すると、ビルドとサーバー起動を一度で済ませられます。

```sh
npm run e2e -- e2e/award-view.spec.ts e2e/drive-sound.spec.ts --project=chrome
```

[Playwright の通常設定](/playwright.config.ts)ではローカル版と本番版を作り、単体 HTML も更新します。
同じ作業場所で `npm run build` などのビルドを重ねると、検査中に配信ファイルが入れ替わります。
`npm run e2e` は[実行ロック](/tools/e2e-lock.ts)を取ってから Playwright を起動します。ロックは worktree が共有する git ディレクトリにあり、
他の作業場所のブラウザテストが終わるまで待ってから始めます。持ち主のプロセスが終わったロックは自動で取り直します。

## 非公開音源の準備

アクセス権がある場合は、ゲーム本体の main の作業ツリーと同じ親ディレクトリに `melslot-private-assets` を clone します。
`make run` と `make audio-report` は実行のたびに音源を復元します。`make run` は起動中に `private-assets.sha` が変わったときも復元します。それ以外の方法で起動・ビルドする場合は、
本体の各 worktree で、初回と `private-assets.sha` の変更時に次のコマンドを実行します。

```sh
python3 tools/private-assets.py
```

worktree からも main の作業ツリーの隣を探します。別の場所に clone した場合は、そのパスを引数に渡します。
指定したコミットが手元に無ければ `origin` から fetch し、そのコミットの音源だけを復元します。
手元の音源が非公開リポジトリの過去の版と同じなら上書きし、廃止された配布用の曲は削除します。それ以外の内容なら上書きせず停止するので、変更を退避してから再実行してください。
ビルドが「遊技用の楽曲パックが見つかりません」で止まる場合も、このコマンドで復元します。

`wx` の worktree では、準備コマンドがこのスクリプトを実行します。設定は `wx config --workspace ~/dev/melslot --repository-defaults` で確認できます。
復元に失敗しても worktree の準備は止めないので、ビルドが上記で止まったら手動で実行してください。
素材の更新時は非公開側に先に push し、本体で `private-assets.sha` を更新します。

## 開発中に変更に関係する試験を実行する

`npm run e2e:quick` は、ロック取得後に差分を読み、関係する試験を Chrome でまとめて実行します。
基準はローカルの `origin/main` と `HEAD` の共通祖先です。自動で fetch は行いません。
基準から作業ツリーまでのコミット済み・ステージ済み・未ステージの差分と、無視対象を除いた未追跡ファイルを見ます。
起動前に基準の短縮 SHA と選んだ試験を表示します。

- 変更した `e2e/*.spec.ts` と、[対応表](/tools/e2e-quick.ts)のすべての該当行にある試験を選びます。
- 未登録の変更、削除、競合、差分や対応先を確認できない場合は、理由を表示し、ローカルでは試験を起動せずエラー終了します。
- 差分が空か、変更が `docs/` 以下の Markdown、ルートの `README.md`・`AGENTS.md` に限られる場合は、理由を表示して実行を省略します。削除がある場合はエラー終了します。

対応表を追加するときは、変更パスを `changed` に、動作を検証する試験名を `specs` に記載し、対応関係を確認します。
ローカルでの quick では、対象がすべて `localOnly` を付けた対応行から選ばれた場合に、ローカル版だけを毎回ビルド・起動します。
この場合、本番版と単体 HTML は更新しません。`localOnly` の行に試験を足すときは、行内の全試験がローカル版だけで動くことを再確認します。
試験ファイル自体の追加・変更を含む場合、未確認の対応行を使う場合、CI では通常設定で起動します。

`npm run e2e:focus` は、開発中に編集した試験の結果を先に確認するときに使います。
差分の基準とロックは quick と共通です。quick で選択できる場合は、対応表と直接変更した試験の両方を選び、ビルド範囲も引き継ぎます。
未登録の変更がある場合は、直下の `e2e/*.spec.ts` に追加・変更があり、ほかの差分が `src/`、`test/`、上記の文書に限られるときに、
直接変更した試験ファイルの全ケースを通常設定で実行します。このとき、対応表にある未編集の試験は対象外です。
選んだ試験の結果を返した時点で終了し、全件実行は自動で起動しません。

- 競合、削除、改名、ファイル種別の変更、差分の取得失敗、試験候補の欠落やシンボリックリンクがあると、理由を表示し、ローカルでは試験を起動せずエラー終了します。
- 未登録の変更があり、変更した試験がない場合や、共通ヘルパー・ネストした試験・実行ツール・設定・依存関係なども編集した場合もエラー終了します。
- 差分なしと文書の追加・変更のみの場合は省略します。focus はローカル開発専用で、他の引数との併用や重複指定はエラーになります。

単体試験は `node --test test/<対象>.test.ts` で指定します。
全件を含む `npm test` と `npm run check` は GitHub Actions 専用です。
手動実行は `npm run e2e -- e2e/<対象>.spec.ts --project=chrome` のように、実在する試験ファイルを指定します。
ローカルでは全ファイルの指定、ブラウザや正規表現だけの指定、設定ファイルの差し替えを拒否します。
通常・quick の両設定でランナーから受け取った試験だけを対象にし、Playwright の直接起動を拒否します。

Codex と Claude Code の [共通フック](/tools/test-hook.py) は、シェルの実行前に
`node --test` の対象省略やワイルドカード、Playwright の直接実行を拒否します。
Codex では `/hooks` で [プロジェクトの設定](/.codex/hooks.json) を確認して信頼してください。
Claude Code は [プロジェクト設定](/.claude/settings.json) を読み込んだセッションで適用します。
フックは通常のコマンドの誤実行を防ぐためのものです。フック外の端末や別スクリプト内の Node.js 直接実行は制御できません。

通常の開発ではローカルで変更に直接関係する単体テストだけを実行し、push 後にその SHA の CI を確認します。

## GitHub Actions

`main` への push ごとに先頭のコミットを検証します。途中のコミットは個別に検証しません。
`gh run list --workflow ci.yml --commit "$(git rev-parse HEAD)"` で対象の実行 ID を特定し、
`gh run watch <ID> --exit-status` で完了を確認します。失敗時は `gh run view <ID> --log-failed` を確認して追加コミットで直します。

push 時は、今回より実行番号が小さい `main` への push のうち、成功した最新の CI を基準に差分を確認します。
差分が空か、ルートの `README.md`・`AGENTS.md` と `docs/` 以下の Markdown だけが変わっていれば、テストジョブを省略して CI を成功にします。
テストを省略して成功した CI も次の比較の基準になります。
それ以外の変更がある場合や基準・差分を確認できない場合は、静的検査・単体テスト・ビルドの1ジョブと、
Chrome 全件を19分割したジョブを並行して実行します。
Firefox と WebKit はそれぞれ別に起動します。対象は実行開始時の `main` です。
Linux の WebKit は描画をソフトウェアで行うため、3並列では描画が追いつかず、クリックの待機や演出の時間判定が不規則に落ちます。
WebKit だけは各ジョブで1並列にし、ジョブの制限時間を45分にしています。

```sh
gh workflow run ci.yml --ref main -f browser=firefox
gh workflow run ci.yml --ref main -f browser=webkit
```

手動実行でも同じ検査と指定ブラウザの全件を実行します。実行中の別の CI はキャンセルしません。

Firefox と WebKit の準備（`Install the browser`）は5分で打ち切ります。通常は1分ほどですが、Azure の `westcentralus` の runner に当たると、
Ubuntu のパッケージの取得が遅く、45分でも終わらないことがあります。同じジョブの中でやり直しても runner は変わりません。
打ち切られたら、実行全体が終わってから `gh run rerun <ID> --failed` で失敗したジョブだけを別の runner でやり直します。

Linux の Firefox と WebKit は、[ブラウザの設定](/tools/e2e-config.ts)で実際の利用環境に近づけています。

- Firefox：GPU も画面もない CI では WebGL2 を作れません。使用禁止を `webgl.force-enabled` で外し、`MOZ_WEBGL_FORCE_EGL` で Mesa のソフトウェア描画を使います。
- WebKit：動画のディスクバッファを使うと `finale.mp4` が数コマで止まるため、無効にします。Safari にこの仕組みはありません。

ブラウザテストが失敗したときは Playwright がそのテストを1回だけ再試行します。
`check` ジョブでは Python と Node の単体テストを実行コマンド単位で1回だけ再試行します。
再試行で通ればテストは成功扱いになり、再試行でも失敗すればジョブは失敗します。
復旧したテストは `Report flaky tests` が `[flaky]` Issue に登録します。同じテストが別の CI 実行で再発したときは、既存の Issue に実行リンクを追記します。

### 失敗時の診断

ブラウザテストの試行が失敗するたびに、[共通の fixture](/e2e/diagnostics.ts) と [CI のレポーター](/tools/e2e-flaky-reporter.ts) が状態を記録します。
成功した試行では何も書き出しません。記録はジョブごとに成果物 `failure-diagnostics-<試行>-<ブラウザ>-<分割番号>` として14日間残ります。
`[flaky]` Issue には初回の失敗メッセージと、該当する記録のディレクトリ名が載ります。

```sh
node tools/ci-failures.ts <ID>
```

[失敗の集計](/tools/ci-failures.ts)は記録を `tmp/diagnostics/<ID>/` に保存し、最後に失敗した試行のエラーが同じテストをまとめて表示します。
実行 ID は複数渡せます。実行中なら終わったジョブだけを集計し、`--wait` を付けると全体の終了まで待ちます。
終了コードは、失敗したジョブがあれば 1、なければ実行中は 2、終了後は 0 です。再試行で成功したテストだけなら 0 になるので、表示も確かめます。

- `attempt.json`：エラー全文、各操作の開始時刻と所要時間、同じ時刻に他のワーカーが実行していたテスト。
- `diagnostics.json`：ページごとのコンソール・例外・失敗または1秒以上かかった通信（URL・状態・時間のみ）、
  失敗時の DOM と AudioContext・映像要素・アニメーションの状態、ランナーのプロセス一覧。
  - `loads` は試行中2秒ごとの1分平均負荷です。失敗時点の値だけでは、止まった時刻の負荷が分かりません。
  - `beat` はページ内の1秒ごとの心拍で、AudioContext と映像要素の状態を含みます。
    `sinceBeat` は最後の心拍からの時間で、大きければページが止まっています。そのときの最後の心拍が、止まる直前の状態です。
  - `paused` が false なのに動画が進まないときは、`state` の `mediaEvents`（時刻・イベント・ファイル名・再生位置・`readyState`）と、
    `media` の `seeking`・`buffered`・`frames`（描いたコマ数）、`films`（動画の通信）を見ます。
    `seeking` の後に `seeked` がなければシーク、`waiting` のまま `films` に `finished` がなければ通信、
    どちらでもなく `frames` が増えなければデコーダーで止まっています。
  - ページが応答しないとき、Linux では `browser` にこのワーカーのブラウザの全スレッドの状態（`wchan`）、
    0.5秒間の CPU 使用率、PulseAudio の応答（`pactl`）を残します。
  - ブラウザのプロセスやページが落ちたときは、`died` にブラウザのエラー出力と終了シグナル（`log`）、
    カーネルの記録（`kernel`）、Ubuntu のクラッシュ収集の記録（`apport`）を残します。
    `log` は CI が指定する `DEBUG=pw:browser` の出力で、失敗しなければどこにも表示しません。
  - ページ内の取得は3秒で打ち切り、応答しないページでもそれ以外の記録は残します。
- `page-<n>.png`：失敗時の画面。

Firefox のテストでは `AudioContext.outputLatency` を音声サーバーに問い合わせず 0 として返します（[fixture](/e2e/diagnostics.ts)）。
`getOutputTimestamp()` もブラウザの内部で同じ値を読むので、遅延 0 の時刻を返します。
Firefox 163 以前は Linux と PulseAudio の環境でこの値を読むとページが固まることがあり（Mozilla Bug 2087988、164 で修正）、CI で90秒の時間切れになっていました。
Playwright が同梱する Firefox が 164 以降になったら外します。

試験固有の状態は、テスト内か `beforeEach` で `diagnose(名前, (page) => …)` を登録すると同じ記録に加わります。
通信の本文、Playwright の trace と動画は記録しません。trace は応答本文を含むため、非公開の音源が成果物に入ります。
ローカルで `E2E_DIAGNOSTICS_DIR` を指定しない場合、fixture の記録は各テストの `test-results/` 以下に書き出します。

CI には `melslot-private-assets` の Contents 読み取りだけを許可した `PRIVATE_ASSETS_TOKEN` を Actions Secret に設定します。
外部 PR のコードには渡しません。

## ローカル実行の計測

ローカル実行では、終了時にロック待ち・実行・合計を標準エラーに表示し、共通 Git ディレクトリ
（`git rev-parse --git-common-dir`）の `melslot-e2e.jsonl` に1実行1行で保存します。
`waitMs` はロック取得まで、`runMs` はビルドを含む Playwright の起動から終了まで、`totalMs` は差分判定を含む結果確定までのミリ秒です。
省略時は `runMs` が 0 です。`selectedFiles` は試験ファイル数で、件数が不明なら `null` です。
`mode` は手動指定（`custom`）、quick・focus の選択（`quick-selected`・`focus-selected`・`focus-changed`）、
省略（`quick-skipped`・`focus-skipped`）を区別します。
`quick-full`・`focus-full` は全件が必要と判定した記録です。
ローカルでは起動を拒否し、`runMs` は 0、`exitCode` は 1 になります。
focus の `selectedFiles` には、選択時に試験ファイル数、拒否と省略時に `null` が入ります。
同じ変更で比較するときは、別の実行からのロック待ちと、ビルドを含む実行時間を分けて読みます。
CI ではこの計測結果の表示・保存を省きます。

## 逆回転と次のレバー

[セッションの試験](/e2e/session-cz.spec.ts)では通常・超・和楽器の突入、再挑戦、突破、完走、各停止と成功画面の復元を確認します。
[中段チェリーの前兆の試験](/e2e/pledge.spec.ts)と[直撃・天井の前兆の試験](/e2e/omen.spec.ts)では、次のレバーから告知までの枠・絵・言葉・音と復元を確認します。
中段チェリーでは、当選先が違っても LIVE JUDGE まで同じ画面で進むことも確認します。
[中段チェリーの試験](/e2e/reels.spec.ts)では右下がりにBARが揃う場合と、右のBARを取りこぼす場合の点灯と15枚の払い出しを確認します。
時計を止めた試験では3本とも着地してから2,630ms進めます。
ボーナス終了とライブ終演では、リプレイ後も MAX BET で結果を開きます。この場合はメダルを消費しません。
[場面転換の試験](/e2e/scene-change.spec.ts)のように、下部パネルの `data-action` と表示を確かめます。

- 操作ロックの実時間は[逆回転の試験](/e2e/award-view.spec.ts)のように、クリックの処理が始まる前に
  `capture: true` で時刻を記録します。導光板の追加を起点にすると、描画にかかった分だけ早く解除されたように見えます。
  着地時の枠色や本回転の開始時刻はページ内の `MutationObserver` で記録し、通信の間に表示が変わるのを避けます。
- 解除後の操作や復元が目的なら、[初回 ST の試験](/e2e/rush.spec.ts)のようにページの時計を止め、
  [判明までの操作](/e2e/award-controls.ts)で[本回転の開始予定時刻](/e2e/reveal-times.ts)まで進めます。
  当選を知らせるレバーから進めるなら `acceptAward(page, "paused")`、
  セッション柄を揃える逆回転の途中なら `finishReveal(page, "paused")` を使います。
- [LIVE JUDGE の赤7ダブル](/e2e/rush.spec.ts)は `page.clock.runFor(judgeLanding.double)`で7が揃う瞬間まで進めます。

## 音を出さずに発音を検査する

[共通設定](/e2e/fixtures.ts)が出力を消音するため、発音を調べるときはゲーム内の音をオンにします。
ゲーム側のミュートや効果音量ゼロを試す場合も、同じ操作で音が鳴る条件と対にすると検査漏れを防げます。

- [DUAL DRIVE の効果音](/e2e/drive-sound.spec.ts)では、ページを開く前に `observeTakes(page)` を登録します。
  `readyTakes(page)` でデコードを待ち、`playLog(page)` で[音源とゲイン](/e2e/takes.ts)、発音順、回数を確かめます。
  ST 突入音とサイレンは同じ長さなので、再生秒数だけでは取り違えを検出できません。
- 曲の開始・切り替えには [BGM の再生記録](/e2e/music-loop.ts)を使います。
  実際に信号が届くかは[確定画面の試験](/e2e/bonus-sound.spec.ts)のように、消音直前の波形を操作前後で比べます。

## 会話を固定して検査する

会話は遊技とは別の乱数で選ぶため、`Math.random` を固定しても決まりません。

- 単体テストでは [`fixTalkDraw`](/test/support.ts)、ブラウザテストでは [`fixTalks(page, talkRolls("diner.potato"))`](/e2e/talks.ts) で会話とオチを固定します。
- [共通の fixture](/e2e/fixtures.ts) は表示用の乱数の下位12.5%を使わないため、背景の差分、プレミア告知、鍵の会話、ライブRUSHの差し替えは、`fixTalks` かデバッグで指定した試験にだけ出ます。
- 会話を確かめない試験では、特定のセリフを期待値に書きません。誘いのどの組でもよい場合は `inviteWords` を使います。

## ウェイトの扱い

ゲームは[リールが回り始める間隔を4.1秒以上](/docs/game.md#最初の1ゲーム)空けます。

- ローカル版の試験では、[共通の fixture](/e2e/fixtures.ts) がデバッグの設定を「カット」にします。`npm run shot` と紹介動画の収録も同じです。
- 本番版と単体 HTML はカットできません。2G以上続けて遊ぶ試験では、レバーの後に `.spinning` が3つになるのを待ってから止め、1Gにつき約4秒を制限時間に見込みます。液晶の演出とナビはレバーで出るので、待たずに確かめられます。
- 逆回転の後の[ばらばらの始動](/docs/game.md#最初の1ゲーム)は、共通の fixture が3本同時に固定します。時間差を調べる試験だけ、`crypto.getRandomValues` に渡る `Uint16Array` へ値を入れます。
- ウェイトそのものは[ウェイトの試験](/e2e/reel-wait.spec.ts)のように、ページを開く前に `waitKey` へミリ秒を保存し、時計を止めて調べます。

## 立体の見出しを検査する

[共通の fixture](/e2e/fixtures.ts) は[立体の見出し](/docs/titles.md)を描かせず、どの試験でも CSS の文字だけをすぐに出します。
見出しの動きや、着地に重ねる打音を調べる試験では、ページを開く前に[補助関数](/e2e/title-stage.ts)のどちらかを呼びます。

- `playTitles(page)` は、絵を描かずに見出しの時間と音を進めます。GPU のない CI でも、[見出しの長さと音の時刻](/e2e/title-cards.spec.ts)を調べられます。
- `drawTitles(page)` は実際に描きます。[描いた文字を調べる試験](/e2e/titles.spec.ts)は GPU のない環境では省略するので、CI では動きません。
- 見出しの準備はページの時計で進みます。`readyTitles(page)` で準備を待ってから `freeze(page)` で時計を止め、再読み込みの前には `page.clock.resume()` で動かします。
- 次のレバーまで残る見出しを復元した直後は、`readyTitles` の数が合いません。カードに `canvas` が付くのを待ちます。

`src/titles/` を変えたら、GPU のある手元の環境で描いた文字を調べる試験を実行し、動きは[演出の撮影](/docs/testing.md#演出を撮って確かめる)で確かめます。

## 位置と寸法をブラウザ間で比べる

Firefox と WebKit は、同じ見た目でも Chrome と違う値を返すことがあります。

- WebKit の `Range.getBoundingClientRect` は整数に広げた枠を返します。1文字ずつの位置は、文字を `inline-block` の要素に入れて測ります。
- 文字の `Range` の高さは書体の行の高さで、ブラウザごとに違います。はみ出しの上下は要素の枠で調べます。
- Firefox の SVG の `getBoundingClientRect` は線の太さを含みます。形だけを比べるときは `getBBox` を `getScreenCTM` で変換します。
- 変形した要素の枠は小数第2位で食い違うので、`toEqual` ではなく `toBeCloseTo` で比べます。

## ゾーンを予約して検査する

デバッグメニューで ST やボーナスを押すと、当選までの1Gを飛ばして移動します。
当選するゲームの停止や「つながるか…!?」への変化を調べる試験では、[補助関数](/e2e/debug.ts)の `forceNext` と `forceDetails` を使います。小役と目盛りはメニューから、それ以外はセーブを通して次のレバーに予約します。
メニューの動作を調べる試験では、`pressTile`、`pressScene`、`submitDetails` で実際に押します。

## 押し順ベルを揃えて検査する

押し順ベルは第1停止の目押しが合わないと1枚になります。
15枚にする試験では、[補助関数](/e2e/aim-reel.ts)の `followOrder(page)` でナビどおりに3本を止めます。
1本だけ狙うときは `aimReel(page, reel)` を使います。
役や7の色を選ぶときは、デバッグの「押し順ナビ・赤7」（`redBell`）と「押し順ナビ・青7」（`blueBell`）を予約します。

ナビのない通常時・CZ・STで中か右から止めると、[次のゲームの抽選が止まります](/docs/small-roles.md#ナビのないゲームでの停止順)。
続けて次のゲームを調べる試験では左から止めます。

## 時間切れの切り分け

特定の表示を待って失敗したら、その前の入力が受理されたか、短い表示を見逃していないかを調べます。
各操作は成功し、試験全体の時間を使い切る場合は、引き継ぐ状態の有無で分けます。

- [液晶の配置](/e2e/readout.spec.ts)は場面ごとに試験を分け、同じ画面で幅を変えます。
  初回表示前に `const seed = await addSaveInitScript(page, saveGame, state)` でセーブを渡し、
  `page.goto` の完了後に `await seed.dispose()` で解除します。登録を残すと再読込のたびに進行が上書きされます。
- [DUAL DRIVE の途中復旧](/e2e/legend.spec.ts)では、確定画面から上乗せ、合計の画面、次の払い出しまでを続けて確認します。
  固定の待ち時間を表示内容の確認に替え、長い試験だけ `test.slow()` で全体の時間を確保します。
- 起動が終わる前に引いたレバーでもゲームは進みますが、場面転換と見出しは出ません。
  [共通の fixture](/e2e/fixtures.ts) の `page.goto` と `page.reload` は、筐体が表示されるまで待ちます。起動中の画面を見る試験では `waitUntil: "commit"` を指定します。
  起動画面を最低限見せる時間と切り替わりの動きは、fixture が省きます。動きを確かめる試験では `test.use({ startupMotion: true })` を指定します。
  `context.newPage()` で開いたページは待たないので、`#startupLoading` が消えてから操作します。

## 既知の失敗

次の試験は変更と関係なく落ちます（2026-12-24、b03bd07 で確認）。
これらだけが落ちたときは、変更前のコミットで比べ直さなくてかまいません。直したらこの表から消します。

| 試験                         | ブラウザ              | 症状                                                          |
| ---------------------------- | --------------------- | ------------------------------------------------------------- |
| `light-guide-render.spec.ts` | macOS の手元の Chrome | 顔の線の量が 3.502 になり `toBeLessThan(3.5)` を外れる（3件） |
| `layout.spec.ts`             | macOS の手元の Chrome | メニューの2文字が同梱書体になく、端末の書体で描かれる（1件）  |

CI の Chrome では上の試験も通ります。

## 演出を撮って確かめる

見た目を確かめるだけなら `e2e/` に使い捨ての試験を置かず、[場面の撮影](/tools/scene-shot.ts)を使います。
手順を書いた TypeScript を作業場所の外に置き、`npm run shot -- <手順.ts> --out <出力先>` で実行します。
開発サーバーを空きポートで起動して Chrome で開き、撮った PNG のパスを出力します。
`--browser firefox` か `--browser webkit` を付けると、同じ場面をそのブラウザで撮って見比べられます。

```ts
export default async (t) => {
  await t.open({ random: 0.95, state: { since: 50 } }); // 乱数とセーブを指定して開く
  await t.forceDetails("cz", { game: "8", result: "now" }); // 次のレバーに予約
  await t.closeDebug();
  await t.lever();
  await t.stop("231");
  t.mark("question"); // --video のときだけ、この時刻のコマを動画から抜く
  await t.shot("question", t.page.locator("#suspense"));
  await t.cabinet("machine"); // 実機の上部を付けた筐体全体を、背景を透明にして撮る
};
```

CSS の閃光や白飛びは時計を止めると写らないため、`--video` で実時間の動画を録り、`mark` の時刻のコマを ffmpeg で抜きます。
`open({ clock: true })` を指定すると `t.page.clock` で時刻を進められます。

ST の画像表示と復元は[ライブの進行とギフト](/docs/at.md)、
単体 HTML や紹介動画の生成は[単体 HTML と紹介動画](/docs/standalone.md)を参照してください。
