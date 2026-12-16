# オフライン版と紹介動画

ゲームを単体 HTML にするには `npm run portable`、紹介動画を作るには
`make introduction-movie` を実行します。

## ゲームだけを作る

Git の管理ファイルと Node.js 24 があれば、リポジトリのルートで次の手順を実行できます。

1. `npm ci` で依存関係を入れます。
2. `npm run portable` で `standalone/melslot.html` を作ります。
3. できた HTML をブラウザで直接開きます。

Web 配信用には `npm run build:production` で `dist/` を作れます。
`npm run build` は開発用の `dist-local/` も作ります。
いずれも録画や映像編集は行いません。

画像や動画は `public/`、遊技中の音は [非公開リポジトリから復元した音源パック](/docs/testing.md#非公開音源の準備)を使います。
単体 HTML にはボーナスの 5 曲も別々のパックとして組み込まれます。曲ごとの対応はメニューの「著作権・クレジット」で確認できます。
画像の再生成や原本のダウンロードは不要です。
`assets/source/` の[音源原本](/assets/source/README.md)を使うのは曲や効果音を再パックするときだけです。
[ボーナス曲を更新したとき](/docs/balance.md#ボーナス曲を更新するとき)は、再パック後に単体 HTML も作り直します。

## 紹介動画を作る

Node.js 24、H.264（libx264）と AAC が使える `ffmpeg`、`ffprobe`、Chrome を用意します。
Chrome の代わりに `npx playwright install chromium` で導入した Chromium も使えます。
ブラウザの実行ファイルを指定する場合は `CHROME_PATH` を使います。
[非公開音源](/docs/testing.md#非公開音源の準備)を復元してから、リポジトリのルートで実行します。

```sh
make introduction-movie
```

`standalone/introduction.mp4` に、ゲーム音付きの約30秒の縦長動画を出力します。
通常時の「あ、髪に挟んでた！」、楽曲チャレンジの3G成功、セッションの赤フリーズと当選、
ダブルボーナス突入後の押し順ナビ3G、ライブRUSH突入、SKY BONUSの＋300枚、
LIVE JUDGEからDUAL DRIVEに入る暗転までを順に収録します。

コマンドを実行するたびに一時ディレクトリに開発版をビルドし、分離したブラウザで
[収録台本](/tools/introduction/scenes.ts)に沿ってゲームの画面とゲーム音を収録します。
フリーズや7揃いなどの待ち時間を部分的に詰め、指定の場面を確認してから、
1008 × 1792 ピクセル、30 fps の MP4 を入れ替えます。
動画は Git・Vercel の対象外です。

## 単体 HTML の再読み込みで初期画面に戻るとき

Chrome で単体 HTML（`file:`）を再読み込みした後、ゲーム以外の検査用キーも一時的に読めない例がありました。
まず `addInitScript` から保存領域へのアクセスを外して切り分けます。

1. [消音設定](/e2e/fixtures.ts)を使った新しいブラウザコンテキストで単体 HTML を直接開きます。
   初期化スクリプトでは保存領域に触れず、テスト用のセーブも注入しません。
2. 読み込み完了後にレバーと 3 回の停止で 1G 遊び、払出表示が落ち着くのを待ちます。
   検査用の別キーを `localStorage` に一度だけ書き込みます。
3. 同じタブで `await page.reload()` の前後に[通常と予備の保存値](/docs/game.md#セーブと引き継ぎ)、
   検査用キー、画面の総回転数と所持メダルを比べます。

検査用キーも消えていれば、遊技や設定変更で上書きする前にもう一度読み込みます。
保存値が残っていて表示だけが戻る場合は[復元処理](/src/main.ts)を調べます。
