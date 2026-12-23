# 立体の見出し

曲名や「BONUS START」のような大きな見出しは、画像を使わず[WebGL2](/src/titles/player.ts)で立体の文字として描きます。
「秘密の特訓場」だけは紙に書いたメモなので、[Canvas と CSS](/src/memo-title.ts)で描きます。

## 強さの順番

嬉しい場面や、めったに出ない場面の見出しほど強くします。順番は「練習＜CZ＜ボーナス＜特化区間」です。
夜の公園と秘密の特訓場は期待度が高い場所ではないので、CZ より抑え、画面の揺れと閃光を使いません。

| 見出し                                                                                | 動き                                                                             | 合わせる音                                   | 音の時刻を決めている場所                                           |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------ |
| [夜の公園](/src/titles/scenes/park.ts)                                                | 夜霧が薄れた所から文字が見える                                                   | なし（移動の音と同時に出る）                 | -                                                                  |
| [秘密の特訓場](/src/styles/memo-title.css)                                            | 三つ折りのメモが開く                                                             | なし（突入の音と同時に出る）                 | -                                                                  |
| [練習開始！](/src/titles/scenes/practice.ts)                                          | 2本のスティックがぶつかった所から文字が飛び出す                                  | 練習のBGMの2拍目                             | [practice-title.ts](/src/practice-title.ts)、シーンの `tick`       |
| [もう一回！](/src/titles/scenes/retry.ts)                                             | 失敗画面の「もう一歩…」が1文字ずつ変わり、練習の目盛りの上へ跳ねる               | `practiceRetry`、練習のBGM                   | [retry-title.ts](/src/retry-title.ts)、[tracks.ts](/src/tracks.ts) |
| [楽曲チャレンジの曲名](/src/titles/scenes/songs.ts)                                   | 開始音の打音で1文字ずつ着地し、曲の1拍目で跳ね、2拍目に★が付く                   | 曲ごとの開始音、課題曲                       | [tracks.ts](/src/tracks.ts)、シーンの `notes`                      |
| [セッションチャレンジ、超セッションチャレンジ](/src/titles/scenes/session.ts)         | 2段が順に着地する。超では「超」が乱入する                                        | BGMの拍に重ねた太鼓2打。超ではさらに大当り音 | [award-title.ts](/src/award-title.ts)、シーンの `beat`             |
| [和楽器セッション](/src/titles/scenes/wagakki.ts)                                     | 漆の文字に金箔が舞いつく                                                         | BGMの拍に重ねた太鼓2打                       | [award-title.ts](/src/award-title.ts)、シーンの `beat`             |
| [ボーナス確定、上位ライブRUSH確定、確定画面のDUAL DRIVE](/src/titles/scenes/fixed.ts) | 虹色の金属を2回打ち込む                                                          | 大当り音2回                                  | [award-title.ts](/src/award-title.ts)                              |
| [BONUS START](/src/titles/scenes/bonus-start.ts)                                      | 赤熱した2語が、始まる曲の1拍目で激突する                                         | `bonusStart`                                 | シーンの最初の揺れ                                                 |
| [ライブRUSH！](/src/titles/scenes/live.ts)                                            | 「ライブ」を1文字ずつ打ち込み、赤熱した「RUSH！」が落ちて金色に冷める            | 突入音                                       | [fanfare.ts](/src/titles/scenes/fanfare.ts)                        |
| [アンコールRUSH！](/src/titles/scenes/encore.ts)                                      | スポットライトが青い幕の前の「アンコール」を照らし、幕が開いて「RUSH！」が現れる | 突入音                                       | [fanfare.ts](/src/titles/scenes/fanfare.ts)                        |
| [超ライブRUSH！](/src/titles/scenes/upper.ts)                                         | 金の「ライブRUSH！」が中央に集まり、「超」が落ちて虹色の文字が続けて着地する     | 突入音                                       | [fanfare.ts](/src/titles/scenes/fanfare.ts)                        |
| [DUAL DRIVE](/src/titles/scenes/dual-drive.ts)                                        | 全文字に雷が落ちて2語が激突し、黄金の雷でもう一度光って飛び去る                  | サイレン、打撃4つ                            | [drive-entry.ts](/src/drive-entry.ts)                              |

音を差し替えたら、右端の場所とシーンの着地の時刻を一緒に直します。

## 守ること

- シーンの `compose` が返す関数は、時刻だけで1コマを決めます。乱数は [scatter](/src/titles/math.ts) を使い、途中の状態を変数に残しません。
  静止画、画面に残る見出しの復元、試験がこの前提で動いています。
- `pose` は、全文字がそろって光に隠れない時刻にします。動きを減らす設定とオートではこのコマを止めて見せ、次のレバーまで残る見出しは再読み込みの後もこのコマから続けます。
- 超セッションチャレンジは、「超」が乱入するまで絵・枠の色・文字・下の予告・音を通常のセッションチャレンジとそろえます。先に違いが見えると、乱入する前に超だと分かってしまいます。
- 「もう一回！」につながる失敗画面では、[練習が続くことを知らせません](/docs/practice.md)。
- 押し順ナビが出るゲームの「BONUS START」は1行にして、ナビの上に出します。2行の「START」はナビに重なります。
- GPU で描けない環境と準備が終わる前は、同じ言葉を [CSS の文字](/src/styles/title-card.css)で同じ長さだけ出し、着地に重ねる打音は鳴らしません。描いた文字と位置や大きさがずれないように、両方を直します。
- 描画が間に合わないときは、[解像度を半分まで下げて](/src/titles/pace.ts)音に合わせます。間に合う状態が約2秒続くたびに1段ずつ戻し、戻してすぐ遅れたら次に戻すまでの間隔を延ばします。
  設定の「演出の画質」が高画質モードなら常に100%、軽量モードなら常に半分の解像度で描きます。
- オートでは曲名と開演の見出しを出しません。

## 見出しを足すとき

1. `src/titles/scenes/` にシーンを書き、[見出しの一覧](/src/titles/titles.ts)に加えます。一覧の順に裏で準備するので、よく出る見出しを前に置きます。
2. 文字の形を目で確かめます。[同梱書体](/docs/balance.md)にない文字は端末の書体で描かれ、エラーも出ません。Dela Gothic One だけは、文字を足して作り直す手順がありません。
3. `node --test test/titles.test.ts` を実行します。この試験は、一覧のすべての見出しの静止画、終わりのコマ、揺れを調べます。
4. [立体の見出しを検査する](/docs/testing.md#立体の見出しを検査する)に沿って、音の時刻と描いた絵を確かめます。
