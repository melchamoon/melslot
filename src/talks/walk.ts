export const daily = `
stairs #stairs | M 階段、下りる音もリズムだ！ | = | N 最後の段だけ違うね。
sunset | N 夕焼け、きれいだね。 | = | M ちょっと立ち止まろ。
earworm #hum | M 今日のあの曲、耳に残ってる。 | = | N 私も口ずさんでた。
stride #step | N 歩幅、同じになってるよ。 | = | M:joy ほんとだ、せーの！
long-road | M この道、いつもより長く感じる。 | = | N 話してたらすぐだよ。
see-you #goodbye | N また明日ね。 | = | M うん！　気をつけて！
white-line #step | M:joy@walk-line-1 白い線だけで帰るよ！ | N …… | M:panic@walk-line-2 ……切れてる。 | N:laugh 迂回路、こちらです。
> bridge *0.6 | N:sly 足、置いとくね。 / M:joy 橋ができた！
> shoes *0.35 | N:shy@walk-line-3 一歩だけ、どうぞ。
shadow-long | M:joy 影、足ながーい！ | = | N:sly 本人は？ | M:doubt 聞かないで。
shadow-hand | N:shy@walk-shadow 影だけ、手つないでる。 | = | M:joy ほんとだ！
> only *0.35 | M:shy ……影だけ？
pebble | M:focus この石、家まで蹴ってく。 | N …… | M:panic …… | N:laugh 溝に帰ったね。
> next *0.35 | N:smug はい、次の石。
cat #cat | M:surprise 猫！ | N:focus しーっ…… | = | M:sad 目が合ったのに行っちゃった。
> follow *0.5 | N:shy ……私のほうに来た。
dinner | N どこかの家、カレーだ。 | = | M:joy うちもカレーがいい！
signal | N 赤だよ。 | = | M:focus 足踏みで待つ！ | N:laugh 青になったよ。
detour | M:sly こっち、近道！ | N …… | = | N:sigh さっきの角に戻ったね。
slope | M:panic 坂、きつい…… | = | N 押してあげる。 | M:joy 楽ちん！　もう一回！
pole | M:sly 次の電柱まで競走！ | N:focus …… | N:smug 着いたよ。 | M:doubt 返事してから走って！
vending | N 自販機、あったかいのある。 | = | M 半分こ、する？ | N:shy ……する。
moon | N もう月が出てる。 | = | M:joy ついてくるよ、あの月！
bag-swap | M:joy かばん、交換しよ！ | N …… | = | N:panic 何これ、重い。
leaf | N:laugh 頭に葉っぱ、ついてる。 | = | M:smug 新しい髪飾り！
bridge | M:joy 橋の上、風が歌ってる！ | = | N:sly める、音程つられてるよ。
corner #goodbye | N ここで曲がるね。 | M:sad …… | = | N:shy ……もう一つ先で曲がろうかな。
backward | M:smug 後ろ歩きもできるよ！ | N:focus 三歩先、段差。 | = | M:joy ナギがいれば平気！
manhole | M マンホールの上、いい音しそう。 | N:doubt 跳ばないよ。 | = | N:shy ……一回だけね。
phone-map | N@walk-map 地図、逆さまに見てない？ | = | M:smug 世界のほうが逆さなの！
star | M:joy 一番星、見つけた！ | = | N あれ、飛行機。 | M:sad じゃあ二番星さがす。
laundry | N あの家、まだ干してるね。 | = | M:joy シャツが手を振ってる！
dog | M:joy 犬がこっち見た！ | = | N:sly 仲間だと思ったのかな。
cold | N:shy 手、冷えるね。 | = | M:joy ポケット、片方貸すよ！
shoelace | N:focus 止まって。靴ひも。 | = | M:shy ナギ、いつも見つけるね。
silent | N …… | M …… | = | N:shy こういうの、いいね。
song-end | M 曲が終わるまで歩こ。 | N いいよ。 | = | N:sly ……これ、終わらない曲でしょ。
rain-drop | M:surprise 今、ぽつってきた！ | = | N:focus 走る？ | M:joy 濡れたら半分こ！
sigh | N:sigh ふう…… | M:surprise 幸せ逃げるよ！ | = | N:laugh 吸い直した。
pudding | M:focus 帰ったらプリンがある。 | = | N 走る理由、できたね。
quiz | N:sly ここで問題です。 | M:focus はい！ | N:focus 私は今、何が食べたい？ | M:smug 私と同じもの！
cat-nagi #cat *0.3 | N:shy ……にゃあ。 | M:surprise ナギが猫語！？ | N:panic …… | N:shy ……忘れて。
half-listen | N:shy はい、片耳どうぞ。 | = | M:joy ……これ、好き！ | N:smug 知ってた。
noisy | M:shy 私、うるさくない？ | N:sly うるさいよ。 | = | N:shy ……静かだと、ちょっと寂しいけど。
`;

