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
演出を追加したら、その演出が1ゲーム目から始まる場面を加えてください。
