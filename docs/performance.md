# 性能の計測

3世代前のミドルレンジのスマートフォンを想定し、「高画質」の設定で場面ごとのコマ落ちと原因を調べます。
計測は GitHub Actions の macOS ランナーで行います。Linux のランナーには GPU がなく、[立体の見出し](/docs/titles.md)が描かれません。
手元の Mac は、ほかの作業の負荷で値が大きく変わるので、道具の動作確認だけに使います。

```sh
gh workflow run performance.yml --ref main
gh workflow run performance.yml --ref main -f scenes=sky,drive -f recordings=true
```

結果は実行のページの概要に出ます。成果物には数値（`result-*.json`）と画面の写真が7日間残ります。
`recordings=true` を付けると記録も残り、判定や集計を変えたときに計測し直さず集計できます。

```sh
gh run download <ID> --dir tmp/performance
npm run perf -- --reanalyze tmp/performance
```

場面は [scenes.ts](/tools/performance/scenes.ts) にあり、`npm run perf -- --list` で一覧を出せます。

## 演出を追加したとき

デバッグメニューに演出を加えると、[単体試験](/test/performance-coverage.test.ts)が計測の漏れとして知らせ、CI の `check` が失敗します。
次のどちらかで解消します。

- 場面を足す：[scenes.ts](/tools/performance/scenes.ts) に、その演出が最初のレバーで始まる場面を1件加えます。どの演出を測るかは場面の予約から読み取るので、ほかの登録は要りません。
- 代わりの場面を書く：ほかの場面と負荷が変わらないなら、[coverage.ts](/tools/performance/coverage.ts) の `substitutes` に、代わりになる場面と、何が違うだけなのかを書きます。新しい描画処理・素材・粒の量があるものは場面を足します。

照合するのは、デバッグメニューの演出の一覧（[catalog.ts](/src/debug/catalog.ts)）と、上乗せの結果（[stages.ts](/src/debug/stages.ts)）です。
次の変更は漏れとして出ないので、自分で場面を見直します。

- 既存の演出の中身や詳細条件の選択肢だけを変えたとき
- 日常の場所、会話、試写だけに加えたとき
- デバッグメニューに載せていない演出

この試験は漏れを見つけるだけで、重さは測りません。場面を足したら `-f scenes=<ID>` で計測します。

## 値の読み方

- CPU の時間は、ランナーを想定端末と同じ点数まで遅くして測ります。レイアウトや JavaScript の停止は、直す箇所を選ぶ根拠に使えます。
- GPU の時間は、基準の描画にかかる時間から端末の時間に直した推定です。実機とは2倍ほど違うことがあるので、場面どうしの比較と、変更前後の比較に使います。
- 「GPU の応答待ち」と「Web Worker の終了」は、ランナーの仮想 GPU では実物の GPU よりずっと長く出ます。起きる場所の手がかりにとどめ、長さは実機で確かめます。
- 同じ場面でも実行のたびに GPU の値は1.5倍ほど変わります。改善を確かめるときは、変更の前後をそれぞれ2回以上測ります。
- ランナーの画面の更新は不規則なので、記録に残る「落としたコマ」は使わず、1コマにかかる処理の時間からコマ落ちを見積もります。
- 端末の発熱による減速、メモリの不足、端末固有のドライバの問題は分かりません。最後は実機で確かめます。
- macOS ランナーは空きが少なく、15分ほど割り当てられないと計測が打ち切られます。打ち切られたら `gh run rerun <ID> --failed` でやり直します。
