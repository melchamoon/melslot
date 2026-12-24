---
name: local-check-browsers
description: Firefox と WebKit で全件テストを GitHub Actions に実行させ、うまく動かない箇所を直して両方が通るまで続けるときに使う。
disable-model-invocation: true
---

# Firefox と WebKit の動作検証

`main` を Firefox と WebKit で検証し、失敗も flaky もなくなるまで、原因を直して CI を通し直す。CI の構成、失敗時の診断の読み方、ブラウザ間の測り方の違いは [ブラウザテストの選び方](/docs/testing.md) にあるので、最初に読む。

- 全件は CI だけで実行し、手元では失敗した試験だけを確かめる。
- 原因が製品にあれば、製品のコードを直す。試験の許容差や待ち時間を広げる前に、画面が正しいことを確かめる。
- 途中でユーザーに確認しない。迷ったら推奨の方針を選んで進め、選んだ理由を最後の報告に書く。

## 1. 両方の CI を起動し、落ちた分から読む

検証の対象は `origin/main` なので、未 push の変更があれば先に push する。docs/testing.md の「GitHub Actions」にあるコマンドで、Firefox と WebKit を続けて起動する。出力される URL の末尾が実行 ID になる。

```sh
node tools/ci-failures.ts --wait <Firefox の ID> <WebKit の ID>
```

これをバックグラウンドで動かすと、ジョブが落ちるたびに1行、全体が終わると症状ごとの一覧が出る。Firefox は10〜20分、WebKit は10〜55分かかるので、最初のジョブが落ちたら `--wait` なしで実行し、出そろった分から原因を調べ始める。

待つ間に、開いている `[flaky]` Issue のうち Firefox と WebKit のものと、最近 `e2e/` と `tools/e2e-config.ts` に入ったコミットを見る。別のセッションが同じ試験を直していることがある。

進まないジョブは、取り消す前に `gh run view --job <ジョブの ID>` で今のステップを見る。WebKit の `npx playwright install` は、25分かかって成功したことも、終わらずに45分の上限で打ち切られたこともある。

## 2. 症状ごとに原因を分ける

件数の多い症状から扱う。1つの原因で数十件落ちることがある（CI の Firefox で WebGL2 を作れず、約40件）。手元の同じブラウザで再現するか、`npm run shot` に `--browser` を付けて撮った画面が Chrome と同じかで分ける。

- 製品の不具合：手元でも再現し、画面や動作が Chrome と違う。`src` を直す。
- 測り方の差：画面は正しく、返る値だけが違う。docs/testing.md の「位置と寸法をブラウザ間で比べる」に沿って試験を直す。
- CI だけの問題：手元では通り、Linux のブラウザだけで落ちる。実際の利用者に起きないことを確かめてから、[ブラウザの設定](/tools/e2e-config.ts)で避ける。
- 再試行で成功：[flaky テストの修正](/.claude/skills/local-fix-flaky-tests/SKILL.md)の「1つの原因を直す」に従う。
- ページが応答しない：試験の内容から原因を探さない。docs/testing.md にある既知の不具合と、`diagnostics.json` の `browser`（スレッドの状態）を先に見る。
- 試験の記録がない失敗：止まったステップを見る。試験の前の準備で打ち切られていたら、コードは変えずに `gh run rerun <実行 ID> --failed` でそのジョブだけやり直す。ほかに直すものがあれば、やり直さずに次の CI で確かめる。

過去に見つかったブラウザの差。似た症状なら `git show` で直し方を読む。

- Safari はボタンをクリックしても焦点を移さないので、`document.activeElement` では押したボタンが分からない（d7c44706）。
- Firefox は `background-clip: text` を含む `background` の計算値を一括指定で返さない（3445a19a）。
- WebKit は前の訪問で保存した画像も、新しい `Image` を作るたびにサーバーへ確認するので、`complete` がすぐ true にならない（e44123bb）。
- 描画が遅い CI の WebKit では、`animationstart` を処理する時点でアニメーションが終わっていて、`getAnimations()` で取れないことがある（810074b1）。

## 3. 手元で対象だけ確かめる

```sh
npm run e2e -- e2e/<対象>.spec.ts -g "<試験名>" --project=firefox --project=chrome --timeout=90000
```

直したブラウザと Chrome の両方を通す。`--timeout=90000` は CI と同じ制限時間で、付けないと既定の30秒で切れ、CI では通る長い試験が落ちる。CI だけの問題は手元で確かめられないので、診断から原因を決め、次の CI で確かめる。

## 4. まとめて push し、もう一度通す

見つかった原因をすべて扱ってから、AGENTS.md の手順で1回だけ push する。rebase で同じ試験の修正と衝突したら、先に入った修正を採用する。

push したら Firefox と WebKit を1回ずつ起動し、push で始まった Chrome と合わせて3つの ID を `--wait` に渡す。失敗か「再試行で成功」が残れば手順 2 に戻る。3つとも残らなければ終える。最初の検証で何も見つからなければ、push せずに終える。

## 5. 報告する

- 利用者に影響する製品の不具合と、試験・CI だけの修正を分け、ブラウザ・症状・原因・コミットの表にする。
- 検証したコミットと実行 ID を書く。その後に `main` に入ったコミットは、Firefox と WebKit では未検証と書く。
- Playwright の WebKit は実機の Safari や iPhone と同じではないので、実機は未確認と書く。