export const rare = `
fork ~near | M:sly 分かれ道だよ、ナギ。 | = | N いつもは右だね。 || M:joy じゃあ、左！ || N:laugh 行き止まり。右に戻ろう。
petals | N 花びら、ここから続いてる。 || M:joy たどっていこ！ || N 花屋さんの前に着いたね。
wind-hat | M:surprise 帽子が飛んできた！ || N:focus 持ち主、あっちかな。 || N:joy 無事に渡せたね。
beat ~near #tap | N:focus 今の足音、三人分なかった？ | = | M:surprise えっ。 || M:focus 後ろ、せーので見よ！ || M:laugh かばんの金具だった！
bird | M 鳥が一斉に飛んだ！ || N:surprise 向こうで何かあったかな。 || N 夕方の点呼だったみたい。
lamp ~near | N:surprise 街灯、一本ずつ点いてく。 || M:joy 追いかけよ！ || M:joy 最後の一本、間に合った！
stop ~hot | N:focus める、止まって。 | = | M:surprise ……なに？ || N:shy 今から、もう一か所行かない？ || N:laugh ポストに寄るだけ。
door | M:sly あの細い道、前からあった？ || N 初めて見るね。 | = | M:joy 入ってみよ！ || N いつもの道の裏だったね。
bell-far | N どこかで鐘が鳴ってる。 || M:sly 呼ばれてる気がする！ || N 五時のお知らせだったね。
call ~near #echo | M:joy おーい！ | N:focus ……おーい。 || M:surprise 今、返事が三つあった！ || N:laugh 向かいの犬だった。
turn ~hot | M:focus …… | N:doubt ……める？ | = | M:focus@walk-turn 今日はまだ帰らない。 || N:sly 奇遇だね。私も。 || M:shy ……おなか鳴ったから帰ろ。
note | N 塀に小さい矢印がある。 || M:sly 秘密の道しるべ！ || N 工事の印だったよ。
umbrella | N 傘、忘れてきたかも。 || M:joy 取りに戻ろ！　二人で！ || N:shy かばんに入ってた。
trade ~near | M:sly 行き先、私が決めていい？ | = | N:sly 一回だけね。 || M:joy やった！　目つぶって！ || N:laugh 目を開けたら、同じ道。
smell | M:joy いい匂いがする！ || N 風上、あっちだね。 || M:sad お店、今日はお休みだった。
stair-count #stairs | N この石段、数えたことある？ || M:joy 今日が初めて！ || N:doubt 途中で数、合わなくなったね。
run ~hot | N:sly 走ったら、間に合うかな。 | = | M:surprise 何に！？ || N:sly 走ればわかるよ。 || N:laugh 夕焼けには、間に合った。
heel | M 靴の音、今日は軽い！ || N 遠くまで行けそうだね。 || M:joy 遠回りの角、三つ曲がった！
cloud | M:joy 雲が太鼓の形！ || N あっちはギターだね。 || N ほどけて、羊になった。
secret ~near #signal | M:sly 耳、貸して。 | N …… | = | N:surprise ……ほんとに？ || M:sly しーっ。ついてきて。 || N:laugh 新しい花壇、教えてくれたね。
twilight ~hot | M:focus ナギ、時間ある？　いっぱい。 | = | N:shy ……いっぱい、ある。 || M:joy じゃあ寄ってこ！ || M:shy 寄り道、立ち話で終わっちゃった。
window | N あの窓から音がしたね。 || M:focus ピアノ……かな！ || N 練習中だ。静かに通ろう。
gaze ~hot #signal | N:focus@invite-eyes …… | M:focus …… | = | N:focus ……まだ、帰らないよね。 || M:joy うん、帰らない！ || N:laugh まず、信号渡ろうか。
`;
