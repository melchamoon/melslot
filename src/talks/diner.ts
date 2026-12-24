export const call = "食べたら、練習しに行こう！";

export const daily = `
table-beat #tap %seat | M 机、トントン、タン！ | = | N 最後だけ、トン。
straw-color %drinks | N ストローの色、選べるね。 | = | M 私はこっち！
fries #share %seat,menu | M ポテト、一緒に食べよ。 | = | N じゃあ半分こね。
seat %seat,menu | N ここの席、落ち着くね。 | = | M ずっと話せちゃう！
last-beat #tap %seat | M もう一回、最後の一拍！ | = | N ふふ、ぴったり。
refill %seat | N ドリンク、おかわりする？ | = | M ちょっとだけ！
potato #potato | M:sly@potato-reach ナギ、ちょっとあっち見て！ | N:doubt ……。 | M:panic@potato-caught ……。 | N:sigh 普通に一個ちょうだいって言えば？
> all *0.7 | N:sigh ……もう全部食べていいよ。 / M:joy やったー！
menu #menu %menu | M:focus メニュー、全部おいしそう。 | N …… | N …… | N:laugh 店員さん、三回目だよ。
mix %drinks | M:smug 飲み物、ぜんぶ混ぜてみよ！ | N:doubt 何色になるの、それ。 | = | M:panic ……味も、その色かも。
> good *0.35 | M:joy おいしい色に決まってる！
pepper %menu | M:smug いちばん辛いの、頼む！ | = | N 水、もう置いてあるよ。 | M:shy 読まれてた！
kids-flag | M:joy@diner-flag 旗、立ってる！ | = | N:doubt それ、お子さま用だよ。 | M:smug 心は旗つき！
pour %drinks | N:focus …… | M:surprise ナギ、注ぐの上手！ | = | N:laugh 押してるだけだよ。
nagi-cheek %menu | M:laugh ほっぺ、机のあとがついてる。 | = | N:shy ……どっち？ | M:sly 両方！
glass-song | N:focus@diner-glass …… | M:surprise グラス、鳴らしてる！ | N:focus …… | N:shy ……見てた？
quiet-spoon %seat | M:panic スプーン落とした！ | = | N 今の、いい響きだったね。
bill %seat | N お会計、どうする？ | M:focus …… | = | M:panic 財布、昨日の上着だ。
tomato #share %menu | N これ、トマト入ってる？ | = | M ナギ、苦手だっけ？ | N:shy ……知らないふりして。
window-seat %seat,menu | M:joy 窓の外、犬が踊ってる！ | = | N 散歩、急いでるだけだよ。
sleepy #sleep %seat | N:shy おなかいっぱいだと眠いね。 | = | M:sly 肩、貸すよ。
brim %drinks | M:focus まだ入る、まだ入る…… | N …… | = | N:laugh まだ氷しか入ってないよ。
button %menu | M:sly このボタン、押していい？ | N 注文、決まった？ | = | M:panic まだ！　もう押した！
napkin %menu | N:focus …… | M 何折ってるの？ | N:smug 白鳥。 | M:surprise 飛びそう！
ice %seat,drinks | M:joy 氷だけで一曲できるよ！ | = | N:sigh 溶けたら静かになるね。
last-dish #menu %menu | M:focus 最後の一品が、決まらない…… | N …… | = | N:focus はい、あみだくじ。
> rival *0.5 | N:sly その一品、私もねらってる。
choosing #menu %menu | M:panic 話しかけないで。選んでる。 | = | N:joy がんばれ、その調子。
seconds %seat,menu | M:sly デザートは別腹だよね！ | = | N:doubt 何個目の別腹？
order-same %menu,drinks | N 同じものにしようかな。 | = | M:joy じゃあ私、違うのにする！ | N 半分こ、狙ってるね。
ketchup | M:joy@diner-ketchup ケチャップで顔描いた！ | N …… | = | N:laugh ……私でしょ、これ。
late-food %seat | M:sad 料理、まだかな…… | = | N さっき頼んだばかりだよ。
straw-bag %seat | N:focus ふっ。 | M:surprise 袋が飛んできた！ | N …… | N:sly 風、強いね。
coat %seat,menu | N 上着、冷えるなら貸すよ。 | = | M:joy ホットココアもください！ | N:sigh そっちなんだ。
birthday | M:joy 知らない人の誕生日だ！ | = | N:joy 一緒に拍手しよう。
second-cup %drinks | N:doubt もう一つは、誰が飲むの？ | = | M:smug あとで来る私！
after-you %drinks | N ボタン、お先にどうぞ。 | M ナギこそ、どうぞ。 | N …… | M:laugh 氷、溶けちゃうよ！
hours | N もうこんな時間。 | = | M:surprise さっき来たのに！
potato-turn #potato *0.3 | N@potato-point める、ちょっとあっち見て。 | M:joy えっ、どこどこ？ | M:surprise@potato-stolen ……あっ。 | N:smug ……こうやるんだよ。
karaage #share | M@diner-karaage 最後の唐揚げ、ナギどうぞ。 | N:shy いや、めるが食べて。 | MN:panic ……あ。 | N:laugh 半分に切ろうか。
tired | M ナギ、今日ちょっと疲れてる？ | N:surprise …… | = | N:shy ……なんでわかるの。
`;

