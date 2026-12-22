export const daily = `
light-stick | M このスティック、軽い！ | = | N 振った感じはどう？
picks #pick | N ピック、色がいっぱい。 | = | M 同じ形でも違うんだね。
red-drum | M このドラム、いい色！ | = | N よく見つけたね。
strings | N 弦、そろそろ替えようかな。 | = | M 一緒に選ぼ！
grip | M グリップ、手になじむね。 | = | N 長く使えそうだね。
looking | N 見るだけでも楽しい。 | = | M つい長居しちゃうね！
price | N:smug@instruments-pose …… | M:joy 似合う！　すごく似合う！ | N:panic@instruments-price ……。 | N:shy そっと、戻そう。
> dream *0.6 | N:focus ……いつか、迎えに来る。 / M:joy その日、ついてく！
> coins *0.35 | M:focus@instruments-coins あと、いくら？ / N:shy ……ほぼ全部。
cowbell | M:surprise この四角いの、なに！？ | = | N カウベルだよ。 | M:joy 牛、来るかな！
> moo *0.5 | N:sly ……もー。 / M:laugh ナギが来た！
tuner | N:focus …… | M ナギ、息してる？ | N:focus …… | N:joy 合った。
> sneeze *0.35 | N:panic ……くしゃみ、出そう。
sample-song | M:sly 試し弾き、あれ弾いて！ | N:shy お店では静かに。 | = | N:sly ……ちょっとだけ。
cymbal #cymbal | M:sly 一回だけ、しゃーんって…… | N:doubt 一回で済む？ | = | M:shy ……済みません。
case | N このケース、丈夫そう。 | = | M:joy 私、入れそう！ | N:sigh 入らないで。
tiny | M:joy 小さいギターだ！ | = | N ウクレレだね。 | M:sly ギターの赤ちゃん！
rack | N 壁一面、ギターだ。 | M …… | N …… | M:laugh ナギ、まばたきして！
smell | N:shy 木のいい匂いがする。 | = | M:joy ナギ、森の顔してる！
shaker | M:joy しゃかしゃか！ | = | N:doubt それ、値札が鳴ってる。
tambourine | N:focus@instruments-tambourine …… | M:surprise ナギがタンバリン！ | N:focus …… | N:smug 意外と奥が深い。
strap | N ストラップ、長さどう？ | = | M:joy もっと下！　もっと！ | N:laugh 膝で弾くことになる。
pedal | M:joy ペダル踏んでいい？ | = | N 足、もう乗ってるよ。
capo | M 洗濯ばさみ、売ってるよ！ | = | N カポだよ。 | M:sly 靴下も留められる？
gloves | M:smug 手袋、かっこいい！ | N …… | = | N:doubt 値札、振り回してるよ。
staff | N:shy 店員さん、詳しいね。 | = | M:joy ナギ、一時間しゃべってたよ！
bargain | M:surprise 半額の箱だ！ | = | N:focus どいて。 | M:surprise ナギが速い！
whisper-amp | N この音、柔らかいね。 | = | M うん。毛布みたい。
sheet | M おたまじゃくしがいっぱい！ | = | N:sly 踊ってるのは、めるの字だよ。
metronome | M:focus …… | N 何見てるの？ | M:focus …… | M:panic 目が、左右に……！
bongo #tap | M:joy ぽこぽこ、いい音！ | N:focus ……ぽこ。 | = | M:joy 参加した！
polish | N:focus 磨き布、どれにしよう。 | = | M:sly くま柄あるよ。 | N:shy ……それ。
stand | M:joy@instruments-stool 椅子、くるくる回る！ | N …… | = | N:sigh 高さ、変わってるよ。
left-hand | N 左利き用もあるんだ。 | = | M:joy 鏡の国のギター！
earplug | M:joy 耳せん買った！ | N 大事だね。 | M:surprise え？　なに？ | N:laugh 外してから話して。
case-stamp | N ケースに貼るの、探してる。 | = | M:joy ナギの顔のがいい！ | N:shy 売ってないよ。
string-gift | M:shy はい、弦。前に見てたやつ。 | N:surprise …… | = | N:shy ……切れないように弾く。
stick-pair #sticks | M:focus この二本、親友だよ。 | = | N:doubt どうしてわかるの？ | M:smug 転がる速さが同じ！
closing-shop | N そろそろ閉店だって。 | = | M:sad まだ半分も見てない！
talking-drum | M:focus この太鼓、話しかけてくる。 | N …… | = | N:sly 「買って」って？
cymbal-nagi #cymbal *0.3 | N:focus ……一回だけ。 | M:surprise ナギがシンバル！？ | N:focus …… | N:shy ……思ったより、響いた。
`;

