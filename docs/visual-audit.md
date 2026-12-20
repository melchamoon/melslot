# メルとナギのイラスト差分一覧

調査時点は `a4372c5`。指定と明確に違うのは、メルの頭上のパッドが左右同形に見える絵と、ナギのギターのボディが青系の絵。下半身は二人とも黒のショートパンツでそろう絵がある一方、同じ必殺ライブチャレンジ内でも衣装が変わる。

Git 管理下の静止画 173 点（JPG・PNG・WebP）を一覧で目視し、主に [public/assets](/public/assets) の JPG 102 点から比較した。表は素材名で示す。画面での使用回数は集計していない。動画内のフレーム、SVG、画面側で重ねる効果は対象外。隠れている箇所は欠落と数えない。今後の作画には[設定集](/docs/visual-guide.md)を使う。

## 指定と異なる形・色

| 正面の基準                                                                  | 比較対象                                                        |
| --------------------------------------------------------------------------- | --------------------------------------------------------------- |
| ![メルの頭上は向かって左が円、右が扇](/public/assets/bonus-result-drum.jpg) | ![左右とも丸みのある立体に見える](/public/assets/st-fail-1.jpg) |
| ![白系ボディと木色のヘッド](/public/assets/bonus-result-guitar.jpg)         | ![青いボディと白いピックガード](/public/assets/st-charge-1.jpg) |

### メルの頭上

