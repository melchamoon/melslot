# ゲーム用の画像を作るとき

**agy で新しい画像を生成するときや、同じ用途の画像でも全体を作り直すときは、必ず新しい CLI セッションで生成する。**
同じセッションでは前に生成した画像の構図やポーズ、画風、色使いの影響を受けやすい。
別の場面や用途の絵、構図・画風から見直す絵は、必要な参照画像を新しいセッションに渡し直す。

画像生成・部分修正には Antigravity CLI（`agy`）を優先する。画像生成の利用上限に達していることを実行ログで確認した場合や、確認済みの利用上限が解除されていない場合は、Gemini API を直接使う。`agy` が未認証または認証エラーの場合は作業を中断し、ユーザーに `agy login` での認証を依頼する。認証状態を再確認してから再開する。

## CLI で生成する

Google 公式の Antigravity CLI（`agy`）を Google AI Pro 契約の個人 Google アカウントで使う。組み込みの画像生成ツール `generate_image` を利用する。画像生成には API キーの設定が不要。

1. 作業開始時に `agy login --status` で OAuth 認証の状態を確認する。ログイン状態は期限切れになることがある。未認証や生成中の認証エラーが発生した場合は作業を中断し、ユーザーに `agy login` での再認証を依頼する。認証完了後、状態を再確認してから再開する。別の画像生成手段や認証手段への切り替えは禁止する。
2. `agy models` で利用可能なモデルを確認する。指示を処理するモデルには Gemini 4 Neon（High）を使う。画像の生成には組み込みの画像生成モデルが使われる。
3. 以下のように `agy -p` で指示を送信する。参照画像がある場合は実ファイルの絶対パスを列挙し、`generate_image` の `ImagePaths` に渡すよう明記する。新規生成では以前のセッションを継続するオプションを付けない。
4. 実行の完了を待ち、出力された画像の絶対パスからファイルを開く。参照画像を指定したときは、実行ログでも `generate_image` にパスが渡っていることを確認する。組み込みの画像生成エージェントが使われた場合は、ストリーム出力の `log_uri` がその実行ログを指す。
5. 結果の構図・画風・縦横比・解像度・形式を確認し、用途に合わせてサイズや形式を整えてから所定の素材パスに保存する。CLI の生成画像は既定の成果物ディレクトリに保存されるため、出力パスと形式は実行結果で確認する。

リポジトリのルートから、既存の絵を参考に新しい画像を生成する例。

```sh
agy -p "参考画像 ${PWD}/public/assets/drive-flare.jpg を generate_image の ImagePaths に渡し、二人の容姿と画風を保った横長 16:9 のライブ演奏シーンを1枚生成してください。文字、ロゴ、字幕、UI は描かず、下部に表示用の余白を残してください。生成した画像の絶対パスを返してください。" \
  --model gemini-4-neon-high --output-format stream-json
```

構図と画風を保ち、一部だけを直す場合は編集対象の画像を参照画像として渡し、変更する部分と維持する部分を指定する。その画像を作ったセッションを `--conversation` で継続してもよい。