export const rare = `
glow | N 奥の棚、ひとつだけ光ってる。 || M:joy 見に行こ！ || N 照明の角度だったね。
pick-drop ~near #pick | M:surprise 今、ピック落ちたよ。 | = | N 私のじゃないな。 || M:sly ナギを呼んでるんだ！ || N お店のだった。戻しておこう。
hum-amp #hum | N アンプ、小さく鳴ってるね。 || M:focus 何か言いたそう！ || N 電源、入りっぱなしだった。
roll ~near #sticks | M:surprise スティックが勝手に転がった！ || N:sly 出口のほうだね。 | = | M:joy ついてこ！ || N:laugh 床、傾いてるみたい。
poster-old | N 古いチラシ、はがれかけてる。 || M:surprise 裏にも何か描いてある！ || N 値引きの計算だったね。
tuning-ear ~near | N:focus 今の音、もう一回。 | = | M:focus こう？ || N:joy それ。続き、聴きたい。 || N 隣の人の試奏だったね。
case-open | M ケースがひとつ開いてる。 || N:focus 中身、どこだろう。 || M:joy 今まさに弾かれてた！
hands-itch ~hot | M:focus 手がうずうずする。 | = | N:sly 奇遇だね。私の手も。 || M:joy じゃあ、もう行くしかない！ || M:laugh 手すりを叩いて落ち着いた！
buy-set ~near | N 替えの弦、二組買うね。 || M:sly 今日使う気でしょ！ || N:shy 予備だよ。予備。
tap-back ~near #tap | M:focus たたん、たん。 || N:surprise 奥から返ってきた。 | = | M:joy 誰かいる！ || N 店員さん、ノリがいいね。
bag-stick ~hot #sticks | N:doubt スティック、もう出してるね。 | = | M:focus いつでもいける。 || N:sly 頼もしい。行こうか。 || N:laugh かばんから出てただけだね。
strap-on ~hot | N:focus 肩、あったまってきた。 | = | M:surprise ナギがその顔！ || M:joy 何か起きるやつだ！ || N:shy 肩こりだったかも。
catalog | M 本に折り目がついてる！ || N ここから先を読めってこと？ || N:laugh ページ、くっついてただけ。
wind-chime | N 飾りが急に鳴ったね。 || M:joy 誰か通ったのかも！ || N 扉、開けっぱなしだった。
number | M:sly 番号札、七番だって！ || N 何の順番だろうね。 || N 修理の受け取りだったよ。
count-in ~near #count | M:focus ワン、ツー…… | = | N:surprise ここで？ || M:sly 続きは外で！ || M:shy 店内ではお静かに、だった。
shine | N このねじ、一本だけ新しい。 || M:sly 大事な所なんだね！ || N 直しながら使ってるんだね。
echo-room #echo | M:joy ここ、声がきれいに響く！ || N:sly もっと響く所、探す？ || M:laugh せきしたら注目された！
owner ~near | N 店長さん、今うなずいたね。 | = | M:surprise 何の合図！？ || N:focus 行っておいで、かな。 || N:laugh うとうとしてるみたい。
box | M 古い箱に「試すな」って！ || N:doubt 試したくなるね。 || N 割れ物だったよ。危ない。
reflect | N 白いギターに夕日が映ってる。 || M:joy 今日の合図だ！ || N 沈むまで、見ちゃったね。
swap-look | M …… | N …… | = | M:sly ……今、見てたでしょ。 || M:joy 同じ棚だったね！ || N:joy 二人とも、磨き布だった。
strum | N:focus 弦が一本、勝手に鳴った。 | = | M:surprise 触ってないのに！ || M:joy 早く弾いてって言ってる！ || N 私の鼻歌につられただけだね。
`;
