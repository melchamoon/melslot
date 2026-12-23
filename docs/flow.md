# Google Flow で会話のあるアニメを作る

完走演出「屋上の花火」を例に、同じ画角で芝居をつなぎ、字幕と音に合わせて仕上げる手順をまとめます。
[完成映像](/public/assets/finale.mp4)は12.8秒です。11.21秒で「NEXT STAGE」が出て、12.8秒の最終フレームで二人の叫びを約1.4秒止めます。
その後、[ループ映像](#ループ映像を作る)へクロスフェードし、残りのフィナーレ中はループを流します。まず最終フレームで見せたい表情と構図を決めます。

## 先にゲームの時刻を決める

[字幕の開始時刻・効果音・停止処理](/src/movie.ts)、[話者・台詞・長さ](/src/dialogue.ts)、
[題字](/src/film-titles.ts)を照合します。生成時の秒数は目安です。
素材を見てから、ゲームの時計に合わせて映像の速さを区間ごとに調整します。

| 秒     | 台詞・表示                                     | 絵で伝える動き     |
| ------ | ---------------------------------------------- | ------------------ |
| 1.03   | めるちゃも「ナギ、あの曲さ……」                 | 右から声をかける   |
| 2.81   | ナギ「うん。もう、怖くない？」                 | 左のナギが答える   |
| 5.30   | 前半と後半を接続                               | 右が目を閉じて笑う |
| 5.61   | めるちゃも「ううん、終わってほしくなかった！」 | 両手でリズムを取る |
| 8.57   | ナギ「次のライブ、一曲目は？」                 | 視線を相手に戻す   |
| 10.035 | めるちゃも「せーのっ！」                       | 二人で息を合わせる |
| 10.88  | 二人「あの曲！！」                             | 二人で空を見上げる |
| 11.21  | NEXT STAGE                                     | 左右に金と赤の花火 |
| 12.80  | 映像の終端                                     | 火の粉が落ちる     |

## 一枚の絵を共有して前後をつなぐ

同じ場面の続きを作るときは、動きが小さい瞬間を選び、元の解像度で1コマをPNGに取り出します。
後半の開始画像に使い、前半を作り直すときは同じPNGを終了画像に指定します。
これで後半の演技を残したまま、前半の話者やタイミングを変えられます。

```text
試作2の最終コマ（join.png）
  ├─ 前半の終了画像 → 試作4（元の開始画像から join.png まで）
  └─ 後半の開始画像 → 試作3（join.png から花火の大輪まで）

完成版  0秒 ── 試作4 ── 5.30秒 ── 試作3 ── 12.80秒
```

- **試作1**では、右の口が開いたままになり、左の反応も小さくなりました。
  「呼びかける」に続けて「口を閉じる」「相手は黙って聞く」まで書きます。
- **試作2**では、空を見る、視線を戻す、二人で笑う、の順に動きを指定しました。
  表情は豊かになりましたが、ナギの字幕より先に笑い始めたため、最終コマだけを使いました。
- **試作3**で後半を先に作り、**試作4**で前半の発話を修正しました。
  生成順と再生順が異なるので、試作番号と採用区間を両方残します。

共有画像で固定できるのは姿勢や構図です。髪の揺れる向き、打ち上がる火の粉の速さ、光の減衰は引き継がれません。
接続前後をコマ送りして、目線、手すりの高さ、月の位置、明るさ、動く方向を確認します。
目や口が二重に見える場合は、接続位置をずらすか片側を再生成します。
今回は画角も場面も同じで、フェードを挟まず動きを続けました。
場面や画角を変える場合は[演出ルール](/AGENTS.md#演出ルール)に従い、移動やフラッシュなどでつなぎます。

## プロンプトで演技を伝える

最初に画風、固定する要素、カメラ、禁止する描き込みをまとめます。
各時間帯は**その素材の先頭を0秒**として書きます。話者は画面の左右と髪型で指定し、
台詞は日本語のまま入れます。息継ぎや相手の反応に時間を残します。
字幕や題字はアプリが表示するので、動画には描き込みません。

以下は映像生成時の指示です。後から字幕を「次のライブの一曲目」の会話に変更したため、
プロンプト内の台詞は上の表と異なります。それぞれを作業ディレクトリに保存します。
生成結果にはばらつきがあり、指示に書いた秒数や手の位置も実際の出力で確認します。

### 後半の指示（rooftop-03.txt）

```text
Continue this exact Japanese 2D cel anime shot of two bandmates at a rooftop
railing, celebrating after their last show. Locked camera. One continuous
take. Precise natural Japanese lip animation. Keep the two faces, hair
clips, headphones, costumes, hands at the rail and skyline consistent. Fine
wind in their hair. No on-screen text, subtitles, logos or music.
0–0.6s: The lime-haired drummer on the RIGHT opens her eyes, smiling at her
friend.
0.6–3.3s: ONLY the girl on the RIGHT speaks rhythmically in Japanese
「バス、バス、最後はシンバル！」 bouncing her shoulders twice to imitate the kick drum, then
lifting her chin on the cymbal crash as a bright golden firework blooms on
the left. She closes her mouth.
3.55–4.8s: ONLY her friend on the LEFT with dark bob hair leans in, asking
softly 「次は、どこまで行こうか？」 with a hopeful smile.
5.0–5.65s: The drummer on the RIGHT calls 「せーの！」. Both take a breath.
5.9–7.25s: BOTH lift their faces skyward together and joyfully shout in
unison 「もっと高く、もっと遠くへ！」 as a grand finale of wide gold and coral fireworks
fills the sky on both sides, warm highlights on their cheeks, hair
fluttering.
7.25–8s: They settle with beaming smiles, sparks cascading like willow
branches. Keep both in frame, arms resting on the rail.
```

### 前半の指示（rooftop-04.txt）

```text
A single locked-off two-shot. Japanese hand-drawn cel anime with precise
Japanese speaking mouth animation. Two musicians on a rooftop after the
show, their arms resting on the rail. No cuts, no zoom, preserve faces,
moon, skyline, jackets, hair accessories and headphones. Soft breeze moving
the tips of their hair. No words on screen, subtitles or music.
0–1s: A gold trail ascends in the left sky. Both are silent. The lime
twin-tailed girl on the RIGHT glances up with sparkling eyes.
1–2.5s: A bright golden firework opens to the left. Only the girl on the
RIGHT turns excitedly to her friend, saying 「ナギ、花火だよっ！」. She then closes her
mouth. The dark-haired girl listens silently.
2.7–4.9s: Only the navy bob-haired girl on the LEFT now speaks in Japanese
「あ、今の音、あの曲の最後みたい。」, her mouth clearly moving throughout the line, then
smiling warmly. A pink firework blooms and falls in fine trails behind them
to the right. The girl on the right silently closes her eyes and smiles, as
in the supplied end frame. Tender and playful acting, natural blinks. Keep
both hands still.
```

## CLI で素材を作る

[ffroliva/gflow-cli](https://github.com/ffroliva/gflow-cli) 0.120.0 と FFmpeg を使いました。
初回は `uv tool install gflow-cli`、`gflow auth login --browser chrome` の順で実行し、
専用ウィンドウで本人が Flow のプロジェクト一覧まで進みます。認証情報は作業フォルダにコピーしません。

花火の原画は差し替え前のコミットにあります。現在の[静止画](/public/assets/finale.jpg)はデバッグのサムネイル用です。
リポジトリのルートで次を実行し、以降はリポジトリ外の作業ディレクトリで進めます。
新しい原画が必要なら[Gemini での画像作成](/docs/gemini.md)を参照してください。

```sh
work=$(mktemp -d "$HOME/Movies/melslot-flow.XXXXXX") || exit 1
git show 9b8c8ba:public/assets/finale.jpg > "$work/start.jpg"
cd "$work"
gflow auth status
gflow credits user
gflow video i2v --help
```

元の試作2が手元にあれば `rooftop-02.mp4` として置きます。
別の素材なら、下のコマンドで実際に読めるコマ数を確認して、末尾なら総数から1を引きます。
試作2は24 fpsで120コマなので、0から数えて119番です。

```sh
ffprobe -v error -select_streams v:0 -count_frames \
  -show_entries stream=width,height,r_frame_rate,nb_read_frames rooftop-02.mp4
ffmpeg -v error -i rooftop-02.mp4 -vf 'select=eq(n\,119)' -frames:v 1 join.png
```

試作2がなければ、次の指示を `rooftop-02.txt` に保存して下の生成例で作れます。
その場合は新しい最終コマを使って前後をそろえ、後述の時刻も採り直します。

```text
Animate a shared moment of happiness between these two friends after their
concert. Japanese hand-drawn cel animation. One continuous shot, locked
camera. The main motion is CHARACTER ACTING. At first they look at each
other. The woman on the right lifts her chin, looks up with wide sparkling
eyes as a golden firework blossoms, then turns her gaze back to her friend
and CLOSES her mouth into a gentle smile by second 2. The dark blue
bob-haired woman on the left responds with a clear little nod, closes both
eyes into happy arcs and smiles broadly at second 3. The two lean slightly
toward each other in a shared silent laugh, shoulders lifting and dropping,
then reopen their eyes and settle into closed-mouth smiles. A breeze lifts
the pink ends of the twin tails and ruffles the bob. A second pink firework
showers fine glitter at the right, casting a rosy rim light on their hair.
Keep the moon and skyline still, forearms resting on railing, costumes,
faces, hairpins and headphones exactly on model. No cuts or zooms. No
dialogue, music, lettering or subtitles.
```

### 生成とクレジットの確認

以下の生成コマンドは実際にクレジットを消費します。Flow のプロジェクトURL末尾のIDを
環境変数 `PROJECT` に設定します。各回の前に利用可能なプラン内残高と見積もりを確認し、
追加購入やプラン変更は行いません。`--max-credits` は1回の上限です。
失敗やタイムアウト時は、再送前にプロジェクトの生成履歴と残高を確認します。

```sh
export GFLOW_CLI_TRANSPORT=ui_automation
generate_clip() {
  local name="$1" seconds="$2" cap="$3"
  shift 3
  test -s "$name.txt" && test ! -e "$name.mp4" || return 1
  gflow video i2v --project "${PROJECT:?Flow のプロジェクト ID を指定}" \
    --model omni-1.2-flash --aspect 16:9 --resolution 720p --count 1 \
    --duration "$seconds" --max-credits "$cap" --out-file "$name.mp4" \
    "$@" "$(cat "$name.txt")"
}

# 試作2がない場合のみ実行し、上の抽出手順で join.png を作る
# generate_clip rooftop-02 5 15 start.jpg

generate_clip rooftop-03 8 24 join.png
gflow credits user
generate_clip rooftop-04 5 15 --end-frame join.png start.jpg
gflow credits user
```

花火では5秒を3本、8秒を1本生成し、合計69クレジットを使いました。
これは制作時の実績です。次回の料金や対応する秒数は生成前に確認します。

## 字幕に合わせて仕上げる

素材を等速でつなぐと13秒です。5.30秒までを前半の159コマ、残りを後半の225コマにします。
下の `emit` の各組は（完成版の秒数、生成素材の秒数）です。
例えば完成版の11.21秒には、試作3の6.39秒付近で二人が上を向き、左右の花火が開くようにしました。
前後の指定点の間は時刻を直線的に割り振り、最も近い入力コマを選びます。
発話の交代と見せ場を合わせる方法で、音素ごとのリップシンクまでは行っていません。

次は採用素材専用の再編集例です。上の `ffprobe` で試作4は120コマ、試作3は192コマ、
どちらも1280×720・24 fpsであることを確認します。
空の出力先で `assemble.py` として保存し、`python3 assemble.py` を実行します。
音声はゲーム側で鳴らすため、生成した音声は取り除きます。

```python
import subprocess as sp
from bisect import bisect_right

frame_size = 1280 * 720 * 3 // 2  # yuv420p
encoder = sp.Popen(
    ("ffmpeg -v error -n -f rawvideo -pix_fmt yuv420p -s 1280x720 -r 30 "
     "-i - -an -vf scale=960:540:flags=lanczos:out_color_matrix=bt709 "
     "-colorspace bt709 -color_primaries bt709 -color_trc bt709 "
     "-c:v libx264 -preset slow -crf 18 -movflags +faststart finale.mp4").split(),
    stdin=sp.PIPE,
)


def emit(name, points, first, stop):
    raw = sp.check_output([
        "ffmpeg", "-v", "error", "-i", name, "-an",
        "-pix_fmt", "yuv420p", "-f", "rawvideo", "-"
    ])
    times = [p[0] for p in points]
    for i in range(first, stop):
        t = i / 30
        j = bisect_right(times, t)
        a, b = points[j - 1]
        c, d = points[j]
        source = b + (d - b) * (t - a) / (c - a)
        k = min(len(raw) // frame_size - 1, round(24 * source))
        encoder.stdin.write(raw[k * frame_size:(k + 1) * frame_size])


emit("rooftop-04.mp4", [
    (0, 0), (1.03, 1.28), (2.54, 2.49), (2.81, 2.67), (5.30, 5)
], 0, 159)
emit("rooftop-03.mp4", [
    (5.30, 0), (5.61, 0.49), (8.34, 2.89), (8.57, 3.47), (9.81, 4.98),
    (10.035, 5.2), (10.68, 5.78), (10.88, 6.04), (11.21, 6.39),
    (12.2, 7.4), (12.8, 8)
], 159, 384)
encoder.stdin.close()
if encoder.wait():
    raise RuntimeError("動画の書き出しに失敗しました")
```

30 fps・384コマの最終コマは、開始時刻が約12.77秒の383番です。
ゲームは動画を終端まで再生し、このコマで約1.4秒止めるので、表情が崩れていないか確認します。
デバッグのサムネイルに使う静止画も、このコマから取り出します。

```sh
ffmpeg -v error -ss 12.766 -i finale.mp4 -frames:v 1 -q:v 2 hold.jpg
ffprobe -v error -show_entries \
  stream=codec_name,width,height,r_frame_rate,nb_frames,duration finale.mp4
ffmpeg -v error -i finale.mp4 -vf 'fps=2,scale=256:-2,tile=5x6' -frames:v 1 overview.jpg
ffmpeg -v error -i finale.mp4 \
  -vf 'select=between(n\,155\,162),scale=320:-2,tile=4x2' -frames:v 1 seam.jpg
```

## 全案を見せてから組み込む

- **素材の記録**。生成順に番号を振り、元動画、指示文、開始・終了画像、設定、消費量をリポジトリ外に残します。
  再生成しても前のファイルは上書きしません。
- **HTMLレポート**。冒頭に完成版を置き、接続点と停止位置へ移動できるようにします。
  全試作を没案も含めて埋め込み、採否と理由、使ったコマ、指示文を添えます。
  同尺の案には同時再生、コマ送り、低速再生が便利です。ゲームの非公開音源は入れません。
  組み込み前に既定のブラウザで開いて共有します。
- **映像の検品**。一覧で話者と構図、接続前後8コマで動きの連続性、等速で芝居の間を確認します。
  完成ファイルはH.264・960×540・30 fps・384コマ・12.8秒で音声ストリームなしです。
- **差し替え**。完成MP4を [public/assets/finale.mp4](/public/assets/finale.mp4)、
  `hold.jpg` を [public/assets/finale.jpg](/public/assets/finale.jpg) として一緒に更新します。
  [再生処理](/src/movie.ts)が動画を、[デバッグのサムネイル](/src/debug/view.ts)が静止画を参照します。
- **動作確認**。単体テストは
  `node --test test/film-titles.test.ts test/finale.test.ts` です。
  CIの[完走テスト](/e2e/finale.spec.ts)で予約から通常遊技への移行、離席、題字の保持、再読み込みを、
  [試写テスト](/e2e/film-titles.spec.ts)で字幕の位置と題字の時刻を確認します。
  [ブラウザテストの選び方](/docs/testing.md)と[遊び方](/docs/game.md)も参照してください。

## ループ映像を作る

場面の後ろで流し続ける映像は、同じ画像を開始画像と終了画像の両方に指定して生成します。
最初と最後のコマがほぼ同じになり、つなぎ目で絵が飛びません。
例：完走後の[ループ映像](/public/assets/finale-loop.mp4)は、[再生処理](/src/background-video.ts)で無音のまま繰り返します。

- **顔を見せない指示は破られやすい**。「真後ろ向き」と書いても、会話の芝居で横を向くことがあります。
  頭は正面に固定し、うなずきや肩の動きで芝居をさせるように書き、生成後に顔が出ていないかコマを並べて確認します。
- **両端の止まりかけを除く**。終了画像に向かう末尾と開始直後は動きが減速し、そのままループすると境目で一瞬止まって見えます。
  隣り合うコマの PSNR で動きの量を測り、先頭のコマとほぼ同じになった末尾は削ります。
  減速している区間はコマを間引いて速め、境目の前後で動きの量をそろえます。
- **フレームレートは生成時のまま**。24 fps を 30 fps に変換するとコマが重複し、花火のような細かい動きが不均一になります。
- **再読み込みで切り替えを再生し直さない**。先頭コマを静止画として背景に置き、映像が読めるまでの間もループと同じ絵を見せます。
- **カメラは固定のまま**。素材自体が固定カメラなので、ゲーム側の背景のパンやスポットライトを重ねません。

コマ間の動きの量と、末尾が先頭にどれだけ近いかを測るコマンドの例です。`N` は比べる末尾のコマ番号です。

```sh
ffmpeg -v error -i loop.mp4 -filter_complex \
  "[0:v]split[a][b];[b]trim=start_frame=1,setpts=PTS-STARTPTS[c];[a][c]psnr=stats_file=diff.txt" -f null -
ffmpeg -i loop.mp4 -i loop.mp4 -filter_complex \
  "[0:v]select=eq(n\,N)[a];[1:v]select=eq(n\,0)[b];[a][b]psnr" -f null - 2>&1 | grep PSNR
```

間引きと書き出しの例です。完走後のループでは、末尾の止まった区間を削り、先頭と末尾の遅い区間を2倍速にしました。
区切りのコマ番号は、上の測定結果を見て素材ごとに決めます。

```sh
ffmpeg -v error -i loop.mp4 -an \
  -vf "select='(lt(n\,12)*not(mod(n\,2)))+(gte(n\,12)*lt(n\,156))+(gte(n\,156)*lt(n\,172)*not(mod(n\,2)))',setpts=N/24/TB,scale=960:540:flags=lanczos:out_color_matrix=bt709" \
  -r 24 -colorspace bt709 -color_primaries bt709 -color_trc iec61966-2-1 \
  -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -movflags +faststart out.mp4
ffmpeg -v error -i out.mp4 -frames:v 1 -q:v 3 out.jpg
```

### 静止画を動かして作る

夜の公園の[ループ映像](/public/assets/night-park-loop.mp4)は、[背景の静止画](/public/assets/night-park.jpg)を変形して作りました。
同じ絵を Google Flow に渡した生成は、2回とも `PUBLIC_ERROR_MINOR` で拒否されました。

1. 閉じた目や口などの表情差分と、髪と小物を消した下地を Gemini で生成し、元の絵に位置を合わせます。
2. 目と口を差分に差し替え、頭・肩・髪・葉を少しずつ変形して動かします。
3. どの揺れも映像の長さの中で整数回にし、先頭のコマで元の絵に戻します。

- **首の長さを変えない**。頭だけを上下に動かすと、首が伸び縮みして見えます。
  頭と肩を同じ量だけ動かし、首をかしげる回転の中心は顔の真下に置きます。
- **静止画と色をそろえる**。書き出しの `-color_trc` は `iec61966-2-1` にします。
  `bt709` では Chrome が静止画より明るく表示し、映像に替わる瞬間に明るさが変わります。
