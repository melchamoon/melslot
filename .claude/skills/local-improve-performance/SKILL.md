---
name: local-improve-performance
description: melslot のゲーム全体のパフォーマンスを再測定し、高画質と軽量（低画質）の両方でコマ落ちや操作時の停止を解消するときに使う。自動調整の画質変化も検証する。テストの実行時間や紹介動画の録画負荷は対象外。
---

# 高画質と軽量の両方でゲームの停止を減らす

[性能の計測](/docs/performance.md) と [テストと音源の準備](/docs/testing.md) を読み、リポジトリルートで実行する。
測定だけの指定がなければ、両画質で原因を特定し、修正、回帰確認、全場面の再測定まで進める。
片方が滑らかでも、もう片方の調査を続ける。

## 比較対象をそろえる

- 最新の main と作業ツリーの差分、基準 SHA、音源の版を確認する。手元の変更を Actions で測った扱いにしない。
- `npm run perf -- --list` と `node --test test/performance-coverage.test.ts` で対象を確認する。
  前回以降に変わった日常・会話・詳細条件・デバッグにない演出は別途照合する。
  固有の描画が漏れていたら [場面一覧](/tools/performance/scenes.ts) に追加し、写真で到達を確認する。
  第1停止で切れるなら `look` を調整する。
  追加前に測れなかった場面は既存場面と分けて報告する。
- 作業ごとに `tmp/` 配下に専用フォルダーを作る。
  以下の `out` は変更前後と試行ごとに新しい保存先にする。
  端末、画質、負荷、ブラウザ、CPU の減速倍率、計測コードの版を残す。手元の計測は重い処理と並行させない。

## 全場面を測る

変更前と修正後に次の両方をそれぞれ2回以上実施する。試行を混ぜず、同じ条件の範囲と代表値を比べる。

### 高画質の停止箇所を特定する

[Performance](/.github/workflows/performance.yml) は main 専用。macOS と Chrome の既定値で、場面指定を省いて全件を実行する。

```sh
mkdir -p tmp
out=$(mktemp -d tmp/perf-check.XXXXXX)
gh workflow run performance.yml --ref main -f recordings=true
gh run list --workflow performance.yml --event workflow_dispatch \
  --limit 10 --json databaseId,headSha,createdAt,status
```

起動時刻と SHA で自分の実行 ID を照合し、以下の `id` に設定する。

```sh
gh run watch "$id" --exit-status
gh run download "$id" --pattern 'performance-*' --dir "$out/actions"
npm run perf -- --merge "$out/actions"
```

全分割の結果、report.md の場面と失敗、写真を確認する。
割り当て待ちの打ち切りは `gh run rerun "$id" --failed` で再試行する。
判定方法を変えたら前後の記録を同じ版の `npm run perf -- --reanalyze "$out/actions"` で再集計する。

### 手元の Mac で両画質と自動調整を比べる

```sh
npm run perf:slow -- --phones mid,old --qualities high,light,auto \
  --loads steady --out "$out/steady"
npm run perf:slow -- --scenes linger --phones mid --qualities auto \
  --loads busy --costs "$out/steady" --out "$out/busy"
```

- [端末の定義](/tools/performance/device.ts) に沿い、まず mid の高画質と old の軽量を評価する。
  同じ端末の high と light も比較し、端末差と画質差を分ける。
  軽量で重い場面は entry でも調べる。
  発熱時は hot、省電力時は saver を追加する。
- live.md と live.json の場面・条件の組を一覧と突き合わせる。
  エラー、描画量不明、欠測を成功に含めず、原因を直して該当条件を再測定する。
  長時間になる場合は `--scenes` で分割し、保存先も分ける。
  描画変更後は古い costs を使わない。
- 平均55fps以上、最も遅い1秒で30fps以上、GPU による落ちが5%以下を60Hzでの目安にする。saver は上限30fps。auto は最高画質の割合、低下・復帰回数、負荷解消後の戻りと往復も確認する。高画質設定でも内部解像度が変わり得るので、画質低下による速度差を処理の改善に数えない。

## 各画質で原因を一つずつ直す

画質別に、繰り返し止まる場面、頻繁な操作、継続的なコマ落ちを優先する。起動・初回レバー、通常回転、各停止と精算、場面転換、演出中を分け、最長停止と区間ごとの内訳を読む。軽量の詳細は手元で対象を絞り、例えば次のように採る。

```sh
npm run perf -- --phone old --quality light --scenes startup,daily \
  --recordings --out "$out/light-trace"
```

- **両方で入力直後に止まる**ときは音声の初期化・展開、保存、DOM 更新、直後のスタイル計算とレイアウトを別々に測る。リールのセル再利用や前画面の取得順を確認する。処理を一時的に外しても差が揺れの範囲なら、その変更は採用しない。
- **高画質で GPU が遅い**ときは見出し・上乗せの描画面積、隠れた面、シェーダーの同期問い合わせ、初回準備を調べる。
  見出しは手元の Mac でも測る。
  ランナーの生の落ちコマ数や仮想 GPU の応答待ち時間を実機の値にしない。
- **軽量でも遅い**ときはランプの簡略化が実際に効くか、画面外の無限アニメーション、合成面積、終了後に残る粒や毎コマの処理を調べる。
  静止時は計測用の毎コマ処理が影響するため [筐体の試験](/e2e/cabinet-motion.spec.ts) も使う。
  合成量の前提が変われば [推定処理](/tools/performance/slow-gpu.ts) も合わせる。
- **突入時だけ止まる**ときは画像の展開、Worker や WebGL の生成・破棄を調べる。先読みや再利用を試したら、起動や次の操作に停止が移っていないか確かめる。

原因ごとに対象場面を両画質で再測定する。音の同期、入力・精算の順序、見た目、通常遊技・デバッグ・再読み込みを保つ。演出を削る、軽量に固定する、判定を緩めるだけで解消扱いにしない。

## 修正を確かめて報告する

- 関連する単体試験と、必要なブラウザ試験を `npm run e2e` 経由で実行する。再発を検出できる条件は試験に残す。
- 効果を再現できた修正を原因ごとにコミットし、[リポジトリのルール](/AGENTS.md) に従いまとめて push する。対象 SHA の CI を確認し、修正後の全場面計測を行う。別の変更が混じった場合は差分を調べ、条件をそろえ直す。悪化した場面も追跡する。
- 高画質・軽量それぞれで、再現する問題が解消したか、残る原因と改善の限界を実測で説明できるまで続ける。差が出ない変更は残さない。実機未確認、推定、欠測を明記する。
- 画質・端末・場面ごとに変更前後の fps、最長停止、CPU/GPU 別の落ち、原因と修正を示す。自動調整の挙動、悪化・未解消、対象 SHA、実行 URL、残した記録の場所と容量も報告する。不要な一時ファイルを片付ける。
