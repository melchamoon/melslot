export const call = "ここで休んだら、練習しよう！";

export const daily = `
hum-wind #wind | M 風で鼻歌、聞こえない？ | = | N ちゃんと聞こえてるよ。
wide-sky | N 空、広いね。 | = | M 深呼吸したくなる！
grass-wave | M 草が一斉に揺れた！ | = | N 波みたいだね。
stay-here %grass,water | N もう少しここにいようか。 | = | M うん、のんびりしよ。
walk-over | M 向こうまで歩いてみる？ | = | N ゆっくり行こう。
wind-sound #wind | N 風の音、好きだな。 | = | M なんだか曲みたい。
pigeons | M:joy@river-pigeons 初の野外ライブ、満員だよ！ | N:doubt …… | N:doubt 全員、ハトだね。 | M:smug 首でノッてる！
> encore *0.6 | N:surprise ……今、拍手した？ / M:laugh 飛んでった！
> front-row *0.35 | M:doubt@river-cat ……最前列、ちがうよ？
skip-stone %water | M:focus 見てて、水切り！ | N …… | M:sad どぼん。 | N:laugh いい低音。
> nagi *0.5 | N:smug ……四回。
clover %grass | N:focus …… | M 何か探してる？ | N:focus …… | N:shy ……四つ葉、はい。
> hundred *0.35 | N:sigh ……三つ葉、百本目。
roll-down #roll %grass,path | M:joy 土手、転がってくる！ | = | N:sigh 上着、草まみれ。
fish | M:surprise 魚、跳ねた！ | N どこ？ | = | M:joy もう一回お願いします！
boat %water | N 笹舟、どっちが速いかな。 | M:focus …… | N:focus …… | M:laugh 仲良く引っかかった！
duck | M:joy カモの行列だ！ | = | N:laugh いちばん後ろ、めるみたい。
lie-down #sleep | N@river-sky 寝ころぶと、空しかないね。 | M ……うん。 | = | N:laugh 寝た。
echo-river #echo | M:joy やっほー！ | N …… | = | N 山じゃないからね。
> answer *0.35 | N:shy ……やっほー。
bridge-train | M:joy 電車だ！　ごとん、ごとん！ | = | N 三連符だね。
dandelion %grass | M:focus ふーっ！ | = | N:doubt@river-dandelion ぜんぶ私に来た。 | M:laugh 春の人だ！
kite | M:surprise 凧、高い！ | N …… | = | N:shy ……やってみたいな。
shoes-off %water | M:joy 裸足、気持ちいい！ | N:doubt 冷たくない？ | = | M:panic 冷たーい！
bug | N:panic@river-bug …… | M:surprise ナギ、固まってる！ | = | N:panic 肩。肩のバッタ、取って。
cloud-shape | M あの雲、くまだ！ | = | N 私には餃子に見える。
stick-float #sticks %water | M:panic スティックが流されてく！ | N:focus …… | = | N:smug はい、間に合った。
reed %grass | M:joy 草笛、鳴るかな！ | M:focus ぷすー…… | = | N:smug ぴー。
sunset-water | N 水の上、きらきらだね。 | = | M ナギの髪も光ってる！
runner %grass,path | M:joy 走ってる人を応援しよ！ | = | N:laugh 手を振り返してくれた。
river-end | M この川、どこまで行くの？ | = | N 海かな。 | M:joy 先に行って待ってて、川！
picnic #share | N 今度、サンドイッチ作ってくるね。 | M:surprise ナギの手作り！ | = | N:shy ……形は、目をつぶって。
shoes-float %water | M:panic 靴が流される！ | N:focus …… | = | N:laugh まだ、岸にあるよ。
count-step | N 向こう岸まで何歩かな。 | = | M:sly 泳いだら？ | N:doubt 歩で聞いたよ。
cap-bottle %water | M:joy 石、太鼓みたいに積めた！ | = | N:focus 触らないで。芸術だから。
nose | M:smug 雨の匂いがする！ | N:doubt 晴れてるよ。 | = | N:surprise ……あ、雲が来た。
ice-water %grass | N 水筒、飲む？ | = | M:joy ぷはー！　生き返る！
gulls | M:sly 鳥に話しかけてみる。 | N うん。 | = | M:smug 「パンある？」だって。
glove-hole %path | M:joy 土手の上、王様気分！ | = | N:sly では王様、お茶を。
evening %grass,water | N そろそろ冷えるね。 | M …… | = | M:shy あと、あの雲が通るまで。
flat-stone %water | M:smug 最高に平らな石、見つけた！ | = | N:doubt それ、おせんべい。 | M:joy いただきます！
roll-nagi #roll *0.3 %grass,path | N:focus ……私も、転がってみる。 | M:surprise ナギが！？ | = | N:panic ……空が、三つある。
same-answer #ice | M:focus 今、何味の気分？　せーの！ | MN:joy バニラ！ | = | N:laugh また、そろったね。
someday | N:focus 小さい所でいいから、立ちたいね。 | M:focus うん。二人で。 | = | N:shy ……緊張したら、手、貸して。
`;

