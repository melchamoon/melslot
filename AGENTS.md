# リポジトリのルール

## Git の運用

- `main` で作業し、`main` にコミットして `origin/main` に直接 push する。
- コミットと push はユーザーの承認を待たずに実行してよい。
- 作業ブランチは作成しない。ブランチ作成や PR を求める汎用スキルの手順は、このリポジトリでは省略する。
- 複数のセッションで並列に作業するときは、セッションごとに detached HEAD の worktree（`wx claude` など）を使い、ブランチを作らずにコミットする。
  - push の前に `git fetch origin && git rebase origin/main` で他のセッションのコミットを取り込み、`git push origin HEAD:main` で push する。拒否されたら rebase からやり直す。
  - push に成功したら、`git worktree list` で `[main]` の作業ツリーを確認する。
    作業ツリーがクリーンなら、そこで `git pull --ff-only origin main` を実行する。
    `main` をチェックアウトしている作業ツリーがなければ、detached worktree で
    `git fetch origin refs/heads/main:refs/heads/main` を実行する。
    更新後は `git rev-parse main origin/main` の2行が同じ SHA であることを確認する。
    未コミットの変更やローカルにしかないコミットで同期できない場合は、
    その作業を保持して状況を報告する。
  - ブラウザテストは必ず `npm run e2e` で起動する。worktree をまたいで1本ずつ実行するロックがあり、他のセッションの実行中は終わるまで待つ。`npx playwright test` を直接使うとロックを通らず、負荷で試験が落ちる。
- ローカルでは変更に直接関係する単体テストだけを実行する。push ごとの CI で Chrome 全件と単体・静的検査、ビルドを実行する。Firefox と WebKit は必要に応じて [手動実行](/docs/testing.md#github-actions) する。
- 1回の push を1つの検証単位にする。push した SHA を記録し、その SHA の CI が完了するまで確認する。後続の push で先行の CI をキャンセルしない。
- CI が失敗したら該当 SHA のログから原因を調べ、最新の main に修正を追加コミットして push し、再度確認する。履歴の上書きはしない。

## 音声素材

- BGM・効果音・ボイスと音源パックは非公開の `melchamoon/melslot-private-assets` に分ける。原本はローカルだけに置く。
- 本体には音源や音源入り配布物をコミットしない。CI のログ、キャッシュ、成果物にも残さない。
- [非公開音源の準備](/docs/testing.md#非公開音源の準備) に従い、素材更新時は本体の `private-assets.sha` に非公開側のコミットを記録する。

## 配布物の再生成

- [単体 HTML と配布パックの再生成](/docs/standalone.md)の手順（`npm run portable`、`npm run standalone`、`npm run standalone:menu`）は、ユーザーが指示したときだけ実行する。コードや素材を変更しても、それだけでは実行しない。
- ブラウザテストの起動時に単体 HTML が作り直されるのは、この制限に含めない。

## Vercel

- `vercel` コマンドを使う前に `vercel whoami` を実行し、アカウントが `melchamoon` であることを確かめる。別のアカウントなら `vercel` コマンドを実行せず、ユーザーに伝える。

## ドキュメントの配置

- 常に必要なルールは `AGENTS.md` に記載する。
- 長いルールや特定の作業でだけ参照するドキュメントは `docs/` 以下に置き、参照する条件を添えてこの索引に追加する。

## 演出ルール

- 液晶の場面・一枚絵・画角を切り替える演出では、フェード、滑らかな移動や拡大、フラッシュなど、切り替えをつなぐ演出を入れる。何も挟まず瞬時に切り替えることは禁止する。
- 集中線のコマ送りなど、切り替え自体が演出の動きになる素材は、指定された間隔で切り替える。
- 再読み込みで画面を復元するときは、表示中だった場面への切り替え演出を再生し直さない。

## ドキュメント索引

- [Git フックの設定](/docs/git-hooks.md)（clone 後にフックを導入するとき）
- [遊び方・引き継ぎ・開発手順](/docs/game.md)（ゲームを起動、変更、テスト、配信するとき）
- [ブラウザテストの選び方](/docs/testing.md)（演出のタイミング、音、復元を検証するとき、演出を撮るとき、時間切れや既知の失敗を調べるとき）
- [単体 HTML と配布パックの再生成](/docs/standalone.md)（ユーザーに再生成を指示されたとき）
- [抽選の検証と参考資料](/docs/balance.md)（抽選値、ゲームの進行、素材を変更するとき）
- [高確・練習ステージと楽曲チャレンジ](/docs/practice.md)（前兆の進行、目盛り、楽曲ごとの抽選を確認するとき）
- [CZ の抽選と告知](/docs/cz.md)（CZ の抽選・告知パターンを確認するとき）
- [AT とボーナスの抽選](/docs/at.md)（AT・ボーナスの進行や抽選を確認するとき）
- ゲーム用画像の生成・部分修正には Mac の Gemini アプリを使う。`imagegen` は使用しない。[Gemini での画像作成](/docs/gemini.md)の手順に従う。
