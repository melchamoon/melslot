export const call = "寄り道はここまで。練習しよう！";

export const daily = `
which-ice #ice %front | M アイス、どっちにしよ？ | = | N 私はいつもの。
dark-out | N 外、すっかり暗いね。 | = | M お店だけ明るい！
new-flavor #ice %front | M 新しい味、出てるかな。 | = | N ちょっと見てみよう。
while-hot %awning | N 冷めないうちに飲もう。 | = | M うん、ここで休憩！
one-bite #share %awning | M 一口交換しない？ | = | N いいよ、どうぞ。
hot-drink %front | N あったかい飲み物もあるね。 | = | M 次はそれにしよっ！
same-ice #ice %front | M:focus …… | N:focus …… | MN:surprise@store-same これ！ | N:shy ……声まで、そろった。
> last *0.6 | M:panic 一本しかない！
bag-hold %bikes | M 袋、片方持って！ | = | N ブランコじゃないよ。 | M:joy ……ちょっとだけ！
> swing *0.5 | N:shy ……せーの。
brain-freeze #ice | N:panic@store-freeze ……きーんって来た。 | = | M:surprise 急いで食べるから！ | N:shy ……おいしくて、つい。
constellation %awning | M:focus 星、つなぐと何かに見える…… | N …… | = | M:joy ナギの寝ぐせ座！
bottle-cap #cap %awning | N ふた、いい音で開けるね。 | = | M:smug しゅわ職人なの！
steam-bun %front | M:joy 肉まん、ひとつ買お！ | N:shy …… | = | N:shy 半分、いい？
receipt-long %bikes | M:surprise レシート、長い！ | = | N:doubt 何をそんなに買ったの。
moth | M 虫も明るい所が好きだね。 | = | N:laugh ここに一匹、緑のが。
magnet #basket %bikes | N:doubt 一個だけって言ったよね。 | M:panic …… | = | M:shy かごが勝手に……
bike-meeting #bike %bikes | N 自転車、並んでるね。 | = | M:joy 自転車たちの集会だ！
choco %front | N:focus …… | M ナギ、そっち限定だよ。 | N:focus …… | N:smug 三つ、確保する。
chair-curb %awning | M:joy 星がよく見える特等席！ | = | N 座ると、お尻冷えるよ。
coffee %awning | M:smug 今日は大人の苦いやつ！ | M:panic …… | = | N はい、お砂糖。
> both *0.35 | N:panic ……私のも、苦い。
microwave %front | M:focus 温め中って、どきどきする。 | N …… | = | M:joy 鳴った！
> ready *0.5 | N:laugh 電話だよ、それ。
cap-fly #cap %awning | N それ、振ってなかった？ | M:smug 平気！ | = | M:panic ……飛んだ。
door-chime | M:joy 入るとき、鳴るの好き！ | = | N 三回目だよ、入るの。
night-sky %awning | N 看板の上、星が見える。 | = | M:joy ボトルで指して、つなご！
magazine | M:sly 今日の占い、覚えてるよ！ | N うん。 | = | M:joy 「隣の人を大事に」だって！
gum | M:focus@store-gum ……ぷくー。 | N:surprise 大きい。 | = | M:panic 顔が消えた！
walking-eat %bikes | N 歩きながらは、開けないよ。 | = | M:smug 匂いをかぐだけ！
sale-sticker %front | M:joy 値引きのシール、発見！ | = | N:focus 二つ買おう。
bread %bikes | N:shy くまの形のパン、買ったよ。 | M:sad 食べられない…… | N:sly じゃあ、私が食べるね。 | M:panic ナギー！
soft-serve #ice | M:joy@store-softserve ソフトクリーム、のっぽ！ | N 傾いてる。 | = | M:panic 支えて支えて！
bike #bike %bikes | N 自転車、いっぱい来たね。 | = | M:sly おいしい時間なんだよ！
gloves-ice #ice %front | N:doubt 寒いのにアイス？ | = | M:smug 寒いと溶けないの！
can-star %awning | M:joy ナギの缶に、星が映ってる！ | = | N:sly 飲んだら、光るかもね。
water %bikes | N 水だけ買ってきた。 | M …… | = | N:sly ……あと、めるのプリン。
bag-back %bikes | M:joy 買い物袋、楽器みたいな音！ | = | N:sigh 卵、入ってるよ。
turn-to-go %front,bikes | N 食べたら帰ろうか。 | = | M:sly ゆっくり食べよっと！
oden %front | N:focus 大根、たまご、ちくわ…… | M:joy おでんの歌だ！ | = | N:shy ……何頼むか、決めてるの。
magnet-nagi #basket *0.3 %bikes | M:doubt この袋、ほとんどナギのだよ。 | N:panic …… | = | N:shy ……ぜんぶ、限定だったの。
saucer #cat %front | N:focus この小さいお皿、ちょうどいいかも。 | = | M:sly ……あの子用？ | N:shy ……さあね。
alone #ice %front | M:shy 一人だと、アイス選べないんだ。 | = | N:sly 二人でも選べてないよ。
`;

