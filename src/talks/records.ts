export const call = "いい曲ばかりで、練習したくなる！";

export const daily = `
jacket %jackets,crate | N このジャケット、気になる。 | = | M どんな音がするんだろ？
by-picture %jackets,crate | M 絵だけで選んでみようよ。 | = | N いいね、一枚ずつ。
old-discs %jackets,crate | N 古い盤もきれいに並んでる。 | = | M 大事にされてるね。
for-nagi %jackets,crate | M このアルバム、ナギ好きそう。 | = | N ふふ、分かってるね。
back-cover %jackets | N 裏の絵もいいな。 | = | M 本みたいだね！
at-home | M 家でゆっくり聴きたいな。 | = | N 感想、聞かせてね。
face-swap | M:sly@records-swap ナギ、似合う？ | N:smug める、似合う？ | M:doubt …… | N:laugh 声が逆だね。
> back *0.6 | M:panic どっちが私！？
sorted %crate | N:focus 棚、一枚だけ順番が違う。 | = | M:surprise 気づくの、すごい！ | N:shy ……直しておいた。
dig #sticks %crate | M:joy 掘り出し物の箱だ！ | N …… | M:focus …… | N:laugh 頭まで入ってるよ。
listen-in | N:focus@records-listen …… | M ナギ、もう一時間経ったよ。 | N:focus …… | M:laugh だめだ、帰ってこない。
> peek *0.5 | N:shy ……半分、聴く？
round %turntable | M:joy 丸くて黒くて、おいしそう！ | = | N:doubt 海苔じゃないよ。
needle %turntable | N 針を落とす瞬間、好き。 | M:focus …… | N …… | M:joy 来た！　ぷつぷつ！
> power *0.35 | N:shy ……電源、入れてない。
hole %turntable | M 真ん中の穴、何のため？ | = | N のぞくためじゃないよ。
spin-eye #dizzy %turntable | M:joy 回ってるの見てると…… | N …… | = | N:laugh 首も回ってるよ。
owner-cat | N:shy 看板猫だ。 | M:joy どこ！？ | = | N:laugh 声で逃げた。
cover-pose | M:smug@records-pose このポーズ、できるよ！ | N:doubt …… | = | N:sigh 後ろの棚、気をつけて。
long-title %jackets,crate | M:focus 題名が長くて読めない！ | = | N 息つぎ、三回いるね。
sleeve-text %jackets,crate | N 解説、小さい字だね。 | = | M:joy 読んで！　寝る前みたいに！
two-same %crate | M:surprise 同じのが二枚ある！ | N …… | = | N:shy ……おそろいにする？
genre | N どの棚が落ち着く？ | = | M:joy ナギが止まる棚！
price-guess %jackets,crate | M:sly これ、いくらだと思う？ | N:focus 八百円。 | = | M:surprise ぴったり！
wall | M:joy 壁、ぜんぶ顔だ！ | = | N 見られてるみたいだね。 | M:sly 手、振っとこ。
smell-old %jackets,crate | N 古い紙の匂い、いいね。 | = | M:laugh くしゅん！　……いいね！
headphone-swap | M:joy お店のヘッドホン、ふかふかそう！ | = | N:sly 首のほうが、すねてるよ。
bargain-bin %crate | M:focus 百円の箱は宝の山！ | = | N:doubt 昨日も山だったね。
a-side %turntable | N 裏面の一曲目が好き。 | = | M:joy ひっくり返す係、やる！
needle-dance %turntable | M:joy この針、踊ってるみたい！ | = | N 傷のところで、跳ねてるね。 | M:smug ノリのいい傷だ！
sing-along #hum | M:joy ふんふーん！ | N:shy …… | = | N:sly お店の人も歌ってる。
memory %jackets,crate | N これ、家にあったな。 | = | M:joy ちっちゃいナギも聴いてた？ | N:shy ……踊ってたらしい。
deep-box %crate | M:focus 奥の一枚が、抜けない…… | N …… | N:smug はい、これ。 | M:shy がんばった分、返して！
empty-sleeve %jackets | M:surprise 中身が入ってない！ | = | N 見本だよ。 | M:sad 音、逃げたかと思った。
alphabet | M 「あの歌」って、どこの棚？ | = | N:doubt まず、誰の歌か教えて。
recommend | N 店員さんのおすすめだって。 | = | M:sly 字がもう、ノリノリだね！
drum-solo | M:joy この曲、太鼓が長いんだよ！ | = | N 十分ある……。 | M:joy 短いよ！
last-song | N 閉店の曲、流れてきた。 | = | M:sad この曲も棚にあるかな。
shelf-order | N:focus うちの棚、名前順にしたい。 | = | M:joy 私のは、色順だよ！ | N:panic ……今度、直しに行くね。
hum-nagi #hum *0.3 | N:joy ふん、ふふーん。 | M:sly ナギ、声に出てるよ。 | N:panic …… | M:joy 止めないで！　続き！
first-disc %jackets,turntable | N:shy この盤で、ギター始めたんだ。 | = | M:focus ……ありがとう、この盤。 | N:laugh なんで、めるがお礼言うの。
`;

