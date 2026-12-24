export const call = "遊んだあとは、練習しよう！";

export const daily = `
waited %street | M ナギ、お待たせ！ | = | N 私も今来たところ。
outfit | N その服、似合ってるね。 | = | M えへへ、ありがと！
next-shop %street,bench | M 次、どのお店行く？ | = | N あの通り、見てみたい。
carry-bag %street | N 袋、持とうか？ | = | M 大丈夫、一緒に歩こ！
holiday | M 休日って時間が早いな。 | = | N まだゆっくりできるよ。
walked %street,bench | N 今日はよく歩いたね。 | = | M ちょっと休んで帰ろ！
selfie #photo | M:joy@outing-selfie-1 完璧に撮れた！ | N:doubt …… | N:focus@outing-selfie-2 もう一枚。 | M:panic 今度は私が！？
> keep *0.6 | N:laugh これ、待ち受けにする。
> together *0.35 | M:joy@outing-selfie-3 待ち受けにする！ / N:shy ……私も。
early %street | N 待ち合わせ、早すぎたかな。 | M:surprise ナギも！？ | = | N:laugh 三十分前だよ、二人とも。
try-pin #fitting %window | N:focus 動かないで。ピン、当てるね。 | M …… | = | M:shy 値札、鼻に当たってる。
hat-shop | N:shy@outing-hats この帽子、変じゃない？ | = | M:joy かわいい！　三つ買お！ | N:panic 頭はひとつだよ。
> two *0.35 | N:shy ……二つなら、いいかな。
map-lost %street | M:smug 道なら任せて！ | N …… | N …… | N:doubt 噴水の前、三回通ったよ。
crepe #share %bench | M:joy クレープ、どっちも食べたい！ | = | N:sly はい、もう片方。
right-foot %street | M:sly お店は右足から入るって決めてる。 | = | N:panic ……言われたら、入れなくなった。
stroll-dog %street,bench | M:joy 犬の服、ナギと同じ色！ | = | N:shy ……目が合った。
fountain %bench | M:focus 噴水、どこが出たと思う？ | N:focus 右。 | = | M:surprise 当たり！
bench #sleep %bench | N 座ったら、立てなくなるね。 | M ……うん。 | = | M:joy ベンチに住もう！
bookstore %street | N:shy 五分だけ、本屋寄っていい？ | = | M:sly ナギの五分は一時間！
extra-berry %bench | M:joy いちご、おまけしてもらった！ | N 大人もくれるんだ。 | = | M:shy ……子どものふりした。
shoes-new %street,bench | N:panic 新しい靴、足が痛い…… | = | M:focus はい、ばんそうこう。 | N:shy ……用意いいね。
keychain | M:sly おそろい、買っちゃった！ | N:surprise …… | = | N:shy 実は、私も。
> three *0.5 | M:laugh 四つになった！
third-lap %window | M:joy この棚、ぜんぶかわいい！ | = | N:doubt その棚、三周目だよ。
mannequin | M:surprise@outing-mannequin ナギ、動かないで立ってる！ | N …… | = | N:sigh そっちは、お店の人形。
street-music #tap %street | N 路上で太鼓叩いてる人だ。 | M:focus …… | = | M:joy 拍手、いちばん大きくする！
window %street,bench | N さっきのお店の窓、きれいだったね。 | = | M:joy 映ってた私たちもね！
flower-star %window | M:focus お花か、星か…… | = | N:sly 選ぶ間に、日が暮れるよ。
shade-share %street | N 日ざし、まぶしいね。 | = | M:joy 木かげに二人、いける！ | N:laugh 半分ずつ、はみ出してる。
plan | N 予定表、作ってきた。 | M:surprise 分刻み！ | = | N:shy ……「める迷子」も入れてある。
candy-store %window | M:focus ぜんぶ一粒ずつください！ | = | N:panic 止めてください。
gift | N 誰かにお土産？ | = | M:joy 今日のナギに！
sunglasses | M:smug@outing-shades 有名人の気分！ | N …… | = | N:laugh 値段の札、揺れてる。
lunch %street,window | N お昼、何にする？ | M:focus …… | N …… | M:joy じゃんけん！
found %street | N:focus 迷子の子、いる。 | M:focus 任せて！ | = | N:laugh 一緒に泣いてどうするの。
feet-photo #photo %street | M:joy 足だけ撮ろ！ | = | N 赤と黒、並んだね。
bus %street | N バス、来たよ。 | M:focus 走れー！ | = | N:sigh 反対方向だったね。
home-way #goodbye | N 楽しかったね。 | = | M:joy 次の休みの話、しよ！
captain %street | N:smug 今日は私が案内する。 | M:joy ナギ隊長！ | N:focus …… | N:shy ……改札、どっち？
fitting-nagi #fitting *0.3 %window | N:shy ……これ、私に似合う？ | M:surprise …… | N:panic 何か言って。 | M:joy 言葉が家出した！
crosswalk #step %street | M:joy 次の横断歩道は、白だけね！ | N:sly ……遅れないでよ。 | = | M:surprise ナギのほうが、やる気だ！
hairpin %window | M:sly このピン、ナギのと似てる！ | = | N:shy ……緑にも、似合うと思うよ。
`;

