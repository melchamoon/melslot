# Git フックの設定

clone 後、リポジトリのルートでフックを有効にする。

```sh
ln -s ../../.githooks/reference-transaction .git/hooks/reference-transaction
ln -s ../../.githooks/pre-push .git/hooks/pre-push
```

`core.hooksPath` を設定している場合は、そのフックから `.git/hooks/` へ処理が委譲されることを確認する。

- `reference-transaction` は `main` 以外のローカルブランチの作成・更新と、
  `main` の削除・改名を拒否する。Git の files バックエンドでは
  `git branch -c` がこのフックを経由しないため、ブランチのコピーも運用ルールで禁止する。
- `pre-push` は `main` 以外のリモートブランチへの push を拒否する。
  送信する履歴の途中で追加して後から削除した音源や配布物も、拡張子と保管場所で検出する。