export const rare = `
sign-flicker | M:surprise 看板、ちかちかした！ || N:sly 何か言いたいのかな。 || N 虫が止まってただけだね。
! N:sly 練習の時間、って合図かな。 || M:laugh 「練習しろー」だって！
extra | N ひとつ、多く入ってる。 || M:joy おまけだ！　いい予感！ || N 返してきた。お礼言われたよ。
! M:joy 返しに行って、練習ね！ || N:sly いい練習になる予感、かな。
cap | M:surprise ふたの裏に矢印！ || N どっち向き？ | = | M:sly あっち！ || M:laugh 回したら向き変わっちゃった！
! N:sly 指してるのは、練習かな。 || N:laugh あっちは、練習のほうだね。
parked | N 見慣れない車が止まったね。 || M:sly 楽器、積んでるかも！ || N お届け物の車だった。
! M:joy 私たちは、練習へ発車！ || N:focus 私たちも、負けずに練習だね。
two-cups ~near | N:shy 飲み物、二人分買ってきた。 | = | M:surprise 持ち歩くやつだ！ || N:sly 少し歩こうと思って。 || N:shy ……座って飲もうか。
! N:shy 練習に持っていこう。 || M:joy 練習まで、歩こ！
gloves ~near | M:sly 手、あっためとこ！ || N:focus 大事だね、指は。 || M:laugh 肉まんで、あっためただけ！
! N:sly 練習の準備、だね。 || M:joy 温かいうちに、練習しよ！
melting-fast ~hot #ice | M:focus 早く食べちゃお！ | = | N:surprise どうしたの、急に。 || M:sly 食べたら、行くよ！ || M:panic 頭、きーん……！
! M:joy 食べたら、練習したいの！ || N:focus 練習だね。すぐ食べる。
note-wall | N 掲示板に二人組の絵がある。 || M:joy 私たちみたい！ || N 迷子の猫、二匹だったね。
! M:joy 私たちも二人組！　練習だ！ || N:shy じゃあ、二人で練習だね。
cloud-gone | M:joy 雲、どいてくれた！ || N 月明かりで歩けるね。 || N:sad また隠れちゃった。
! N:joy 練習に行く道、明るいね。 || M:joy 練習まで、お月見だ！
map-stand ~near | N 地図の前で、よく止まるね。 | = | M:sly 作戦を立ててるの！ || N:sly その作戦、乗るよ。 || M:laugh 現在地がわからなかった！
! N:sly その作戦、練習でしょ。 || M:joy 作戦名は、今から練習！
bag-tie ~near | M:focus 袋、きゅっと結んだ！ || N もう移動するの？ | = | M:sly ひみつ！ || M:shy お菓子、こぼれないようにね。
! N もう練習に行くんだね。 || N:laugh 顔に「練習」って書いてある。
song-in-shop #hum | N 中で流れてる曲、速いね。 || M:joy 足が前に出ちゃう！ || N 自動扉、開いちゃったね。
! M:joy 練習のテンポだ！　行こ！ || N:laugh 練習のほうに出てるね。
last-sip ~hot | N:focus 飲み終わった？ | = | M:focus あとひとくち。 || N:joy じゃあ、行こっか。 || N:sly おかわり、いる？
! N:focus 飲んだら、練習しよう。 || M:joy うん、練習に！
three-coins | M:surprise 十円玉が縦に立った！ || N 今日は何でもできそうだね。 || M:sad くしゃみで倒れちゃった。
! N:joy 記念に、練習していこうか。 || M:joy 苦手な曲、練習しよ！
look-same ~near #signal | N …… | M:sly ……あっち？ || N:sly ……あっち。 || N:laugh ごみ箱のことだよ。
! N:sly うん。練習のほう。 || M:joy 練習だね。行こ！
cat-visit | M 猫が一回、振り返った！ || N ついてこいって顔だね。 || N 塀の上は、行けないな。
! N:laugh 練習、聴いていくかな。行こう。 || M:joy 練習までついてこ！
hood ~hot | N:focus …… | M:surprise ナギがフードかぶった！ || N:sly 見つからないようにね。 || N:shy 寒かっただけ。
! N:focus 練習に、集中したくて。 || M:sly ひみつの練習だ！
crossing | N 信号、ずっと青だね。 || M:joy 今のうちだ！ || M:laugh 着く前に赤になった！
! M:joy 練習まで、まっすぐ行こ！ || N:focus うん。渡ったら、練習だね。
hot-can | M:joy あったかい缶、当てるね！ || N:shy ……目が覚めた。どこ行く？ || N:shy ……眠くなってきた。
! N:shy 指、動くよ。練習しよう。 || M:joy 練習！　目が覚めるやつ！
light-line ~near | M:focus 明かり、道の奥まで続いてる。 || N:sly 端まで行ってみようか。 || N 三本目で、引き返したね。
! N:focus あの先で、練習しようか。 || M:joy 端まで行ったら、練習ね！
lid ~hot | M:focus ナギ。明日の分も食べて。 | = | N:surprise 力、いるの？ || M:joy すっごくいる！ || M:shy 全部、私が食べちゃった。
! M:joy いるよ！　練習だもん！ || N:joy じゃあ、練習で出そう。
door-open | N 誰もいないのに、扉が開いた。 || M:sly お先にどうぞ、だって！ || N:laugh める、足が出てたよ。
! M:joy 練習にどうぞ、だって！ || N:sly じゃあ、練習に行こうか。
gaze ~hot #signal | M:focus@invite-eyes …… | = | N:focus …… | N:sly ……食べ終わった？ || M:focus うん。いつでも！ || N:shy ……デザート、忘れてた。
! M:focus ……練習、いく？ || N:focus よし、今から練習。
`;