export const rare = `
receipt | N 伝票の裏、何か描いてある。 || M:sly 暗号だ！　解こう！ || N:laugh お店の人の似顔絵だった。
! M:sly 「練習せよ」って暗号だ！ || N:smug 正解は……「練習」だね。
steam-heart | M:surprise 窓の曇りに矢印が！ || N:sly 外を指してるね。 || M:shy さっき私が描いたやつだ。
! N:sly 練習に行く向き、だね。 || M:joy 矢印の先は、練習だ！
three-taps ~near #tap | N:focus とん、とん。 | M:surprise ナギから！？ || M:focus とん、とん、たん！ | = | N:sly 決まりだね。 || N:joy おかわりの合図、通じた。
! N:shy 練習したいの、伝わった？ || M:joy うん！　練習に決まり！
fast-eat ~near | N:doubt 今日、食べるの早いね。 || M:sly このあと、体力いるから！ || M:sad 食べすぎて動けない……
! M:joy 早く練習したいの！ || N:sly 練習する気だね。行こう。
empty-seat | N 奥の席、予約の札がある。 || M:sly 誰が来るんだろ！ || N 家族連れだったね。楽しそう。
! M:joy 私たちは、練習の予約！ || N:sly さあね。私たちは、練習だよ。
coin-tail ~near | M:sly 表が出たら寄り道！ | = | N 裏だったら？ || M:joy 裏も、寄り道！ || N:laugh 立ったね、コイン。
! M:sly 裏が出たら、練習！ || N:laugh じゃあ、練習に寄ろうか。
spoon | M:joy スプーンに外が映ってる！ || N:sly 出かけたい顔も映ってる。 || M:laugh 逆さまの私だった！
! N:sly 練習したい顔も映ってる。 || M:laugh 練習したい顔だよ、それ！
finish ~hot | N:focus ごちそうさま。……行こうか。 | = | M:surprise どこに！？ || N:sly 食後の運動。 || N:laugh レジまで、だったね。
! N:sly もちろん、練習。 || M:joy 練習だ！　お会計！
jacket ~hot | M:focus ナギ、上着着て。 | = | N:focus もう着てる。 || M:joy さすが！　出発！ || M:shy デザート来るの忘れてた！
! M:joy さすが！　練習いこ！ || N:focus 忘れ物なし。練習へ。
song-shop #hum | N 今流れてる曲、知ってる？ || M:focus 続き、もっと大きい音で…… || N:sad サビの前で終わっちゃった。
! M:joy 知ってる！　練習しよ！ || N:sly 練習なら、鳴らせるよ。
straw-knot | M ストローの袋、結べた！ || N 願いごと、かなうらしいよ。 || M:joy おかわり無料だった！
! N:joy 器用だね。練習も楽しみ。 || M:joy じゃあ、練習したい！
glance ~near #signal | M …… | N …… | = | M:sly 今、同じこと考えた？ || N:sly たぶんね。 || N:laugh 追加のポテトだった。
! M:sly ……練習のこと考えてた？ || M:joy やっぱり！　練習しよ！
seat-warm | N 椅子の下、ピックが落ちてる。 || M:surprise ナギの？ | = | N 私のじゃない。 || N 落とし物、預けてきたよ。
! M:joy 見てたら練習したくなった！ || M:joy じゃあ届けて、私たちは練習！
rain-stop | M:joy 雨、やんだ！ || N 出るなら今だね。 || M:laugh また降ってきた！
! N:joy 今のうちに、練習へ行こう。 || M:joy よし、練習までダッシュ！
cup-tower | M:focus カップ、三段……！ || N:focus 揺らさないで。四段目。 || N:panic 店員さん、すみません。
! N:laugh 集中力は、練習に使おう。 || M:joy その集中、練習でも見たい！
water-ring | N 水の輪、三つ重なった。 || M:joy いいことある印！ || N:laugh コースター、もらえたね。
! M:joy 練習で、音も重ねよ！ || N:joy いい練習に、なりそうだね。
fork-point ~near | M:sly フォークの向き、あっちだ。 | = | N ついていく？ || M:joy 今日はフォークが隊長！ || M:laugh 隊長、下げられちゃった！
! M:joy うん！　練習に出発！ || N:laugh 隊長、練習に行きたいです。
bag-ready ~near | N かばん、もう肩にかけてるね。 || M:joy 足もそわそわしてる！ || N:sly おかわり、来たよ。座ろう。
! M:smug 練習に行く気まんまん！ || N:laugh そわそわは、練習で出そう。
whisper ~hot | N:shy ちょっと、近く来て。 | = | M:shy ……なに？ || N:sly このあと、つきあって。 || N:shy ……口、ソースついてるよ。
! N:shy 練習、しに行かない？ || M:joy 練習だね。もちろん！
sugar | M 角砂糖、一個だけ転がった！ || N:focus 出口のほうに行ったね。 || N:laugh 拾って、おしまい。
! N:laugh 拾ったら、練習に行こうか。 || M:joy 私たちも出て、練習だ！
lamp | N 照明、少し暗くなった？ || M:sly これから何か始まるんだ！ || N 雲が通っただけだね。
! M:joy 練習が始まる合図だ！ || N:sly 練習、かな。行こう。
clock-diner | M:surprise えっ、もうこの時間！ || N:sly まだ間に合うよ。 | = | M:joy だよね！ || M:shy 時計、止まってた。
! N:sly 練習する時間、なくなるよ。 || N:joy 急げば、いっぱい練習できる。
fryer ~near #potato | N 厨房で、いい音がしてる。 | = | M:focus 開演前の拍手みたい！ || N:sly 聞いてたら、動きたくなるね。 || M:joy まずポテト、冷めちゃうよ！
! N:sly じゃあ、練習しておかないと。 || M:joy じゃあ練習で動こ！
`;
