export const call = "そろそろ、練習に行こう！";

export const daily = `
sit %room-window | M 好きなとこ座って！ | = | N:doubt ……どこに？
poster | N ポスター、また増えた？ | = | M 壁、まだ空いてるから！
listen %bed | M ここのドラム聴いて！ | = | N:sigh そこだけもう五回目。
sticks #sticks | N スティック、何本あるの？ | = | M 数えたことない！
cushion %bed | M そのクッション、貸して？ | = | N 私も使いたいんだけど。
newcomer #plush %bed | N あ、この子…… | = | M うちの新入り！
audience #plush | M:smug@duo-audience 特等席、ぜんぶ埋まった！ | N …… | N:doubt 私たちの席は？ | M:panic ……立ち見！
> floor *0.6 | M:sly うさぎの膝、空いてるよ。
thick-album %album | N:panic このアルバム、もう閉じないよ。 | = | M:smug 閉まったら奇跡なの！
tidy | M:smug 昨日、片づけたんだよ！ | N …… | = | N:doubt どの昨日？
snack-box | M:sly おやつの隠し場所、教えないよ。 | = | N 枕の下でしょ。 | M:panic なんで！？
> moved *0.35 | M:smug 残念、引っ越しました！
bed %bed | M:joy ベッド、ふかふかだよ！ | = | N:shy 私は座布団で…… | N:doubt 靴下が三足出てきた。
photo-wall #photo %album | N この写真、私寝てる。 | = | M:joy お気に入り！
window-cat %room-window | M:joy 窓の外、猫いる！ | N どこ？ | = | N:laugh 植木鉢だよ。
pad #tap %bed | M:joy 練習パッド、叩いてみて！ | N:focus ……とん。 | = | M:joy 才能の音がした！
quilt #hide | M:sly@duo-quilt 布団に隠れたらわかる？ | N …… | N ツインテール、出てる。 | M:laugh しまい忘れた！
headphone | N 首、ずっとヘッドホンだね。 | = | M:joy もう体の一部！
plant %bed,room-window | N 植木、元気だね。 | M:joy 毎朝話しかけてるの！ | = | N:sly それで眠れないんだ、この子。
same-page #photo %album | N:focus …… | M ねえナギ、聞いてる？ | N:focus ……うん。 | M:laugh さっきから、同じページ！
> that-day *0.5 | N:shy ……この日、楽しかったね。
juice %bed | M:joy はい、ナギのジュース！ | = | N:shy ありがと。……くまのシールだ。
alarm | M:panic 目覚まし、五個あるの！ | N 全部鳴る？ | = | M:shy 全部止めて寝てる。
socks %bed,room-window | N:doubt 靴下、左右違うよ。 | = | M:smug 今日はドラとシンバル！
corner %bed,album | M:joy この角、落ち着くでしょ。 | N:shy ……うん。 | = | M:sly 五分で寝るよ、みんな。
lamp | N この明かり、いい色だね。 | = | M:joy 夜はお月さま係なの！
dust %room-window | N:sly 棚の上、拭いていい？ | M:panic そこは歴史が…… | = | N:laugh 歴史、くしゃみ出る。
order | N:focus@duo-order くま、うさぎ、くま…… | = | M:surprise 並べ方、曲になってる！
> right *0.5 | M:laugh ナギのほうが並べたがり！
letter %bed | N この箱、開けてもいい？ | = | M:shy だめ！　……来年ならいい。
spare %bed,room-window | M:joy ナギ用のスリッパ買った！ | N:shy …… | = | N:shy ぴったりだ。
humidifier | M:joy 雲が出る機械！ | = | N 加湿器だね。 | M:sad 夢がない！
desk | N 机、使ってる？ | M:smug もちろん！ | = | N:doubt 荷物置きに？
birdsong | N 鳥の声、よく聞こえるね。 | = | M:joy 屋根の上で歌ってるの！
spider | M:panic ナギ！　黒いのいた！ | N:focus …… | = | N:laugh ヘッドホンの耳あてだよ。
mirror | M:smug@duo-mirror かっこいい顔の練習中！ | N …… | = | N:laugh 眉毛だけ頑張ってる。
swap | N:shy パーカー、いつ返してくれる？ | = | M:joy ナギの匂いがするうちは、だめ！ | N:shy ……早く返して。
lost %bed | M:panic スマホがない！ | N:focus 鳴らすね。 | = | N:sigh 手の中で鳴ってる。
stay | N そろそろ帰ろうかな。 | = | M:sad …… | N:shy ……あと一曲だけね。
dig-out #pick | M:surprise@duo-picks ベッドの下、宝の山だ！ | = | N:focus …… | N:sigh ぜんぶ、私のなくしたピック。
comic-mel *0.3 | M:sad …… | N:surprise 急に静かになったね。 | M:sad …… | M:panic 漫画の続き、買い忘れてた！
family #plush %bed | N:shy ……家族、増えたね。 | = | M:joy 紹介するね！ | N:shy ……よろしく。
wallpaper #photo %bed | N:surprise 待ち受け、この前の写真だ。 | = | M:smug いちばん変な顔のやつ！ | N:shy ……私のも、それ。
first-visit | N 初めて来た日も、散らかってたね。 | = | M:smug 歓迎の飾りつけだよ！
`;