[Antigravity CLI の公式コマンド仕様](https://antigravity.google/docs/cli/reference/)、[Nano Banana 3 の公式発表](https://antigravity.google/blog/nano-banana-3/)

## agy の画像生成が利用上限に達したとき

ログに画像生成のクォータ超過が出ている場合は、公式 Gemini API の `gemini-nano-banana-3` を直接呼び出す。`agy` の認証エラーや、原因を確認できていない失敗では切り替えない。利用上限が解除されたら `agy` を使う。

- API の請求先は画像生成用の `Melslot Image Generation` プロジェクト。AI Pro の月次 Google Cloud クレジットを適用済みで、前払いのオートチャージは無効にしている。画像生成は有料 API の利用として計上される。
- API キーは macOS のキーチェーンの `melslot-gemini-api` 項目から取得する。キーをログや Git に残さない。キーを取得できない場合や API の認証・課金設定でエラーが発生した場合は作業を中断し、ユーザーに確認を依頼する。
- 新規生成・部分修正ともに、プロンプトと必要な参照画像を毎回指定する。生成する場面に合わせ、`aspect_ratio` と `image_size` を設定し、出力を確認してから素材に使う。

リポジトリのルートから、既存の絵を参照して横長 16:9、1K の PNG を1枚生成する例。Python の標準ライブラリだけで実行できる。参照画像はプロンプトの後ろに複数指定でき、テキストのみの新規生成では省略できる。

```sh
output="$(mktemp -d)/image.png"
GEMINI_API_KEY="$(security find-generic-password -s melslot-gemini-api -w)" \
  python3 - "$output" \
  '参照画像の二人の容姿と画風を維持し、横長のライブ演奏シーンを1枚生成してください。文字、ロゴ、字幕、UI は描かず、下部に余白を残してください。' \
  "${PWD}/public/assets/drive-flare.jpg" <<'PY'
import base64
import json
import mimetypes
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

output, prompt, *references = sys.argv[1:]
key = os.environ.get("GEMINI_API_KEY")
if not key:
    sys.exit("Gemini API key is missing")

contents = []
for reference in references:
    image = Path(reference)
    mime_type = mimetypes.guess_type(image)[0]
    if mime_type not in ("image/jpeg", "image/png", "image/webp"):
        sys.exit(f"Unsupported reference format: {image}")
    contents.append({
        "type": "image",
        "mime_type": mime_type,
        "data": base64.b64encode(image.read_bytes()).decode("ascii"),
    })
contents.append({"type": "text", "text": prompt})

payload = {
    "model": "gemini-nano-banana-3",
    "input": contents,
    "response_format": {
        "type": "image",
        "mime_type": "image/png",
        "aspect_ratio": "16:9",
        "image_size": "1K",
    },
}
request = urllib.request.Request(
    "https://generativelanguage.googleapis.com/v1beta/interactions",
    data=json.dumps(payload).encode("utf-8"),
    headers={
        "Content-Type": "application/json",
        "x-goog-api-key": key,
        "Api-Revision": "2026-05-20",
    },
)
try:
    with urllib.request.urlopen(request, timeout=300) as response:
        result = json.load(response)
except urllib.error.HTTPError as error:
    message = error.read().decode("utf-8", "replace").replace(key, "<redacted>")
    sys.exit(f"HTTP {error.code}: {message}")

images = [
    part for step in result.get("steps", []) if step.get("type") == "model_output"
    for part in step.get("content", []) if part.get("type") == "image"
]
if len(images) != 1 or images[0].get("mime_type") != "image/png":
    sys.exit("Expected one PNG image")
data = base64.b64decode(images[0]["data"], validate=True)
if not data.startswith(b"\x89PNG\r\n\x1a\n"):
    sys.exit("Invalid PNG response")
Path(output).write_bytes(data)
print(output)
print("Usage:", json.dumps(result.get("usage", {})))
PY
```

2026年12月20日の検証では、テキストからの新規生成と既存画像を参照した部分修正が成功し、いずれも 1344×756 の PNG を得られた。API の利用状況・残高・利用上限は [Google AI Studio](https://aistudio.google.com/) で確認する。

[Gemini API の画像生成仕様](https://ai.google.dev/gemini-api/docs/image-generation)、[料金](https://ai.google.dev/gemini-api/docs/pricing#gemini-nano-banana-3)

## Gemini の Web 版で生成する

Web 版を使う場合は、macOS の Google Chrome を Playwright でヘッドレス起動する。
普段の Chrome とは別の専用プロファイルを `~/Library/Application Support/melslot/gemini-web` に保存する。
初回またはログインが切れたときだけ、次のコマンドで専用ウィンドウを開き、Google アカウントにログインする。ログイン後は専用 Chrome を ⌘Q で終了する。

```sh
npm run gemini:web -- login
```

次のコマンドは毎回新しいチャットで「画像を作成」を選び、指定した参考画像をすべて添付してからプロンプトを送信し、生成画像をダウンロードする。
参考画像は JPEG・PNG・WebP のファイルを複数指定でき、テキストだけで生成する場合は省略する。
プロンプトには希望する縦横比も書く。出力先は拡張子を除いて指定し、ダウンロードされた画像の形式に合わせた拡張子が付く。

```sh
output="$(mktemp -d)/image"
npm run gemini:web -- "$output" \
  '参考画像の二人の容姿と画風を維持して、横長16:9のライブ演奏シーンを1枚生成してください。文字、ロゴ、字幕、UIは描かないでください。' \
  public/assets/drive-flare.jpg public/assets/bonus-celebrate.jpg
```

生成中はウィンドウを表示せず、完了すると保存した画像の絶対パスを出力する。
同じ専用プロファイルは同時に使えないため、生成が終わってから次の生成を開始する。
操作対象は日本語の Gemini Web 版で、UI の変更時はスクリプトのセレクターを確認する。

## カットごとのチェック

演出には音楽ゲームの画面や譜面レーンを描かず、人物の表情、楽器の手元、二人の掛け合いで演奏を伝える。

- 人物を統一するときは、必要なキャラクター資料を毎回添える。髪型や衣装など、引き継ぐ要素を指定する。
- この画像だけで完結する指示を書く。用途、縦横比、表情、光源、色数、表示が重なる範囲を具体的に伝える。
- 実際の表示サイズで、顔や楽器の形、背景の情報量、表示との重なりを確認する。

## 画像と文字の分け方

画像は文字なしで作成する。タイトル、セリフ、役名、操作案内、数字は素材に描き込まず、
ゲームの実行時に HTML と CSS などで画像の上に重ねる。
画像生成の指示にも、文字、ロゴ、字幕、UI を描かないことと、余白を取る場所を明記する。
保存前に意図しない文字や看板がないか確かめ、実機表示では文字が顔や手元に重ならないか確認する。

ボーナスの確定画面では下 3 分の 1 に「ボーナス確定」を重ねる。
ST からの通常当選と DUAL DRIVE はこの文字だけを同じ絵に載せ、LIVE JUDGE の第3停止後のレバーまで行き先を伏せる。
プロローグ BONUS などで上端中央にバッジが付く場合にも備えて、頭上に余白を取る。
横長 16:9 の絵で、二人の目と口を上から 3〜6 割の範囲に、掲げた拳を左右に配置する。
DUAL DRIVE の確定画面では押し順ナビを表示しない。
虹色の枠はゲーム側で描くので、背景の光は淡めにする。

## 会話と演奏の差し込み絵

`public/assets/` に置く。演奏と会話の一枚絵は 1344×756、顔の表情集は 1024×1024。
差し替えるときは幅 320px でも、寄ったときの目・口と楽器の手元が見えるか確かめる。

- **吹き出し**　`faces-m.jpg` はめるちゃも、`faces-n.jpg` はナギ。
  1 人ずつ正方形を縦横に 2 等分し、上段は左から会話・決意、下段は驚き・喜び。
  丸い窓で各コマを約 1.23 倍に拡大する。目と口を中央に寄せ、区切り線は描かない。
- **楽屋に向かう会話**　`cue-curtain.jpg` は幕の向こうの音、`cue-hands.jpg` は差し出す手、
  `cue-stick.jpg` は髪に挟んだスティック。夜の公園で二人の声が重なる場面は `cue-park.jpg`。
- **練習のエクセレント**　`rehearsal.jpg` の左にめるちゃも、右にナギを描き、各場面で一人ずつ切り出す。
  [左右の目の中点](/src/practice-takes.ts)は原画の左端から順に約 30%、71%。差し替える場合はこの位置も合わせる。
  画面の左には練習中の手元、右には切り出した顔が入る。2 回目以降の赤でさらに寄っても、
  目や口が下の目盛りや手元の境目にかからないか確認する。
- **3G の課題曲**　`challenge-drum.jpg` と `challenge-guitar.jpg` は単独でも斜めに分割しても使う。
  `challenge-duo.jpg` は二人の合奏。上に曲名、下に吹き出しと練習の目盛りを残す。
- **必殺ライブチャレンジ**　[チャージと必殺技](#st-の必殺ライブチャレンジ)の画像を使用する。
- **LIVE JUDGE**　開始レバーでは人物を出さず、稲妻のポスターにロゴを重ねる。
  第 1 停止で `judge-count.jpg`（めるちゃも）、第 2 停止で `judge-pick.jpg`（ナギ）を単独で映す。
  第 3 停止で二人を斜めに並べ、黒い筆跡の上に「レバーを叩け！」を重ね、その下に赤7・赤7ダブル・青7をリールの図柄で並べる。
- **DUAL DRIVE**　上乗せ中の赤と青の照明も、リザルトの金色の放射線と紙吹雪も Canvas で描く。中央の枚数を主役にし、人物は置かない。
- **DUAL BONUS の終了画面**　`bonus-result-dual.jpg` は 1344×756。`drive-flare.jpg` を人物の資料として、Gemini アプリの新規チャットで「Neon 高」を選び制作した。
  赤と青のペンライトで埋まった客席に向かい、二人がつないだ手を高く掲げる後ろ姿を描いた。総払い出し枚数は画面下部に重なる。
- **ST の V 演出**　`st-victory.jpg` は左右から二人がのぞき込む構図にする。中央を広く空け、翼の上に目と口を残す。
  背景は群青とシアンのライブステージ。舞台幕をなくし、青白い照明と客席の光をぼかして描く。
  中央の V は従来の形を参照して Gemini の「Neon 高」で黄金の紋章に描き直し、透過素材 `st-v-gold.webp` にした。
  翼と反射はゲーム側で重ねる。告知は V のみで、下端のポイント表示は演出中は隠す。
- **LIVE RESULT**　通常の初回のみは雨上がりの帰り道の `live-home.jpg`、1 連以上は二人の記念写真の `live-snapshot.jpg`。
  上位は連数を問わず夜明けの屋上の `live-sunrise.jpg`。顔を右寄りにして、左の総払出と右上の新記録を避ける。
  背景が明るいときは表示側で文字の下を暗くし、成績を読みやすくする。
- **プロローグBONUS**　`prologue-sing.jpg`、`prologue-tambourine.jpg`、`prologue-ice-cream.jpg`。
  `bonus-celebrate.jpg` を二人の資料に添え、Gemini アプリの新しいチャットで1枚ずつ制作した。
  カラオケの熱唱、タンバリンと白いドリンク・コーラ、ソフトクリームの順に12秒ずつ表示する。

練習の `rehearsal.jpg` と V 確定の `st-victory.jpg` は、それぞれ Gemini アプリの新しいチャットで、
「Neon 高」の「画像を作成」を使って横長 16:9 で制作した。練習は Nano Banana 3 の表示を確認した。
V 確定は画像モデルの世代が表示されなかった。V 確定の背景はその後、Gemini API の `gemini-nano-banana-3` で部分修正した。

### 画像の読み込みと切り替え

- [素材の読み込み](/src/files.ts)を通す。CSS 変数に入れる画像の URL は、
  `new URL(asset(path), document.baseURI)` で解決し、サブディレクトリ配信と単体 HTML の両方で確認する。
- 表情集は 2 人分を低い優先度で読み、会話の一枚絵は該当のセリフが出てから用意する。
  課題曲は3枚、STはチャージ12枚と必殺技9枚をまとめて準備し、当落や次の技で読み込む画像を変えない。
- 練習では、赤の有無にかかわらず二人の表情を収めた 1 枚を低い優先度で読み込む。
  第 3 停止までに間に合わなければ手元と元の絵を保つ。その演出の途中では差し替えない。
- V 演出の背景と紋章は ST に入ったときに準備し、間に合わない素材は合奏の絵や SVG の V で代用する。
  LIVE RESULT は、表示中のライブの種類と連数から選んだ 1 枚だけを準備する。未発表の当落で先読みを変えない。
- 絵を待って停止操作を遅らせない。画像が間に合わないときは今の背景と文字を保つ。
  連打・再読み込み・メニュー復帰で、過ぎた場面の絵や音が戻らないことも確かめる。

## LIVE JUDGE で 7 が揃うときの作例

めるちゃもの元絵と既存の演奏・祝福シーンを参照し、Gemini 4 Neon（High）で制作した。
3 枚とも別々の新規セッションで、文字や図柄を入れずに横長 16:9 で生成した。

- 赤 7 の [judge-single.jpg](/public/assets/judge-single.jpg) は、深紅の舞台でめるちゃもがスティックを掲げる。
- ダブルの [judge-double.jpg](/public/assets/judge-double.jpg) は、金色の逆光の中で二人がハイタッチする。
- 青 7 の [judge-blue.jpg](/public/assets/judge-blue.jpg) は、青白い光に包まれた二人のアンコールを描く。

7 が揃った瞬間に絵を出し、図柄とボーナス名の帯を顔の下に重ねる。
次の操作とポイントは最下段に分ける。幅 320px でも口元と帯が重ならないことを確認する。

## 上乗せの装飾数字

SKY BONUS・DUAL DRIVE・DUAL BONUS の上乗せと、SKY BONUS・DUAL DRIVE のリザルトで数字画像を共用する。
3色とも鋳造した金属の質感、荒々しい筆文字と厚い黒縁で統一する。既存のデザインを参照して生成し、文字ごとに背景を透過して切り出す。プラスの素材は数字と同じ高さに揃え、表示側で70%の高さに縮める。
[表示処理](/src/drive-score.ts)で枚数に応じて `public/assets/drive-diamond-*.webp`、`public/assets/drive-gold-*.webp`、`public/assets/drive-prism-*.webp` を使い分ける。画像を用意できない場合はテキストを表示する。

SKY BONUS の背景は Gemini アプリの「Neon 高」で、既存画像の雲の位置と画角を維持し、屋上を取り除いた。
昼の完成画像を参照して、夕日が差し込む夕方と、星や月が輝く夜の絵をそれぞれ生成した。
3枚とも 1344×756 の WebP で、`public/assets/sky-background-*.webp` に置く。
[リザルト](/public/assets/bonus-result-sky.jpg) は同じ構図の空を背景に、地上で空を見上げる二人の上半身を描いた。
総払い出し枚数は画面下中央に重ねる。

## ST の必殺ライブチャレンジ

チャージの絵は `st-charge-1.jpg` から `st-charge-12.jpg` まで、レバーと3停止の順に4枚ずつ使う。
必殺技は[技名の順](/src/engine/hold-story.ts)に `st-move-1.jpg` から `st-move-9.jpg` を使う。9枚目は復活限定のアルティメットユニゾン。
技の強さは背景や楽器の描写で差をつける。ドラムはステージ用のセットを描き、一つの大太鼓やマーチング用の太鼓にしない。
[液晶の表示](/src/st-art.ts)に合わせ、技名と判定字幕の位置、8%寄ったときの顔や手元を確認する。

## 二人のデザイン

元画像に合わせ、明るい黄緑のツインテール、前髪の内側と毛先のピンク、
左右の白い丸い髪飾りを描く。
頭上の黒い飾りは電子ドラムのパッド。正面から見て左に円形のスネア、
右に扇形の 1/4 ハイハットを、元画像のとおり別々に載せる。
ナギは紺色のショートヘアと銀のヘアピンが目印。表情や等身は場面に合わせ、ゲーム内のアニメ調を維持する。

## 安心めるちゃもクレジットの貸出画面

めるちゃもの元絵とステージの二人の絵を参照し、Gemini の新しいセッションで文字やロゴのない一枚絵を生成した。
左に葉巻をくわえためるちゃも、右に黒い帳簿を持つナギを配し、二人ともダークスーツとサングラス姿にした。

[credit.jpg](/public/assets/credit.jpg) は 1152×648 の JPEG（4:4:4）で、貸出とプレビューに共通で使う。
商品名とメダルの明細、操作ボタンは絵の外に置く。画面の縦横を変えてもサングラスと葉巻が隠れないか確認する。

## リールのセッション柄

従来のピンクのネオン線画を参照して、Gemini Nano Banana 3 で原画を制作した。
[セッション柄](/public/assets/reels/bloom.png)は、ギターとドラムを上に配置し、
ピンクの稲妻の前に白からピンクに変わる「SESSION」の立体文字を重ねた。

- 黒い背景を透過し、赤 7 と同じ 512×288 の PNG に仕上げた。点滅はリール側で制御する。
- [図柄の一覧](/src/symbols.ts)から、リール、配列と配当の見本、練習の 16 番目の目盛りで同じ画像を使う。
  白いリールと暗転時の両方で、縮小しても文字と稲妻を見分けられるか確認する。
