# ゲーム用の画像を作るとき

画像生成・部分修正には Gemini の Web 版をヘッドレスで利用する `npm run gemini:web` を優先する。
普段のブラウザ操作を妨げず、参考画像も複数添付できる。
Web 版の画像生成が失敗したら再試行し、2回連続で失敗したら [Gemini API を直接使う](#web-版の画像生成が2回連続で失敗したとき)。
Web 版のログインが切れていたら作業を中断し、ユーザーに `npm run gemini:web -- login` での再認証を依頼する。ログイン完了後に生成を再開する。

**画像生成・部分修正は毎回新しいチャットで行う。**
同じチャットでは前に生成した画像の構図やポーズ、画風、色使いの影響を受けやすい。
別の場面や用途の絵、構図・画風から見直す絵は、必要な参照画像を新しいチャットに渡し直す。

## Gemini の Web 版で生成する

Google AI Pro 契約の個人 Google アカウントで Gemini の Web 版を使う。
[画像生成スクリプト](/tools/gemini-web.ts)は macOS の Google Chrome を Playwright でヘッドレス起動する。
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
  '基本ヴィジュアルの二人の容姿、衣装、赤いドラムセット、白いギターを維持して、横長16:9のライブ演奏シーンを1枚生成してください。文字、ロゴ、字幕、UIは描かないでください。' \
  docs/mel-nagi-reference.jpg
```

部分修正でも編集対象の画像を参考画像として添付し、変更する部分と維持する部分を指定する。
生成中はウィンドウを表示せず、完了すると保存した画像の絶対パスを出力する。
回答や通知に生成失敗・利用上限などのエラーが出たら、スクリプトはその文面を標準エラーに出して終了コード 1 で停止する。
画像や楽曲がないまま回答が完了した場合と待機がタイムアウトした場合も、取得できた回答を最大 600 文字まで表示する。
結果の構図・画風・縦横比・解像度・形式を確認し、用途に合わせてサイズや形式を整えてから所定の素材パスに保存する。
同じ専用プロファイルは同時に使えないため、生成が終わってから次の生成を開始する。
操作対象は日本語の Gemini Web 版で、UI の変更時はスクリプトのセレクターを確認する。

2026年12月20日の検証では、参考画像2枚を添付した生成で 2688×1512、テキストだけの生成で 2048×2048 の JPEG を得られた。

## Gemini の Web 版で楽曲を生成する

楽曲生成も同じ専用 Chrome プロファイルを使い、毎回新しいチャットで「＋（アップロードとツール）」から「その他のツール」→「音楽を作成」を選択する。
画像生成と同時に実行せず、ログインが切れた場合は上記の手順で再認証する。
出力先は拡張子を除いて指定し、MP3 ファイルとして保存する。
参考画像は省略でき、JPEG・PNG・WebP を複数添付できる。

```sh
output="$(mktemp -d)/music"
npm run gemini:web -- music "$output" \
  '熱気のあるライブステージをイメージした、ギターとドラムのオリジナルのロック曲を作成してください。' \
  public/assets/rush-band.jpg --length short --vocals instrumental
```

- `--length short` は短め（既定）、`--length full` は標準の長さ。どちらもモデルはヘリウムを選ぶ。
- `--vocals auto` はプロンプトに基づいて判断する（既定）、`--vocals vocals` はボーカルあり、`--vocals instrumental` はインストゥルメンタル。
- ジャンル、楽器、曲調、用途、ループさせたい箇所、歌詞などはプロンプトで指定する。

生成した音源はリポジトリ外に保存して試聴し、[音声素材のルール](/AGENTS.md#音声素材)に従って取り扱う。
Google AI Pro のアカウントでは参考音源のアップロードは利用できない。
利用条件と楽曲生成の仕様は [Gemini アプリで音楽を生成する](https://support.google.com/gemini/answer/16901237?hl=ja) を参照する。

2026年12月20日のインストゥルメンタルの検証では、短めでテキストだけなら約61秒、参考画像2枚を添付して約96秒、標準でテキストだけなら約162秒と約181秒の MP3 を得られた。すべて 44.1kHz のステレオだった。

## Web 版の画像生成が2回連続で失敗したとき

同じ絵の生成が Web 版で最初の試行を含めて2回連続で失敗したら、ユーザーに確認せず、公式 Gemini API の `gemini-nano-banana-3` を直接呼び出す。
利用上限の表示、生成エラー、タイムアウトなど、画像を得られずに終わった場合を失敗と数え、原因は問わない。利用上限と表示されても、1回目なら再試行する。
ログイン切れは失敗に数えずに再認証を依頼し、それまでの回数を引き継いで再開する。次の絵は再び Web 版から始める。

- API の請求先は画像生成用の `Melslot Image Generation` プロジェクト。AI Pro の月次 Google Cloud クレジットを適用済みで、前払いのオートチャージは無効にしている。画像生成は有料 API の利用として計上される。
- API キーは macOS のキーチェーンの `melslot-gemini-api` 項目から取得する。キーをログや Git に残さない。キーを取得できない場合や API の認証・課金設定でエラーが発生した場合は作業を中断し、ユーザーに確認を依頼する。
- 新規生成・部分修正ともに、プロンプトと必要な参照画像を毎回指定する。生成する場面に合わせ、`aspect_ratio` と `image_size` を設定し、出力を確認してから素材に使う。

リポジトリのルートから、既存の絵を参照して横長 16:9、1K の PNG を1枚生成する例。Python の標準ライブラリだけで実行できる。参照画像はプロンプトの後ろに複数指定でき、テキストのみの新規生成では省略できる。

```sh
output="$(mktemp -d)/image.png"
GEMINI_API_KEY="$(security find-generic-password -s melslot-gemini-api -w)" \
  python3 - "$output" \
  '基本ヴィジュアルの二人の容姿、衣装、赤いドラムセット、白いギターを維持し、横長のライブ演奏シーンを1枚生成してください。文字、ロゴ、字幕、UI は描かず、下部に余白を残してください。' \
  "${PWD}/docs/mel-nagi-reference.jpg" <<'PY'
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

## カットごとのチェック

演出には音楽ゲームの画面や譜面レーンを描かず、人物の表情、楽器の手元、二人の掛け合いで演奏を伝える。
ゲームセンターを描くときも、譜面レーンのある筐体と楽器型コントローラーは置かない。
使わないモチーフは[物語の方針](/docs/after-school.md#使わないモチーフ)で確認し、過去の「ふたりの選曲」の指示は使わない。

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

`public/assets/` に置く。演奏と会話の一枚絵は 1344×756、顔の表情集は 1600×1200。
差し替えるときは幅 320px でも、寄ったときの目・口と楽器の手元が見えるか確かめる。

- **吹き出し**　`faces-m.jpg` はめるちゃも、`faces-n.jpg` はナギ。
  1 人ずつ正方形のコマを横4列・縦3行に並べる。並び順は[作画設定集](/docs/visual-guide.md#顔とシルエット)を参照する。
  丸い窓で各コマを約 1.23 倍に拡大する。目と口を中央に寄せ、区切り線は描かない。
- **特訓場に向かう会話**　`cue-listen.jpg` は耳を澄ます二人、`cue-glance.jpg` は最後の一拍の目配せ、
  `cue-hands.jpg` は差し出す手、`cue-stick.jpg` は髪に挟んだスティック。
  当否を明かす前に出るので、背景は場所の分からない淡いぼかしにし、部屋や楽器のセットを描かない。
- **特訓場から練習への誘い**　`cue-count.jpg` はスティックを掲げた瞬間。打ち合わせる一打は次のレバーの転換で見せる。
  夜の公園で二人の声が重なる場面は `cue-park.jpg`。
- **練習**　`practice.jpg` はドラムを叩くめるちゃも、`frets.jpg` はギターを弾くナギ。
  顔と手元を画面の右寄り、上から 7 割までに置く。左に色の一言、下端に目盛りが重なる。
- **練習の赤**　`rehearsal.jpg` は相方の演奏に驚く二人。左にめるちゃも、右にナギを描き、各場面で一人ずつ切り出す。
  ドラム練習ではナギ、ギター練習ではめるちゃもの顔を使う。
  [左右の目の中点](/src/practice-takes.ts)は原画の左端から順に約 36%、66%。差し替える場合はこの位置も合わせる。
  画面の左には練習中の手元、右には切り出した顔が入る。2 回目以降の赤でさらに寄っても、
  目や口が下の目盛りや手元の境目にかからないか確認する。
- **3G の課題曲**　`challenge-drum.jpg` と `challenge-guitar.jpg` は単独でも斜めに分割しても使う。
  `challenge-duo.jpg` は二人の合奏。上に曲名、下に吹き出しと練習の目盛りを残す。
- **判定前と失敗**　`backstage.jpg` は楽曲の判定を待つ絵。笑顔や悔しさを描かず、当否を読ませない。
  `session-miss.jpg` は楽曲と通常・超セッションの失敗で共用する。下の 3 割に見出しが重なる。
- **通常・超セッション**　突入は `session-entry.jpg` と `high-session.jpg`、消化中は `session.jpg` と `session-high.jpg`、
  フリーズの当選は `session-win.jpg`。消化中の絵は引きで描き、頭の飾りから楽器まで入れる。
  超セッションは虹や光の筋ではなく、表情と体の動き、暖かい丸い粒で通常と見分ける。
- **必殺ライブチャレンジ**　[チャージと必殺技](#st-の必殺ライブチャレンジ)の画像を使用する。
- **LIVE JUDGE**　開始レバーでは人物を出さず、稲妻のポスターにロゴを重ねる。
  第 1 停止で `judge-count.jpg`（めるちゃも）、第 2 停止で `judge-pick.jpg`（ナギ）を単独で映す。
  第 3 停止で二人を斜めに並べ、黒い筆跡の上に「レバーを叩け！」を重ね、その下に赤7・赤7ダブル・青7をリールの図柄で並べる。
- **DUAL DRIVE**　上乗せ中の赤と青の照明も、リザルトの金色の放射線と紙吹雪も Canvas で描く。中央の枚数を主役にし、人物は置かない。
- **DUAL BONUS の終了画面**　`bonus-result-dual.jpg` は 1344×756。Gemini アプリの新規チャットで「Neon 高」を選び制作した。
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

### 会話の専用絵

`talk-<名前>.jpg` は1つの会話だけで使う絵。台本の `@名前` と対応する（[会話の台本](/docs/talks.md#絵)）。

- 基本ヴィジュアルと、その会話の場所の背景（`daily-*.jpg`、`arcade.jpg`）を毎回参照に添える。2枚目には1枚目も添え、座席・手元・小物の位置を引き継ぐ。
- 場所の背景と同じ服を着せる。休日のおでかけだけは私服にする。
- オチは絵だけで分かるようにする。視線、手、小物を先に決め、背景は参照と同じに保つ。
- 寄りの絵の後に引きの絵を続けない。2枚目は同じ画角か、さらに寄る。
- 顔は上から2〜6割に収める。左上に場所名、右上にゲーム数、下の3割に吹き出しが重なる。
- 文字、値札の数字、看板、スマホの画面を描かない。暗転や集中線、光の筋を入れない。
- 指示した小物が別の場所に移りやすい。手の数、交差ピンの側、ヘッドホン、2つのパッドを原寸で確かめる。

### 秘密の特訓場

`training-room.jpg`、`cue-count.jpg` と、練習・楽曲・セッションの絵は同じ部屋を描く。差し替えや追加では次の配置を保ち、`training-room.jpg` を参照画像に添える。

```text
        画面の左                    中央                    右
奥      窓（夕空）＋カーテン  ／  アップライトピアノ  ／  緑の黒板（無地）
手前    める：赤いドラムの後ろに座る ／ 譜面台 ／ ナギ：黒いアンプの横に立つ
視線    める → 右のナギ            ／          ナギ → 左のめる
```

- 光は左の窓から入る暖かい夕日だけ。舞台照明、鏡、電球の並び、客席は描かない。
- 札、黒板、譜面に文字を書かない。部屋の正式名は画面に出さない。
- ピアノの前板とアンプの銘板には文字風の模様が出やすい。指示で禁じても残るので、書き出す前に周りの色で消す。
- 手元を上げる指示だけでは構図が変わりにくい。原画を 0.84 倍に縮めて右上に寄せ、空いた左と下を描き足させると収まる。
- 顔は上から2〜5割に収める。上端の中央に突入時のタイトル、左上に場所名、下に吹き出しが重なる。
- 左端のカーテン、二枚のシンバル、ギターの弦の位置に[動く装飾](/src/styles/normal-lights.css)を重ねる。絵を替えたら座標も合わせる。

### めるの部屋

`daily-mel-room.jpg` は日常の一枚。Gemini の Web 版で `mel-nagi-reference.jpg` と `arcade.jpg` を添えて制作した。

- 左の窓から昼の自然光。ベッドの端のめるがスマホを差し出し、床のクッションのナギが苦笑いで見上げる。
- 壁に文字のないバンドのポスター、机に練習パッドとスティック。ベッドのくまと白うさぎはゲームセンターの景品と同じ姿にする。
- ドラム一式、ギター、アンプ、夕日、赤い照明は描かない。特訓場や練習開始の予告に見えないようにする。
- スマホの画面は見せない。ポスターや飲み物に文字らしい模様が出たら、書き出す前に消す。
- 左端のカーテンと窓に[動く装飾](/src/styles/normal-lights.css)を重ねる。絵を替えたら座標も合わせる。

### 画像の読み込みと切り替え

- [素材の読み込み](/src/files.ts)を通す。CSS 変数に入れる画像の URL は、
  `new URL(asset(path), document.baseURI)` で解決し、サブディレクトリ配信と単体 HTML の両方で確認する。
- 表情集は 2 人分を低い優先度で読む。会話の絵は、レバーで選んだ会話のぶんだけを読み込む。
  課題曲は3枚、STはチャージ3枚と必殺技9枚、顔のアップ9枚をまとめて準備し、当落や次の技で読み込む画像を変えない。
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

チャージの絵は1G目から順に `st-charge-1.jpg`、`st-charge-6.jpg`、`st-charge-12.jpg` を使う。各ゲームはレバーオンから第三停止まで同じ絵と画角を保つ。
必殺技は[技名の順](/src/engine/hold-story.ts)に `st-move-1.jpg` から `st-move-9.jpg` を使う。9枚目は復活限定のアルティメットユニゾン。
技の強さは背景や楽器の描写で差をつける。ドラムはステージ用のセットを描き、一つの大太鼓やマーチング用の太鼓にしない。
[液晶の表示](/src/st-art.ts)に合わせ、第3停止で寄った画角を参照して、同じ構図のアップを `st-close-1.jpg` から `st-close-9.jpg` に用意する。2人技は左右の顔を合わせた1枚にする。

## 二人のデザイン

メル、ナギ、二人の楽器の新規作画と部分修正では毎回、[基本ヴィジュアル](/docs/mel-nagi-reference.jpg)を添付し、[作画設定集](/docs/visual-guide.md)に従う。追加の画像は構図や表情の参考に限る。ドラムセットの胴は赤に統一する。ナギのエレキギターはボディ全体を白にする。

元画像に合わせ、明るい黄緑のツインテール、前髪の内側と毛先のピンク、
左右の白い丸い髪飾りを描く。
頭上の黒い飾りは電子ドラムのパッド。正面から見て左に円形のスネア、
右に扇形の 1/4 ハイハットを、元画像のとおり別々に、頭の丸みに沿って寝かせて載せる。
小さく描くと扇形が板のように立ちやすい。立ってしまった絵は、頭部だけを拡大して部分修正し、元の絵の同じ位置に戻す。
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