export const rare = `
message | M:surprise 瓶が流れてきた！ || N 中、何か入ってる？ || N:sigh 空き瓶だった。捨ててくるね。
! N:sly 中身は、練習の誘いかな。 || M:laugh 「練習しよう」って手紙！
far-sound ~near | N:focus 橋の下で、誰か弾いてる。 | = | M:surprise ほんとだ！ || M:joy こっちも負けてられない！ || N 帰る準備、してたみたい。
! N:focus 弾きたくなった。練習しよう。 || N:focus うん。練習で返そう。
bird-line | M 鳥が一列に並んだ！ || N 矢印みたいだね。 | = | M:sly 行けってことだ！ || N ばらばらになっちゃった。
! N:laugh 練習に行く列、かな。 || N:joy じゃあ、練習に行かないと。
wind-turn #wind | N 風向き、変わったね。 || M:joy 追い風だ！　行こ！ || N:laugh 髪がすごいことに。
! M:joy 練習の風が吹いてる！ || N:joy 練習まで、押してもらおう。
stand-up ~hot | N:focus ……よし。 | = | M:surprise@river-stand ナギが先に立った！ || N:sly 置いてくよ、める。 || N:shy 伸びをしただけ。
! N:joy ほら、手。練習に行こう。 || M:panic 待って、練習なら行く！
far-light | M 川の向こう、何か光った！ || N:focus もう一回、光ったね。 || N 釣りの人の道具だったよ。
! N:sly 練習の合図、見えたね。 || M:joy 急げってことだ！　練習！
sit-close | N 影、もう届かなくなったね。 || M:joy 次の場所に移ろ！ || M 日なたを追いかけて座った！
! M:joy じゃあ、練習しに行こ！ || N:sly 次は、練習の場所だね。
stone-warm | M この石、まだあったかい！ || N さっきまで誰かいたのかな。 || M:laugh 私が座ってた石だ！
! N:joy 手をあっためて、練習しよう。 || M:joy 先に練習に行ったのかも！
drum-water ~near #tap | M:focus 水の音、六つで一回りだ。 | = | N ……ほんとだ。 || M:joy 重ねたくなってきた！ || N 聴いてるうちに、日が傾いた。
! M:joy 練習で合わせたい！ || N:joy 練習で、重ねてみよう。
rope | N 結び目のある草だ。 || M:sly 目印だよ、これ！ || N:laugh 犬の散歩のあとかな。
! M:joy 練習までの目印だ！ || N:sly じゃあ、練習はあっちだね。
race ~hot #count | M:focus 橋まで走ろ。本気で。 | = | N:sly 本気で？ || M:joy 着いたら、もっと先まで！ || M:panic 三歩で息が切れた……
! M:joy 本気！　そのまま練習まで！ || N:laugh 練習まで走る気だね。
rainbow | N 虹の端っこ、あの辺だね。 || M:joy 見に行けそう！ || N 歩くと、逃げていくね。
! M:surprise 練習する所の上だ！ || N:joy 見ながら、練習に行こう。
call-name ~near | N:shy める。 | M なに？ | = | N:shy ……ううん。 || M:sly 言って。どこか行きたいんでしょ！ || N:shy 呼んでみただけ。
! N:shy ……練習、したいな。 || N:shy ……うん。練習したい。
bike-bell | N 自転車が、ちりんって。 || M:joy 出発の合図だ！ || N:laugh どいて、の合図だったね。
! M:joy 練習、いくよーって！ || N:joy 練習に向けて、出発。
fog | M:surprise 向こう岸がぼんやりしてる！ || N 何か始まりそうだね。 || N 晴れたら、いつもの岸だった。
! N:laugh 練習して、目を覚まそうか。 || M:joy 始まるのは、練習だよ！
fold ~near | N 敷物、もうたたむの？ | = | M:sly 次の予定があるので！ || N:surprise 聞いてないよ。どこ？ || M:joy 反対側の土手でした！
! N:sly 予定、練習でしょ。 || M:laugh 練習！　今決めた！
quiet-look ~near #signal | M …… | N …… | = | N:sly 今、指でリズム取ってたね。 || M:shy ばれた！　もう行こ！ || M:joy 川に合わせてただけ！
! M:shy ……ねえ、練習したくなった。 || N:laugh うん。練習で叩いて。
feather | M:joy 羽根、もらった！ || N 飛べそう？ | = | M:smug 今日なら飛べる！ || N 帽子に飾って、おしまい。
! N:joy 練習のお守りにしよう。 || N:laugh じゃあ、練習まで飛んでって。
clouds-part | N 雲の切れ目から光が来た。 || M:joy 舞台みたい！ || N 主役は、カモだったね。
! M:joy 今だ！　練習しよ！ || N:focus 立つ前に、練習だね。
last-throw ~near | M:focus 五回跳ねたら、行く！ || N:surprise ……五回。跳ねた。 || M:sad 二回だった！
! N:sly 跳ねなくても、練習はするよ。 || M:joy 約束どおり、練習だ！
bag-up ~hot | N:sly めるの荷物、もう持ったよ。 | = | M:surprise 準備がいい！ || N:joy 待ちきれなくて。 || N:shy ……おやつ、出そうと思って。
! N:shy 早く練習したいから。 || M:joy 私も！　練習しよ！
song-river #hum | M:joy 川の歌、作った！ || N:sly 続きは、歩きながら？ || N 二番で終わったね。いい曲。
! N:joy 練習して、完成させよう。 || M:joy ううん、練習しながら！
grass-knock ~near | M:surprise 草が、二回だけ鳴った！ | = | N:focus 風、止んでるのにね。 || N:sly 帰り道、今日は別にする？ || N:laugh 犯人、カエルだったね。
! M:joy じゃあ練習の合図だ！ || M:joy うん、練習のほうへ！
`;
