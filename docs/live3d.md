# ボーナス3Dライブ映像の作り直し

ボーナス中の3Dライブ（`stage-drum`・`stage-guitar`・`stage-duo`）の映像、待機画、ポスターは
[tools/live3d](/tools/live3d/render.py) のスクリプトから作ります。
人物、楽器、照明、動きは `tools/live3d/stage/` の Python モジュールに書きます。`.blend` はコミットしません。

人物・衣装・楽器を変更するときは、[作画設定集](/docs/visual-guide.md)と[基本ヴィジュアル](/docs/mel-nagi-reference.jpg)を参照してください。

## 必要なもの

- Blender 5.3 以降。環境変数 `BLENDER`、PATH 上の `blender`、`/Applications/Blender.app` の順に探します。
- libx264 を使える `ffmpeg` と、`cwebp`（Homebrew の `webp`）。

## 作り直す

リポジトリのルートで実行します。角度ごとにシーンを作り直し、全コマを描画してから、
`public/assets/stage-*.mp4`、`public/assets/stage-*.webp`、`public/posters/stage-*.jpg` を上書きします。
手元の Mac では 3 角度で約 25 分かかりました。

```sh
python3 tools/live3d/render.py drum guitar duo
```

シーンを作るたびに画素がわずかに変わるため、ソースを変えずに実行しても 9 つの素材のバイト列は変わります。
作ったシーンは `tools/live3d/scenes/`、連番 PNG は `tools/live3d/frames/` に残ります。どちらも Git の対象外です。
シーンだけを作り直して Blender で開くときは、次のように実行します。

```sh
blender --background --factory-startup --disable-autoexec --offline-mode -noaudio \
  --python-exit-code 1 --python tools/live3d/bake.py -- drum
```

## 変更するときの注意

- ゲームは各映像の 4 秒を 120 BPM の 8 拍として、ボーナス曲の拍に合わせます（[stage-film.ts](/src/stage-film.ts)）。
  30 fps・120 コマの長さと、8 拍で一巡する動きを保ってください。
- 映像を差し替えたら `node --test test/debug-film-sound.test.ts` を実行します。
- 楽器と衣装の色は専用の材質で持ちます。`cast3d.py` の共有色を変えると、舞台のメーターや照明の飾りまで変わります。
- メルの左手はスネアとハイハットの振りかぶりで左の鎖骨の前を通ります。ヘッドホンの左の耳当ては肩の上に置き、手・スティック・うなずく頭と全コマで重ならないようにしています。