export const rare = `
hidden | N 棚の奥に、もう一枚あった。 || M:surprise 誰が隠したんだろ！ || N 落ちてただけみたいだね。
! M:joy この曲、練習しよ！ || N:sly 見つけたなら、練習しないと。
insert ~near | M:surprise 中から地図が出てきた！ | = | N 歌詞カードの裏だね。 || M:joy この丸の所、近いよ！ || N:laugh 五十年前のお店だって。
! M:joy じゃあ、歌って練習だ！ || N:sly 練習する所も、近いよ。
skip | N:focus 今、音が飛んだ。 || M:sly 合図かもしれない！ || N 傷だね。そっと戻そう。
! M:joy 練習まで飛んでこ！ || N:sly 練習の合図、にしようか。
same-hand ~near | M:surprise 同じ一枚に手が伸びた！ || N:sly 気が合うね。このあとも？ || M:laugh 取り合いじゃなく、譲り合いに！
! N:joy じゃあ、これを練習しよう。 || M:joy うん！　このあと練習！
stairs-down | N この店、奥があったんだ。 || M:joy 探検だ！ || N 在庫の棚だった。戻ろう。
! M:joy 秘密基地で練習したい！ || N:sly 探検のあとは、練習ね。
live-cover ~near | N:focus このジャケット、演奏中だね。 | = | M:focus ……いいなあ。 || N:sly 見てるだけで、いいの？ || M:shy 買って帰って、ながめるね。
! N:focus 私たちも弾こう。練習で。 || M:focus よくない！　練習する！
request ~near | M:sly 一曲、かけてもらった！ | = | N:surprise ……この曲。 || M:joy 体、動いてきたでしょ！ || N:shy 肩だけ、動いちゃった。
! M:sly 練習したくなるでしょ！ || N:shy うん。練習で動きたい。
date | N 発売日、今日と同じ日だ。 || M:joy 何かが始まる日だ！ || N:joy お祝いに、一曲聴けたね。
! M:joy 今日は、練習の記念日！ || N:sly まずは、練習からだね。
sticker | M:surprise 裏に「まわせ」って書いてる！ || N:doubt ……回す？ || N 盤のことだったね。
! N:sly スティックを？　練習でね。 || M:smug スティックなら練習で回す！
tempo ~near #step | M:focus 足が勝手に合わせてる。 | = | N 私の指も。 || M:joy このまま歩き出せそう！ || M:laugh 棚のまわりを一周した！
! M:joy じゃ、練習で合わせよ！ || N:joy そのまま、練習まで行こう。
look-back ~hot | N:focus める。それ、置いて。 | = | M:surprise えっ、どうしたの？ || N:sly 聴くより、いいことしよう。 || N:laugh まず、おやつ。
! N:focus 練習しよう。今すぐ。 || M:joy 聴くより、練習だね！
missing | N 一枚分、すき間がある。 || M:sly 最近、旅に出たんだね！ || N 会計の人が持ってたよ。
! M:focus いつか私たちの！　練習だ！ || N:laugh 私たちも、練習に出よう。
one-more ~hot #count | M:focus この曲が終わったら、ね。 | = | N:focus うん。終わったら。 || M …… | N:joy ……終わった。行こう。 || M:shy もう一曲始まっちゃった。
! M:shy ……練習、しようね。 || M:joy うん、練習いこ！
shop-bell | N 入り口の飾りが鳴ったね。 || M:sly でも誰もいない……！ || N 猫だったよ。小さいお客さん。
! M:joy 開演の合図だ！　練習だよ！ || N:sly 私たちを、練習に呼んだのかも。
poster-date | M:surprise 小さい会場のチラシだ！ || N:focus ……ここから、近いね。 || N 先月のだったね。
! N:focus ここに立つなら、練習だね。 || M:focus 立ちたい！　練習しよ！
crackle | N ぱちぱちって、たき火みたい。 || M:joy あったまってきた！ || N 終わるまで、聴いていこう。
! M:joy 私たちも熱くなろ！　練習！ || N あったまったら、練習だね。
breath-in ~hot | M:focus 始まる前の、この「すっ」が好き。 | = | N:focus 息を吸う音だね。 || M:sly 私たちも、吸ってみる？ || M:laugh ほこり吸った！
! M:joy 練習でもやろ、「すっ」って！ || N:focus すー……。よし、練習だ。
whisper-shelf | M:sly こっちの棚、静かだね。 || N 内緒話にはいいね。 || N 話す前に、店員さんが来た。
! N:sly 練習で、にぎやかにしようか。 || M:sly 内緒で、練習しちゃお！
spin-coin | N レコードがまだ回ってる。 || M:focus 止まったほうに行こう！ || N:laugh 止まらないね、これ。
! M:joy 終わったら、練習しよ！ || N:sly 練習のほうに止まったね。
label-heart ~near #signal | N 真ん中の絵、手の形だ。 | = | M:joy つなごうってこと！ || N:shy ……ここで？ || M:joy 握手だけしといた！
! N:shy じゃあ、つないで練習に行こう。 || M:joy 練習に行くまで、ずっと！
bag-heavy ~hot | N:doubt 今日は買わないの？ | = | M:focus 両手、空けておきたいの。 || N:sly ……なるほどね。 || M:laugh やっぱり三枚買っちゃった！
! N:sly 練習のため、だね。 || M:joy そう、練習するの！
two-ears | M:joy 半分ずつ聴こ！ || N:focus ……続き、二人で鳴らせそう。 || N 最後まで、聴き入っちゃった。
! N:shy 聴いたら、練習しようか。 || M:joy 鳴らそ！　練習しよ！
last-groove | N:focus 針、最後の溝を回ってる。 | = | M:focus ざっ、ざっ……足音みたい。 || M:sly ついてこいって言ってる！ || N 盤を裏返したら、長居しちゃった。
! N:sly 練習に向かう足音だね。 || N:laugh うん。練習までついてく。
`;