export const rare = `
rattle | M:surprise 窓、かたかた言ってる。 || N 風が誘いに来たのかな。 | = | M:joy お出かけだ！ || N:laugh 窓枠、ゆるんでただけだね。
! N:sly 練習しよう、って聞こえる。 || N:joy 行き先は、練習でどう？
bear-bag ~near #plush | N くまが、座って待ってるよ。 || M:sly 行く気だ、この子！ || M:laugh 昨日の私が座らせてた！
! M:joy 練習について来る気だ！ || N:laugh じゃあ、一緒に練習だね。
sign ~near #signal | M:sly 窓が光ったら合図ね。 | = | N:sly ……光ってる。 || M:joy 今日だよ、ナギ！ || N:laugh ただの、いいお天気だったね。
! M:joy じゃあ、今すぐ練習だ！ || N:joy うん。今日は、練習の日。
shoes ~near | N:doubt もう靴、持ってきてるの？ || M:joy いつでも出られるように！ || M:sly 履いてみただけ！
! M:joy 練習に行きたくて！ || N:sly それなら、今から練習だね。
light | N 日なた、こっちまで来たね。 || M:joy 追いかけよっか！ || N ここで見るのも、いいね。
! M:joy お日さまが「練習しなよ」って！ || N:joy うん。追いかけて、練習へ。
calendar ~near | M:sly カレンダー、今日に丸ついてる。 | = | N 何の日？ || M:joy これから決める日！ || M:laugh ごみの日だった！
! M:joy ふたりで練習する日！ || N:joy じゃあ、練習の日にしよう。
drop | N 床で何か光ってる。 || M:surprise 探してたピックだ！ || N:joy 見つかってよかったね。
! M:surprise ピックだ！　練習しよ！ || N:joy よし、これで練習できるね。
bag-pack ~hot | M:focus 荷造り、もう済んでるの。 | = | N:surprise ……どこへ？ || M:joy ナギと一緒の所！ || M:shy 中身、おやつだけだけど。
! M:joy 練習だよ、ナギ！ || N:shy 練習、だよね。行こう。
tap-wall | M:surprise 壁の向こう、とんとんって。 || N:focus 返事、してみる？ || N お隣さん、棚を直してたって。
! N:sly 「練習の時間だよ」かな。 || M:joy 返事は、練習の音で！
phone | N:surprise スマホ、光ったよ。 || M:joy いい知らせの予感！ || M:laugh 充電が終わっただけ！
! M:surprise あっ、練習の時間だ！ || N:sly 練習日和、ってことかな。
pajama | N:laugh 上着の下、寝間着だね。 || M:sly すぐ着替えるから待ってて！ || M:shy 今日はこのまま、だらだらする！
! M:shy 着替えたら、練習しよ！ || N:sly 待ってる。練習、行くよ。
map ~near | M:joy 地図、描いてみたの！ | = | N この丸、どこ？ || M:sly ついてきたらわかる！ || N:laugh 冷蔵庫だった。
! M:joy 練習する所！　行こ！ || N:sly 練習でしょ。ついてく。
quiet ~hot | N:shy ……ねえ、ふたりで抜け出さない？ | = | M:surprise 私の部屋から！？ || N:joy うん。今すぐ。 || N:laugh 台所までだったね。
! N:shy うん。練習、しに行こう。 || M:joy よーし、練習に直行！
song-stuck #hum | M:sad 続きの音、出てこない…… || N:focus 外、歩いたら出るかも。 || M:joy 座ったら出てきた！
! N 練習したら、出てくるかも。 || M:joy 練習のほうが早いかも！
stand ~near | N:focus ……よし。 | M:surprise 急に立った！ || N 足、しびれてない？ | = | M:joy 平気、行こ！ || M:panic しびれてたー！
! N:focus 練習。行こう、める。 || N:laugh うん。練習まで、ゆっくりね。
paper | N 紙切れに「あとで」って。 || M:sly 今が、あとでだ！ || M:shy 何のあとでか忘れちゃった。
! M:joy 「あとで練習」だよ、きっと！ || N:sly じゃあ、練習も今からだね。
curtain | M カーテン、開けたらまぶしい！ || N 出かける天気だね。 || M:joy 日なたぼっこに変更！
! N:joy 練習に行く天気だね。 || M:joy 練習におでかけだ！
count-toe #tap | N:sly 足、さっきから動いてる。 || M:joy 足も出かけたいって！ || N:laugh 私の足にも移ったよ。
! M:smug もう練習、始まってるの！ || N:laugh 足まで、練習したいんだね。
wallet | M:focus 財布、よし。上着、よし。 || N:doubt ナギ、よし、は？ | = | M:joy いちばん大事！ || M:laugh 確認だけで日が暮れた！
! N:sly スティックは？　練習でしょ。 || N:shy ……ほら、練習に行くよ。
hat | N:shy その帽子、借りていい？ || M:joy お忍びごっこだ！ || N:shy 鏡の前で終わったね。
! M:joy いいよ！　練習にかぶって！ || N:sly こっそり、練習に行こう。
hero ~hot | M:focus ナギ。今日の私、違うよ。 | = | N どこが？ || M:smug やる気が靴はいてる！ || N:laugh 靴、左右逆だよ。
! M:smug 練習でわかるよ！ || N:laugh じゃあ、そのまま練習へ。
package | N 玄関で音がした。 || M:joy お客さんかな！ || N 届いたの、新しいクッションだ。
! M:joy 練習のお迎えだ！ || N 出たついでに、練習だね。
clock-stop ~near | N:focus ……時計、止まってる。 | = | M:sly 時間、もらっちゃった！ || N:sly じゃあ、どこで使う？ || M:panic まず電池、買いに行かなくちゃ！
! N:sly じゃあ、練習に使おうか。 || M:joy もちろん、練習で！
`;