- [正面の表情集](/public/assets/faces-m.jpg)と[ドラム結果](/public/assets/bonus-result-drum.jpg)では黒い円形のスネアと扇形の 1/4 ハイハットが別々。根元にある白い玉とも別部品。[既存の作画指示](/docs/gemini.md#二人のデザイン)と一致する。
- [失敗 1](/public/assets/st-fail-1.jpg)と[チャージ 7](/public/assets/st-charge-7.jpg)は左右とも丸く盛り上がり、扇の直線部分が読み取れない。[チャージ 2](/public/assets/st-charge-2.jpg)も左右がよく似ているが、スティックと重なるため形の断定は避ける。
- [選択画面](/public/assets/selection.jpg)の扇は角張って三角形に近い。[カウント](/public/assets/st-count.jpg)は浅い角度で厚みしか見えにくい。横顔や背面まで左右同形とは判定しない。

### ナギのギター

ボディ外周、中央のピックガード、ヘッドを分けて比較した。白いピックガードの面積が大きい絵でも外周まで見ると青い。

| 見え方                       | 該当素材・比較箇所                                                                                                                                                                                 |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 白〜アイボリー、木色のヘッド | [単体](/public/assets/bonus-result-opening.jpg)、[演奏](/public/assets/bonus-result-guitar.jpg)、[合奏](/public/assets/rush-band.jpg)、[ST 単独](/public/assets/st-guitar.jpg)。暖色光で黄みが出る |
| 水色、ヘッドも水色           | [solo](/public/assets/solo.jpg)。ボディ上側とペグの根元まで水色                                                                                                                                    |
| 青、白いピックガード         | `st-charge-*.jpg` の 1・3・4・6・8・9・11・12、`st-move-*.jpg` の 2・3・5・6・8・9、`st-fail-*.jpg` の 2・3・5・6・8。[手元](/public/assets/st-charge-3.jpg)でも外周に青が残る                     |
| 黒い小型楽器                 | [frets](/public/assets/frets.jpg)はボディとヘッドが黒く、通常の白いギターと輪郭も違う。練習専用かは[練習画面の実装](/src/practice-camera.ts#L71)と絵からは未確認                                   |

[チャージの表示順](/src/st-story.ts#L11)は [1](/public/assets/st-charge-1.jpg) → [6](/public/assets/st-charge-6.jpg) → [12](/public/assets/st-charge-12.jpg)。3 枚とも青。素材フォルダにある他の番号をこの 3 ゲームの表示対象に含めない。

## 下半身と上着

| 二人の背面                                                              | 二人の正面                                                                     |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| ![観客席に向かう二人の黒い短パンと足元](/public/assets/st-charge-9.jpg) | ![ドラムの隙間とギターの下に見える黒い短パン](/public/assets/st-charge-12.jpg) |
| ![ナギは膝を覆う黒いパンツ](/public/assets/st-move-8.jpg)               | ![ナギはひだのある短いスカート](/public/assets/st-move-9.jpg)                  |

| 部位         | 絵で確認できる違い                                                                                                                                                                                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| メルのボトム | [俯瞰](/public/assets/st-charge-7.jpg)と[背面](/public/assets/st-charge-9.jpg)は黒い短パンに白い脇線。[カラオケ](/public/assets/prologue-ice-cream.jpg)も黒地に白線。[ケーブルに絡まる絵](/public/assets/st-fail-3.jpg)では裾の下に緑の布が見える。緑の服の丈と形は画面外                              |
| ナギのボトム | [チャージ 1](/public/assets/st-charge-1.jpg)・[必殺技 2](/public/assets/st-move-2.jpg)は黒の短パン。[必殺技 8](/public/assets/st-move-8.jpg)は脚に沿う黒の長ズボン、[必殺技 9](/public/assets/st-move-9.jpg)は黒のプリーツスカート。[歌唱](/public/assets/prologue-sing.jpg)でも座った腰にひだが見える |
| 丈の判定限界 | [朝の屋上](/public/assets/live-sunrise.jpg)はメルが黒、ナギが濃紺。[ST 合奏](/public/assets/st-duet.jpg)もナギはデニム風の濃色。どちらも裾が見えず長ズボンと断定できない                                                                                                                               |
| メルの袖     | [筐体](/public/assets/cabinet.jpg)・[楽屋](/public/assets/green-room.jpg)は無地、[手を重ねる絵](/public/assets/cue-hands.jpg)は白 1 本、[屋上](/public/assets/live-sunrise.jpg)・[チャージ 12](/public/assets/st-charge-12.jpg)は白 2 本。ナギの青パーカーはこれらでも白 2 本が目印                    |
| 靴           | [背面](/public/assets/st-charge-9.jpg)はメルが赤に白底、ナギが黒系。[ジャンプ](/public/assets/st-charge-11.jpg)のナギも暗色。靴下の丈や靴の細部を固定できる資料は少ない                                                                                                                                |

## 顔・髪・楽器の細部

| 部位               | 比較結果                                                                                                                                                                                                                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ナギの銀ピン       | [筐体](/public/assets/cabinet.jpg)は本人の右、[必殺技 3](/public/assets/st-move-3.jpg)と[チャージ 8](/public/assets/st-charge-8.jpg)は本人の左。[表情集](/public/assets/faces-n.jpg)は顔の向きに応じて見える側が変わり、[必殺技 9 の寄り](/public/assets/st-close-9.jpg)は両側にある                 |
| 瞳                 | [表情集](/public/assets/faces-n.jpg)で青紫のナギが[ソフトクリーム](/public/assets/prologue-ice-cream.jpg)では茶色に見える。メルは[表情集](/public/assets/faces-m.jpg)の琥珀色から[必殺技の寄り](/public/assets/st-close-9.jpg)で赤寄り。照明と塗りの影響は分離できない                               |
| 髪と顔の描き込み   | [花火](/public/assets/finale.jpg)のメルは黄みが強く、[公園](/public/assets/cue-park.jpg)では黄緑。[必殺技の寄り](/public/assets/st-close-5.jpg)は[日常](/public/assets/night-park.jpg)よりナギの青い毛先、耳の金具、瞳の光が目立つ。別の髪色や装身具と断定しない                                     |
| ドラム             | [合奏](/public/assets/rush-band.jpg)と[ST デュエット](/public/assets/st-duet.jpg)は木目の飴色、[チャージ](/public/assets/st-charge-1.jpg)は赤。[雷の技](/public/assets/st-move-4.jpg)はバスドラムが 2 台。[炎と雷](/public/assets/st-move-6.jpg)は前面が黒い。連続カットでは色・台数・前面を照合する |
| ギターの向きと部品 | [通常](/public/assets/bonus-result-guitar.jpg)は左手で押弦。[必殺技 3](/public/assets/st-move-3.jpg)は右手でネックを持つ。[必殺技 5](/public/assets/st-move-5.jpg)はブリッジ側に黒い幅広のピックアップが見え、[手元](/public/assets/st-charge-3.jpg)は白い細身のものが並ぶ                           |

## 場面固有の差分

[和楽器](/public/assets/wagakki.jpg)の羽織と和太鼓・三味線、[貸出](/public/assets/credit.jpg)のスーツとサングラス、[アンコールの絵](/public/assets/encore.jpg)でメルが抱える青いボタン付き楽器、[3D ライブ](/public/assets/stage-duo.webp)の星柄衣装と赤いギターは、通常の演奏絵と分けて扱う。[髪に挟んだスティック](/public/assets/cue-stick.jpg)や[爆発で飛ぶヘッドホン](/public/assets/st-fail-6.jpg)もその瞬間の芝居。通常設定の根拠には使わない。