export const rare = `
flyer ~near | M:surprise 風でチラシが飛んできた！ | = | N 小さいライブの案内だ。 || M:joy この日、行ってみたい！ || N:sad 昨日までだったね。
! M:joy いいな！　練習したい！ || N:sly 私は、今すぐ練習したいな。
clock-tower | N 広場の時計が鳴ったね。 || M:sly 約束の時間……？ || N:laugh 約束、してないよ。
! M:joy よし、練習の時間！ || N:sly 練習の約束、だよね。
rack-end | M 端っこに、変な看板！ || N 「この先」だけだね。 | = | M:joy 行くしかない！ || N この先、駐車場だった。
! N:shy 気になるけど、練習しない？ || N:joy じゃあ、この先で練習しよう。
cancel ~hot | N:focus このあとの予定、消した。 | = | M:surprise 分刻みのを！？ || N:sly もっと行きたい所、できたから。 || N:shy ……お昼寝、入れようかな。
! N:focus 全部、練習にしよう。 || M:joy それ、練習でしょ！
ticket-found | M:surprise ポケットに半券が二枚！ || N 前に行ったところだね。 || N:joy いい思い出、出てきたね。
! N:focus 次は出る側で。練習しよう。 || M:focus 今度は立ちたい！　練習！
music-far ~near #hum | N:focus 今の低い音、聞こえた？ | = | M:focus おなかに来た！ || M:joy 音のするほうへ！ || N 工事だったね。お疲れさまです。
! N:joy 練習したくなる音だね。 || N:sly 私たちは、練習のほうへ。
balloon-go | M 風船があっちに飛んでく！ || N:sly 追いかける？ || N 空の迷子に、手を振ったよ。
! N:laugh 練習のほうに飛んでくね。 || M:joy 追いかけて、そのまま練習！
new-bag ~near | N:doubt その袋、スティックの形だね。 || M:sly 開けるのは着いてから！ || M:shy 長いパンでした。
! M:smug 練習で開けるの！ || N:sly 練習で使うんでしょ。
detour-street | N この道、一本入ると静かだね。 || M:joy 秘密の道、発見！ || N 表通りに戻ってきたね。
! M:joy ここから、練習に抜けよ！ || N:sly 練習への近道に、しようか。
umbrella-point | M 傘が倒れた！　あっち向き！ || N 行き先、傘任せにする？ || N:laugh 自分の家の方角だった。
! N:laugh 練習に行け、って傘だね。 || M:joy 傘も練習って言ってる！
day-free ~hot | M:focus 予定、空けてきた！ | = | N:surprise 今日一日、空けたの？ || M:joy ナギも空けて！ || M:laugh 夜までおしゃべりしたくて！
! M:joy うん！　練習するため！ || N:laugh もう、練習用に空けてあるよ。
glint | N:surprise 上の窓で何か光った。 || M:sly 見られてる……！ || N 窓ふきの人だった。
! M:joy 練習の合図だ、きっと！ || N:sly 見られる前に、練習だね。
walk-fast ~near | N 今日、なんだか急いでるね。 | = | M:sly 気づいちゃった？ || N:focus 合わせるよ。どこまで？ || M:shy お手洗い、探してた！
! N:sly 練習、したいんでしょ。 || M:joy 練習するとこまで！
street-sax #count | M:surprise あの人、こっちに会釈した！ || N:sly 次はそっち、って顔だね。 || N:joy 一曲聴いて、拍手したね。
! N:joy いい音だった。練習しよう。 || M:focus 受けて立つ！　練習だ！
lost-glove | N 片方だけの手袋だ。 || M:focus もう片方、探しに行こ！ || N 掲示板に留めておいたよ。
! M:joy 届けて、練習しよ！ || N 見つけたら、練習だね。
shoelace-tie ~near | M:focus 靴ひも、二重に結んだ！ || N 走る気だね。 | = | N:focus 私も結ぶ。 || M:laugh ほどけなくなった！
! N:focus 準備よし。練習に行こう。 || M:joy 結んだら、練習まで！
photo-back #photo | N この写真、後ろに何か写ってる。 || M:surprise 拡大して！　……扉？ || N お店の倉庫だったね。
! M:joy 練習中の私たちも撮ろ！ || N:sly 練習の扉、かもね。
silent-nod ~hot #signal | M …… | N …… | = | M:focus ……今日、だよね。 || N:joy うん。今日だね。 || M:laugh 特売の日だよね！
! M:focus ……今日は、練習だよね。 || M:joy うん！　練習の日！
star-tile #step | M:joy 星のタイル、三つ目！ || N 端までたどってみよう。 || M 星、噴水で終わってた！
! N:sly 四つ目は、練習のあとでね。 || M:joy ゴールは練習だよ！
rain-check | N 雲、どこかに行ったね。 || M:joy 今のうちに、出発！ || N もう戻ってきたね、雲。
! M:joy やった、練習日和だ！ || N:joy 練習まで、晴れてるといいね。
note-hand ~near | M:sly 手、出して。 | N ……？ | = | N:surprise 矢印、描いた？ || M:joy その指のほうに行くよ！ || N:shy 指、曲げたら迷ったね。
! M:laugh 「練習」って書いちゃった！ || N:sly 練習を指してるね。
last-stop ~near | N もう一か所だけ、いい？ | = | M:joy いくらでも！ || N:shy ……遅くなっても、平気？ || N 文房具、買い足したかったの。
! N:shy よかった。練習したいの。 || M:joy 平気！　練習しよ！
platform ~hot | N:focus 駅の音、鳴ってる。 | = | M:sly 乗ろうよ。行き先、見ないで！ || N:sly ……いいよ。はぐれないでね。 || M:laugh 次の駅で、降りちゃった！
! N:sly 練習に行くほうならね。 || M:joy うん！　練習まで一緒！
`;
