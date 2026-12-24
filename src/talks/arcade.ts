export const call = "いっぱい遊んだし、練習しよう！";

export const daily = `
once-more | M あと一回！ | = | N:doubt それ、さっきも聞いた。
right %prizes | N:focus 右、もうちょっと右。 | = | M 私が？
take-home #plush %aisle,prizes | M この子、連れて帰りたい！ | = | N 部屋に置く場所ある？
> mine *0.35 | N:sly ……私の部屋なら、ある。
close | N さっきの、惜しかったね。 | = | M もうほぼ取れたよ！
waiting %aisle,rest | N 順番待ち、ここでしよう。 | = | M:joy 見てるのも楽しいよね。
looking #plush | M あの子、こっち見てる！ | = | N:laugh 昨日もそう言ってたよ。
wave #plush | M:joy@arcade-wave あ、こっちに手を振ってる！ | = | N …… | N:shy 振ってるの、私。
> both *0.6 | M:laugh じゃあ、両方に振る！
bear-name #plush | M:joy くまに名前つけよ！ | N まだ取れてないよ。 | = | M:smug 先に呼んでおくの。クマ吉！
arm %prizes | M:focus アーム、ぎゅっと！ | M:panic …… | = | N:sigh そっと離したね。
angle %aisle,prizes | N:focus 斜めから見ると、ずれてる。 | = | M:surprise 名探偵だ！
coin #share %aisle,prizes | M 百円玉、あと一つ。 | N やめる？ | M:focus …… | M:joy 横は私、奥はナギね！
glass | M:focus@arcade-glass じーっ…… | = | N:laugh ガラスに、おでこの跡。
> two *0.35 | N:shy ……隣の跡、私の。
neighbor | N 隣の人、上手だね。 | = | M:focus 背中を見て学んでる！
nagi-try %prizes | M:joy ナギもやってみて！ | N:focus …… | = | N:sad 手、離すの早かった。
nagi-hot %aisle,prizes | N:focus もう一回。 | M:surprise …… | N:focus@arcade-hot もう一回。 | M:laugh ナギのほうが本気だ！
rabbit #plush %aisle,prizes | N:shy 白うさぎ、目が合った。 | = | M:sly 好きになったでしょ。 | N:shy ……少しだけ。
big-bag | M:sly 袋、大きいのもらお。 | N 何も取れてないのに？ | = | M:smug 気持ちの準備！
noise | N ここ、声が大きくなるね。 | = | M:surprise え？　なに？ | N:laugh なんでもない。
change %aisle,prizes | M:joy 両替したら重くなった！ | = | N:doubt 軽くなるのも早いよ。
almost %prizes | M:surprise 落ちそう！ | M:focus …… | N:focus …… | M:sad 落ちないんだ！
> drop *0.4 | N:laugh 落ちたの、めるの肩だね。
photo #photo %aisle,prizes | N 写真だけ撮って帰る？ | = | M:joy くま、もっと笑って！
clap %aisle | M:joy 取れた人に拍手しよ！ | N:joy …… | = | N:shy 知らない人に頭下げられた。
empty-hug %rest | N:doubt 両手で持って、どうしたの？ | = | M:smug くまを抱っこする練習！
dizzy %aisle,prizes | M:panic 光がいっぱいで目がまわる。 | = | N ちょっと休憩しよ。
squat %rest | N:doubt 黙って座って、何してるの。 | = | M:focus うさぎの気持ちになってる。
strategy | M:smug 作戦がある！ | N 聞くよ。 | = | M:shy ……がんばる。
counting | N さっきから、数えてる？ | = | M:panic 数えたら負けなの！
ribbon %aisle,prizes | N くまのリボン、赤いね。 | = | M:joy 私とおそろいだ！
imitate %rest | M:joy くまのまね！ | N:doubt …… | = | N:laugh 座り方だけ似てる。
kid %aisle,prizes | N 小さい子が見てるよ。 | M:smug お手本見せるね！ | = | M:sad ……悪いほうのお手本だった。
leaving | M:focus もう帰る。ほんとに帰る。 | N うん。 | = | N:doubt 足、動いてないよ。
who-pulls %aisle | N:shy める、袖引っぱらないで。 | = | M:surprise 引っぱってるの、ナギだよ？
button %prizes | M:joy このボタン、押し心地いい！ | = | N:doubt 押しただけで終わったね。
floor-light %aisle | M:joy 床の光、踏んで歩こ！ | = | N:focus ……青だけね。 | M:laugh ルールが増えた！
sleeping #sleep %aisle,prizes | N このうさぎ、寝てるのかな。 | = | M ……しーっ。 | N:laugh 起こす気で来たのに。
cheer | N:focus@arcade-cheer …… | M:joy フレー、フレー、ナギ！ | N:focus …… | N:shy ……旗、まぶしい。
bear-name-nagi #plush *0.3 %prizes | N:focus ……クマ吉、もう少し右。 | M:surprise ナギ、名前で呼んだ！ | = | N:shy ……移っただけ。
`;

