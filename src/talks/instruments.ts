export const call = "楽器を見たら、練習したくなる！";

export const daily = `
light-stick %wall,sticks | M このスティック、軽い！ | = | N 振った感じはどう？
picks #pick %wall | N ピック、色がいっぱい。 | = | M 同じ形でも違うんだね。
red-drum %wall,strings | M このドラム、いい色！ | = | N よく見つけたね。
strings %strings | N 弦、そろそろ替えようかな。 | = | M 一緒に選ぼ！
grip %wall,sticks | M グリップ、手になじむね。 | = | N 長く使えそうだね。
looking | N 見るだけでも楽しい。 | = | M つい長居しちゃうね！
price | N:smug@instruments-pose …… | M:joy 似合う！　すごく似合う！ | N:panic@instruments-price ……。 | N:shy そっと、戻そう。
> dream *0.6 | N:focus ……いつか、迎えに来る。 / M:joy その日、ついてく！
> coins *0.35 | M:focus@instruments-coins あと、いくら？ / N:shy ……ほぼ全部。
cowbell %wall,strings | M:surprise この四角いの、なに！？ | = | N カウベルだよ。 | M:joy 牛、来るかな！
> moo *0.5 | N:sly ……もー。 / M:laugh ナギが来た！
tuner %strings | N:focus …… | M ナギ、息してる？ | N:focus …… | N:joy 決めた。
> sneeze *0.35 | N:panic ……くしゃみ、出そう。
sample-song | M:sly 試し弾き、あれ弾いて！ | N:shy お店では静かに。 | = | N:sly ……ちょっとだけ。
cymbal #cymbal %wall | M:sly 一回だけ、しゃーんって…… | N:doubt 一回で済む？ | = | M:shy ……済みません。
case | N このケース、丈夫そう。 | = | M:joy 私、入れそう！ | N:sigh 入らないで。
tiny %wall,strings | M:joy 小さいギターだ！ | = | N ウクレレだね。 | M:sly ギターの赤ちゃん！
rack | N 壁一面、ギターだ。 | M …… | N …… | M:laugh ナギ、まばたきして！
smell | N:shy 木のいい匂いがする。 | = | M:joy ナギ、森の顔してる！
rattle #sticks %wall | M:joy スティック、からころ鳴る！ | = | N:doubt 鳴らすの、買ってからね。
tambourine | N:focus@instruments-tambourine …… | M:surprise ナギがタンバリン！ | N:focus …… | N:smug 意外と奥が深い。
strap %wall,sticks | N ストラップ、長さ迷うな。 | = | M:joy ぐーんと下！　もっと！ | N:laugh 膝で弾くことになる。
pedal %wall | M:joy ペダル踏んでいい？ | = | N 足、もう乗ってるよ。
capo %wall,strings | M 洗濯ばさみ、売ってるよ！ | = | N カポだよ。 | M:sly 靴下も留められる？
gloves %strings | M:smug 手袋、かっこいい！ | N …… | = | N:doubt 値札、ポケットから出てるよ。
staff | N:shy 店員さん、詳しいね。 | = | M:joy ナギ、一時間しゃべってたよ！
bargain | M:surprise 半額の箱だ！ | = | N:focus どいて。 | M:surprise ナギが速い！
whisper-amp | N この音、柔らかいね。 | = | M うん。毛布みたい。
sheet %wall,strings | M おたまじゃくしがいっぱい！ | = | N:sly 泳ぎだしたら、教えてね。
metronome %wall,strings | M:focus …… | N 何見てるの？ | M:focus …… | M:panic 目が、左右に……！
straight #sticks %sticks | M:focus 曲がってないか、確認中…… | = | N:laugh 片目で、寝ちゃわないでね。
polish %wall | N:focus 磨き布、どれにしよう。 | = | M:sly くま柄あるよ。 | N:shy ……それ。
stand | M:joy@instruments-stool 椅子、くるくる回る！ | N …… | = | N:sigh 高さ、変わってるよ。
left-hand | N 左利き用もあるんだ。 | = | M:joy 鏡の国のギター！
earplug | M:joy 耳せん買った！ | N 大事だね。 | M:surprise え？　なに？ | N:laugh 外してから話して。
case-stamp | N ケースに貼るの、探してる。 | = | M:joy ナギの顔のがいい！ | N:shy 売ってないよ。
string-gift %strings | M:shy はい、弦。前に見てたやつ。 | N:surprise …… | = | N:shy ……切れないように弾く。
stick-pair #sticks %wall | M:focus この二本、親友だよ。 | = | N:doubt どうしてわかるの？ | M:smug 転がる速さが同じ！
closing-shop | N そろそろ閉店だって。 | = | M:sad まだ半分も見てない！
talking-drum %strings | M:focus この太鼓、話しかけてくる。 | N …… | = | N:sly 「買って」って？
cymbal-nagi #cymbal *0.3 %wall | N:focus ……一回だけ。 | M:surprise ナギがシンバル！？ | N:focus …… | N:shy ……思ったより、響いた。
`;

