export const call = "ねえ、そろそろ合わせよう！";

export const daily = `
snare | M スネア、ちょっと高いかな。 | = | N 座って叩いてみて。
steps #stairs | N 旧校舎の階段、また鳴ったね。 | = | M 三段目だけ、いい音！
entrance | M ここの入り、もう一回合わせてみる？ | = | N うん。今度は顔、上げとく。
string | N 弦、一本だけ気になる。 | = | M 今の、ちゃんと合ってたよ！
second-room | M 第二音楽室のこの音が好き。 | = | N 響きが、ちょっと丸いよね。
curtain #wind | N 風、気持ちいいね。 | = | M カーテンも裏拍で揺れてる！
cat #cat | M:surprise@studio-cat 先客がいる！ | N:focus しーっ…… | = | N:laugh ドラムの椅子、取られたね。
> drummer *0.6 | M:sly 今日のドラムは、この子です！
> chair *0.35 | M:doubt@studio-chair ナギ、それいつ買ったの？
piano | N 古いピアノ、ひとつだけ鳴らない。 | = | M:joy そこ、私が手拍子する！
stool | M:joy 椅子の高さ、決まった！ | N …… | = | N:doubt 昨日も同じこと言ってた。
cable | N:panic ケーブル、からまった。 | = | M:joy@studio-cable あやとりなら任せて！ | N:doubt 増えてるよ。
amp-hum #hum | N アンプ、温まってきたね。 | = | M:joy ぶーんって歌ってる！
stick-spin #sticks | M:smug スティック回し、見てて！ | N:focus …… | M:panic …… | N:sigh はい、三本目。
> nagi *0.35 | N:smug こうだよ。……あっ。
tape | N 床に印、つけておいたよ。 | = | M:joy 立つ場所だ！ | N それ、椅子の場所。
chalkboard | M 黒板に太鼓の絵、描きたい！ | = | N:doubt この前のは、おなべだったよ。 | M:sad ……太鼓だったのに。
snack | M:sly 休憩しよっか！ | N:doubt まだ一回も弾いてない。 | = | M:shy 心の準備休憩！
> give-in *0.5 | N:shy ……何味？
warm-hand | N 指、まだ冷たいな。 | = | M:joy はい、カイロ代わり！ | N:shy ……ありがと。
quiet-count #count | M:focus ワン、ツー…… | N:focus …… | N:doubt ……スリーは？ | M:laugh 息、止めてた！
socks-pedal | M:joy 靴下で踏んだら、音やわらかいかな！ | = | N 昨日、穴が開いてたよ。
long-tone | N:focus …… | M まだ伸びてる…… | N:focus …… | N:smug ……はい、おしまい。
window-bird | M:joy 窓の鳥が首振ってる！ | = | N お客さん第一号だね。
bow | M:smug 本番のおじぎ、練習しよ！ | N:focus せーの。 | M:panic@studio-bow 痛っ！ | N:laugh 近すぎたね。
live-map | N 小さいライブハウス、見てきたよ。 | = | M:joy ステージ、どのくらい？ | N この部屋より、少し狭い。
name-tag | M:focus 二人の名前、どう呼ばれるかな。 | = | N 「緑のほう」と「青のほう」。
> green *0.5 | M:joy 覚えやすくて最高！
rest-bar | M:focus 休符って、叩かない練習だよね。 | N …… | M:focus …… | N:laugh 足、動いてる。
notebook | N 練習の記録、つけてる？ | M:smug もちろん！ | = | N:doubt 「おなかすいた」しかない。
first-row | M:joy 一列目に、くま座らせた！ | = | N 目が合うと緊張するね。
swap-seat | N:sly 太鼓、今度叩かせて。 | = | M:surprise だめ！　私の席、取られちゃう！
guitar-try | M:focus ギターって、指が足りないよね。 | = | N:doubt 足の指は使わないよ。
dust-light | N:shy ほこり、光ってきれいだね。 | = | M:laugh ……へくしゅ！
sign-hand | M:sly ナギのサイン、考えた！ | N …… | = | N:shy 練習、しておこうかな。
echo-clap #echo | M:joy 手をたたくと返ってくる！ | N:focus ……ぱん。 | = | M:laugh 二人なのに満員だ！
towel | N 汗、すごいよ。 | = | M:smug 頑張った印！ | N:sigh 今来たばかりだよね。
metro-walk | N:focus 足踏みしながら数えると、ずれない。 | = | M:joy じゃあ、右足は任せて！
bag-pillow #sleep | M:shy さっき、ここで寝ちゃった。 | N:doubt ……太鼓の上で？ | = | M:joy 夢でも叩いてた！
door-draft | N さっき、扉に挟まってたね。 | = | M:joy 太鼓と一緒に入場したの！
last-beat #tap | M:sly 最後だけお願い！ | = | N:focus ……トン。 | M:joy それそれ！　完璧！
first-time | M:shy 最初、全然合わなかったよね。 | = | N うん。……でも、楽しかった。
`;

export const rare = `
fill | N あれ、今のフィル… | = | M へへ、昨日の夜に考えた！
! N:joy それ、合わせてみよう！
face | M ナギ、今の顔いい！ | = | N え、弾いてただけだよ。
! M:joy その顔のまま、合わせよ！
amp-up | N アンプ、少し上げるね。 | = | M じゃあ、こっちも強く！
! N:joy 全開で、合わせよう！
roll | M 見て、片手でロール！ | M あっ、飛んでった！ | N はい。ナイスキャッチ。
! M:joy 今度は両手で、せーの！
pick #pick | N ピックが一枚、消えた。 | = | M あ、靴の裏！
! N:laugh あった。さあ、合わせよう！
rushing | M また走っちゃった… | M 一拍、ちょうだい。 | N うん。私の音、聴いて。
! M:focus 今度こそ、合わせるよ！
new-string | N この弦、張り替えたよ。 | = | M いい音。私も鳴らそう！
! N:joy じゃあ一緒に、せーの！
hair | M あ、髪が引っかかった！ | = | N じっとして。私が直す。
! M:joy 取れた！　さあ、合わせよ！
same-mistake | N:surprise 今、二人とも間違えたね。 | = | M:joy 同じ所で！　むしろすごい！
! N:laugh 頭から、合わせてみよう！
one-breath | M:focus 今の入り、ぴったりだった。 | N:shy …… | = | N:joy もう一回、確かめよう。
! M:joy もう一回、せーの！
floor-shake | N:surprise 床、震えた？ | = | M:smug 右足、育ってきた！
! N:joy その右足に、合わせるよ！
hum-part #hum | N:focus そこ、口で歌ってみて。 | M:joy どん、たたっ！ | = | N:joy それに合わせる。
! N:joy それに合わせる。せーの！
new-ending | M:sly 終わり方、変えてみない？ | = | N:sly ちょうど同じこと考えてた。
! M:joy じゃあ試そ！　せーの！
hot-hands | N:surprise 手、湯気出てない？ | = | M:joy まだまだ叩ける！
! N:joy 冷めないうちに、合わせよう！
listen-back | M:focus 今の音、耳に残ってる。 | = | N:shy ……私も。忘れないうちに。
! M:joy うん、もう一度合わせよ！
stage-look #signal | N:focus 今、見なくても合ったね。 | = | M:joy 背中に目がついた！
! N:laugh もう一回、合わせてみよう！
`;