export const rare = `
blink | M:surprise 奥の明かり、ちかっとした！ || N:sly 呼んでるのかもね。 | = | M:joy 行ってみよ！ || N 電球、替えどきだったね。
! N:sly 練習に行く合図、かもね。 || N:sly 行き先が練習なら、いいよ。
turned | N くま、さっきと向きが違う。 || M:joy 出口のほう見てる！ || M:laugh 誰かが遊んだあとだった！
! M:joy 練習に行け、って向きだ！ || N:sly 練習しておいで、だって。
token | M:surprise 足元に見慣れないコイン！ || N 表に星が描いてある。 || N お店の人に届けてきたよ。
! N お店に渡して、練習しようか。 || M:joy いい予感！　練習しよ！
wink ~near #signal | M:sly ナギ、今ウインクした？ | = | N:shy ……目にごみ。 || M:joy 合図だと思ったのに！ | = | N:sly じゃあ、合図で。 || N:laugh ごみ、取れたよ。
! M:sly なら、練習の合図ってことで！ || M:joy やった！　練習の合図！
door | N あの扉、開いてたっけ。 || M:sly 気になるね…… || N 非常口だった。閉めとくね。
! M:joy 練習への入り口かも！ || N:sly 私は、練習が気になるな。
song-far ~near #hum | M:surprise 奥から知ってる曲！ || N:focus この音、近いね。 || M:laugh 自分のヘッドホンだった！
! N:joy 聴いたら、練習したくなるね。 || M:focus 負けてられない！　練習だ！
hand ~near | N:shy 混んできた。手、貸して。 || M:joy このまま、どこまで行く？ || N 空いてる所で、ひと休み。
! M:joy このまま練習に行っちゃお！ || N:shy 練習まで、離さないよ。
last-coin ~near | M:focus 最後の一枚、使わない！ | = | N:surprise 使わないの？ || M:sly もっといいこと思いついた！ || M:shy ……やっぱり使っちゃった。
! M:focus うん。ここからは練習！ || N:sly わかった。練習でしょ。
rabbit-ear | N うさぎの耳、片方立ってる。 || M:joy 何か聞こえたんだ！ || N:laugh 折れてるほうも、かわいいね。
! M:joy 練習の音、聴きたいんだ！ || N:sly 練習に行こうって声、かな。
crowd | M 人だかりができてる！ || N:talk のぞいてみる？ || M:joy 知らない人と喜んじゃった！
! N:focus いつかは私たちも。練習しよう。 || M:joy ううん、練習したくなった！
reflection | N:surprise ガラスに誰か映ってる。 || M:sly 後ろ、まだ見ないで。せーの！ || N:laugh 映ってたの、私たちだね。
! M:laugh 練習したそうな二人だ！ || N:laugh ……練習したい顔が、二つ。
arrow | M:joy 床の矢印、外向いてる！ || N:sly 従ってみる？ || M:laugh 一周して戻ってきた！
! N:sly 練習に行けってことかな。 || M:joy うん！　練習まで一直線！
quit ~hot | N:focus める。ここまでにしよう。 | = | M:surprise えっ、もう？ || N:sly 次に行く所、あるから。 || N:shy ……の前に、あと一回だけ。
! N:focus 練習、したくなったから。 || M:joy わかった、練習だ！
dash ~hot | M:focus ナギ、荷物持った？ | = | N:focus 持った。 || M:joy じゃあ、出発！ || M:panic どこ行くか決めてなかった！
! M:joy よし、練習に出発！ || N:focus 行き先は、練習だね。
rhythm ~near #tap | M:focus 今のアームの音、いいね。 || N:sly うぃん、かしゃん。 || M:laugh まねしてたら終わってた！
! N:sly あのリズム、練習で試そうか。 || M:laugh それ、練習で使お！
ticket | N 上着に何か挟まってる。 || M:surprise 宝の地図！？ || N 買い物のメモだったよ。
! M:joy 練習の予約券だ！ || N:sly 宝物は、練習の先かな。
bear-point ~near #plush | M:surprise くまが指さしてる！ || N:focus ……あっち、だね。 || N:laugh 指の先、お手洗いだった。
! N:sly あっちで練習、だって。 || M:joy よーし、練習しに行こ！
nod ~hot | M:focus …… | N:focus …… | = | M:sly ……ね？ || N:joy 同じこと考えてたね。 || M:shy アイス食べたかっただけ！
! M:sly ……練習、でしょ？ || M:joy うん！　練習しよ！
closing | N お店、静かになってきた。 || M:sly 今なら独り占めだ！ || M:joy 端っこの子にも会えた！
! M:joy じゃあ、練習で鳴らそ！ || N:sly 独り占めより、二人で練習。
warm | M:joy ボタン、まだあったかい。 || N 誰か、いたんだね。 || M:laugh さっきの私だった！
! N 冷めないうちに、練習しよう。 || M:joy 今ごろ練習中かも！　行こ！
pocket ~near | N:sly ポケット、膨らんでるよ。 || M:joy ナギに渡すものがあるの！ || M:shy 帰ってから渡すね。
! M:smug 中身は、練習のおやつ！ || N:shy じゃあ、練習のときに。
breath ~hot | M:focus 深呼吸して。 | = | N:focus すー…… || M:joy よし、行ける顔だ！ || N:laugh くまの前で、何してるんだろ。
! M:joy はい、練習いってみよ！ || N:focus うん。練習、始めよう。
bell ~near | M:surprise 景品の鈴、鳴ったよ！ | = | N:focus ……誰も触ってない。 || M:sly 呼ばれてるね、私たち。 || N:laugh 空調の風だったね。
! M:joy 負けずに鳴らそ！　練習だ！ || N:focus うん。練習の時間だね。
`;
