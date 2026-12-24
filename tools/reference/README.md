# 過去の作業で使ったプログラム

以前の作業で書いたプログラムを、参考資料として残したものです。
ゲームやビルドからは使いません。

同じ作業をするときに、このとおりに使う必要はありません。
必要な部分だけを写す、数値や構成を変える、別の方法で一から作る、のどれでも構いません。
作例の音色や数値は、当時の場面に合わせて決めた一例です。

## 効果音と曲

| ファイル                                                      | 内容                                                                     |
| ------------------------------------------------------------- | ------------------------------------------------------------------------ |
| [engine.py](/tools/reference/sound/engine.py)                 | 発振、フィルター、残響、圧縮、仕上げ                                     |
| [parts.py](/tools/reference/sound/parts.py)                   | 打撃、弦、シンバル、上昇音などの部品                                     |
| [recipes.py](/tools/reference/sound/recipes.py)               | 役割ごとの作例                                                           |
| [targets.py](/tools/reference/sound/targets.py)               | 作例で使った、役割ごとの帯域比                                           |
| [stops.py](/tools/reference/sound/stops.py)                   | 短い停止音の作例                                                         |
| [crossing.py](/tools/reference/sound/crossing.py)             | [すれ違って遠ざかる音](/docs/sound-design.md#すれ違って遠ざかる音)の作例 |
| [lib.py](/tools/reference/sound/lib.py)                       | 音声の読み書き、ラウドネス、スペクトログラム                             |
| [thick.py](/tools/reference/sound/thick.py)                   | [厚み](/docs/sound-design.md#厚みの条件)の測定                           |
| [hear.py](/tools/reference/sound/hear.py)                     | 鋭さ、小さなスピーカーでの聞こえ方、BGM に対する聞こえ方の測定           |
| [ridge.py](/tools/reference/sound/ridge.py)                   | 短い音の音程の動きの測定と描画                                           |
| [loop.py](/tools/reference/sound/loop.py)                     | 曲から、繰り返して流す区間を切り出す                                     |
| [replace-sample.ts](/tools/reference/sound/replace-sample.ts) | `assets/cabinet.sfx` の一部の音だけを差し替える                          |

Python のプログラムは FFmpeg が入った環境で、リポジトリのルートから次のように動かしました。

```sh
uv run --no-project --with numpy --with scipy --with numba --with pillow \
  --with soundfile --with pyloudnorm \
  python tools/reference/sound/recipes.py tmp/<作業名> lever_a
```

## 絵

| ファイル                              | 内容                       |
| ------------------------------------- | -------------------------- |
| [key.py](/tools/reference/art/key.py) | 単色の背景から絵を切り抜く |

numpy と pillow を使います。