export const rare = `
glow | N 奥の棚、ひとつだけ光ってる。 || M:joy 見に行こ！ || N 照明の角度だったね。
! M:joy 私もひらめいた！　練習だ！ || N 見たら、練習に行こうね。
pick-drop ~near #pick | M:surprise 今、ピック落ちたよ。 | = | N 私のじゃないな。 || M:sly ナギを呼んでるんだ！ || N お店のだった。戻しておこう。
! M:sly じゃあ、練習のお告げだ！ || N:sly 練習に、かな。行こうか。
hum-amp #hum | N アンプ、小さく鳴ってるね。 || M:focus 何か言いたそう！ || N 電源、入りっぱなしだった。
! M:joy 練習したいって言ってる！ || N:shy 「練習したい」って。私も。
roll ~near #sticks | M:surprise スティックが勝手に転がった！ || N:sly 出口のほうだね。 | = | M:joy ついてこ！ || N:laugh 床、傾いてるみたい。
! N:laugh 先に練習へ行っちゃうね。 || N:laugh 練習まで、転がっていくかな。
poster-old | N 古いチラシ、はがれかけてる。 || M:surprise 裏にも何か描いてある！ || N 値引きの計算だったね。
! M:joy 私たちのも貼りたい！　練習！ || N:sly 「練習あるのみ」だったり。
tuning-ear ~near | N:focus 今の音、もう一回。 | = | M:focus こう？ || N:joy それ。続き、聴きたい。 || N 隣の人の試奏だったね。
! N:joy それ。練習で聴かせて。 || M:joy じゃあ、続きは練習で！
case-open | M ケースがひとつ開いてる。 || N:focus 中身、どこだろう。 || M:joy 今まさに弾かれてた！
! N:sly 私のも、練習で開けようか。 || M:joy きっと練習中！　私たちも！
hands-itch ~hot | M:focus 手がうずうずする。 | = | N:sly 奇遇だね。私の手も。 || M:joy じゃあ、もう行くしかない！ || M:laugh 手すりを叩いて落ち着いた！
! M:joy それはもう、練習だね！ || N:joy うん。練習するしかない。
buy-set ~near | N 替えの弦、二組買うね。 || M:sly 今日使う気でしょ！ || N:shy 予備だよ。予備。
! M:joy たくさん練習する気だ！ || N:shy ばれた。練習で張り替える。
tap-back ~near #tap | M:focus たたん、たん。 || N:surprise 奥から返ってきた。 | = | M:joy 誰かいる！ || N 店員さん、ノリがいいね。
! N:joy いいね。練習で続けよう。 || N:focus 私たちは、練習で返そう。
bag-stick ~hot #sticks | N:doubt スティック、もう出してるね。 | = | M:focus いつでもいける。 || N:sly 頼もしい。行こうか。 || N:laugh かばんから出てただけだね。
! N:sly じゃあ、今から練習ね。 || M:joy うん！　練習で叩くよ！
strap-on ~hot | N:focus 肩、あったまってきた。 | = | M:surprise ナギがその顔！ || M:joy 何か起きるやつだ！ || N:shy 肩こりだったかも。
! N:smug 練習、いけるよ。 || N:laugh 起きるのは、練習だよ。
catalog | M 本に折り目がついてる！ || N ここから先を読めってこと？ || N:laugh ページ、くっついてただけ。
! N:joy 折り目のところ、練習しよう。 || M:joy ここから先は、練習だよ！
wind-chime | N 飾りが急に鳴ったね。 || M:joy 誰か通ったのかも！ || N 扉、開けっぱなしだった。
! M:joy 「練習がんばれ」だって！ || N 私たちも通って、練習へ。
number | M:sly 番号札、七番だって！ || N 何の順番だろうね。 || N 修理の受け取りだったよ。
! N:sly 練習の順番、来たみたい。 || M:joy 練習の番！　私たちの！
count-in ~near #count | M:focus ワン、ツー…… | = | N:surprise ここで？ || M:sly 続きは外で！ || M:shy 店内ではお静かに、だった。
! M:joy スリー、フォーは練習で！ || N:sly 続きは、練習でやろうか。
shine | N このねじ、一本だけ新しい。 || M:sly 大事な所なんだね！ || N 直しながら使ってるんだね。
! M:joy 私たちも、新しい曲の練習だ！ || N:sly 練習も大事。ほら、行こう。
echo-room #echo | M:joy ここ、声がきれいに響く！ || N:sly もっと響く所、探す？ || M:laugh せきしたら注目された！
! N:joy 練習でも、響かせようか。 || M:joy 練習する部屋がいちばん！
owner ~near | N 店長さん、今うなずいたね。 | = | M:surprise 何の合図！？ || N:focus 行っておいで、かな。 || N:laugh うとうとしてるみたい。
! N:sly 練習しておいで、かな。 || M:joy いってきます！　練習に！
box | M 古い箱に「試すな」って！ || N:doubt 試したくなるね。 || N 割れ物だったよ。危ない。
! N:sly 試すなら、練習のほうだね。 || M:joy 練習で思いっきり試そ！
reflect | N 白いギターに日が差してる。 || M:joy 今日の合図だ！ || N 日が動くまで、見ちゃったね。
! M:joy ナギのも鳴らそ！　練習！ || N:focus うん。練習に行こう。
swap-look | M …… | N …… | = | M:sly ……今、見てたでしょ。 || M:joy 同じ棚だったね！ || N:joy 二人とも、磨き布だった。
! M:sly ……練習したくなった？ || N:shy 練習したいのも、同じだね。
strum | N:focus 弦が一本、勝手に鳴った。 | = | M:surprise 触ってないのに！ || M:joy 早く弾いてって言ってる！ || N 私の鼻歌につられただけだね。
! N:sly 練習したいんだ、きっと。 || N:joy うん。練習で弾こう。
`;
