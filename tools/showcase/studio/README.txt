スマスロめるちゃも 金ネームへの道　制作スタジオ

■ 作品を見る・聴く
scenes/ の .blend を Blender 5.3 で開きます。タイムラインを1に戻し、
スペースキーで再生します。カメラはテンキーの0で切り替えられます。
すべて30fpsで、シーンには音を入れていません。

01-Drum.blend　　  120フレーム　めるちゃものドラム
02-Guitar.blend　  120フレーム　ナギのギター
03-Session.blend　 120フレーム　二人のセッション
04-HighFive.blend　200フレーム　ハイタッチ
05-Concert.blend　 300フレーム　ステージの共演

music/public/audio/ にあるサウンドルームのオリジナル11曲はそのまま聴けます。
曲名とテンポは music/TRACKS.txt にあります。
練習・セッション・ライブRUSHで流れる外部の楽曲や効果音は含まれません。
ボーナス中の4曲は制作資料に含まれません。配布メニューの「遊技ガイド」で、
赤7シングル・赤7ダブル・青7の各逆回転から、それぞれの曲を聴き比べられます。
「開演前のふたり」では、DUAL DRIVEのサイレンと専用曲が始まるレバー、
DUAL BONUSの曲に替わるレバー、第3停止での上乗せ音を確認できます。
STで枠が青から赤まで光る音と、虹に変わる瞬間の音は、配布メニューの「遊技ガイド」で聴き比べられます。
「物語・最後のユニゾン」の5ゲーム目で虹に変わり、次のレバーで決着の音が鳴ります。

■ 曲を作り直す
ここからは制作向けの任意の手順です。作業用にフォルダーをコピーしてください。
同名の出力ファイルがあると置き換わります。依存ライブラリを取得するときは通信が必要です。
使用環境は Python 3.10、NumPy 2.2.6、SciPy 1.15.3、Node.js 24、FFmpeg です。
node と ffmpeg をコマンドとして使えるようにし、music/ を作業場所にします。

  python3 -m pip install numpy==2.2.6 scipy==1.15.3
  python3 tools/compose.py
  python3 tools/chance.py
  python3 tools/challenge_music.py
  python3 tools/legend.py
  python3 tools/finale.py

課題曲の3曲は、src/challenge-score.ts の音符とリズムを
tools/challenge_music.py がNode.jsを通して読み取り、楽器ごとに合成します。

■ 2D映像を描く
cinema/ で、Node.js 24、npm、FFmpeg（libx264対応）を使います。
次の例で「彗星ユニゾン」の演出とポスターを rendered/ に出力します。

  npm ci
  node produce.cjs duo

art/ のイラストにカメラの動き、光、モチーフを重ねます。
せりふや演出名はゲーム側で表示します。produce.cjs の jobs に、名前と尺が載っています。

■ 3D映像を含む全19本を作る
Blender 5.3 のコマンド blender を使えるようにした上で、cinema/ で実行します。
全フレームを描画するので時間と空き容量が必要です。最初は drum のみでも試せます。

  python3 frames.py drum guitar duo highfive duet
  node produce.cjs all

frames.py で4本の映像と、合成用の連番PNGを作ります。
episode の冒頭40フレームには2Dのメダルを使い、その後はハイタッチの200フレームです。
premium はセッションのカットを使います。produce.cjs で2Dと合成映像を計15本出力します。
出力先は rendered/ です。映像のみを作る手順で、効果音やセリフの合成は行いません。

■ 3Dシーンをスクリプトから作り直す
studio/ で、次の形式で実行します。元の .blend はバックアップしておいてください。

  blender --background --factory-startup --disable-autoexec --offline-mode -noaudio --python-exit-code 1 --python bake.py -- drum

末尾の drum を guitar、duo、highfive、duet に替えると、別のシーンを再生成できます。
stage/ は人物、楽器、照明、動作などを記述したPythonモジュールです。
bake.py は動く箇所のキーフレームを記録し、scenes/ に保存します。
