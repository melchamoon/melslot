export const call = "帰る前に、練習していこう！";

export const daily = `
where-to | M 今日どこ寄ってく？ | = | N 少し歩いてから決めよっか。
closing | N もう下校の時間だね。
stairs #stairs %locker,passage | M 階段、最後だけ音が違う！ | = | N よく聞いてるね。
breeze #wind | N 今日、風が気持ちいいね。 | = | M 遠回りしよっ！
homework #homework | M 宿題、帰ったらやろ。 | = | N ふふ、忘れないでね。
tomorrow #goodbye | N 明日もここで待ってるね。 | = | M:joy うん、また明日！
hush | M:focus@night-hush しーっ。静かにね！ | N:doubt …… | M:focus ……！ | N:laugh 顔が、いちばんうるさい。
> giggle *0.6 | N:shy ……だめ、笑っちゃう。
> nagi-too *0.35 | N:panic ……！ / M:sly ……ナギもね。
broom #broom | M:joy@night-broom ほうき、ギターに見えない？ | = | N 持ち方、逆だよ。 | M:panic 弾けてたのに！
duty | N 今日の掃除当番、誰だっけ。 | M:panic …… | N:doubt ……める？ | M:sly 今から風になるところ！
> done *0.5 | M:smug 実は、もう終わらせた！
> nagi *0.35 | N:shy ……あ、私だった。
doodle %locker | M:surprise 靴箱に落書き、見つけた！ | N なんて書いてある？ | M 「ねむい」だって。 | N:laugh 仲間だね。
eraser | N 消しゴム、貸したままだよ。 | = | M:panic 小さくなって帰ってきます…
bag #sticks | M:focus かばん、重い…… | = | N:doubt スティック何組入ってるの。 | M:smug 予備の予備まで！
window %passage | N 窓、閉めたっけ。 | M:smug 閉めたよ！ | = | N:sigh ……風、吹いてるけど。
blackboard %locker,passage | M:joy 黒板、きれいに消せた！ | = | N:laugh 鼻、白いよ。
shoes %locker | M:panic 昨日、靴が片方なかったの！ | = | N:doubt ずっと手に持ってたよ。 | M:shy ……早く言ってよ。
nap #sleep | N:sly 五時間目、船こいでたね。 | M:shy 見てたの？ | = | N:laugh 途中まで。私も寝ちゃった。
umbrella %locker | M:surprise 傘、置きっぱなしだ！ | = | N:sigh 三本とも、めるのだよ。
railing %passage | N この手すり、落ち着くね。 | = | M:joy ひじ置き、ちょうどいい高さ！
chalk | M:sly チョークって太鼓の…… | N:doubt だめ。 | = | M:sad まだ何も言ってない！
clock | N 時計、五分進んでるね。 | M:joy 五分、得した！ | = | N:laugh 減ってると思うよ。
crow | M カラスが鳴いたら帰ろっか。 | = | N …… | N:laugh 一羽も鳴かないね。
candy | M:surprise ポケットから飴が出てきた！ | N いつの？ | M:panic …… | M:shy 思い出せない味がする。
library | N:shy 図書室、もう一回寄っていい？ | = | M:sly さては続きが気になるんだ！ | N:shy ……あと三ページだけ。
name %locker | M 上履きの名前、薄くなった。 | = | N 書いてあげる。 | M:laugh 「める」が「ぬる」になった！
wave %gate,passage | M:joy 校庭のみんなに手を振ろう！ | = | N:shy 全員こっち見たよ。
echo #echo %passage | M:joy 廊下、声が響くね！ | = | N:sly ……ね。 | M:laugh こだまの役、早い！
slip %locker | N:panic 床、つるつるだから…… | M:joy すいー！ | = | N:sigh 言おうとしたのに。
memo | N 手に何か書いてある。 | M:focus 忘れちゃだめなこと！ | = | N:doubt 「わすれない」だけ？
curtain #hide | M:sly@night-curtain カーテンに隠れるね。 | N …… | N:doubt 足、見えてる。 | M:panic 足だけ置いてきた！
snap %gate | M:smug 指、鳴らせるようになった！ | = | N:smug ……ぱちん。 | M:sigh 先に極めてた……
stripe %locker | N 床に光の線ができてる。 | = | M:joy こっちが私の国ね！
last-out %locker | M:sly 最後に出る人が電気係！ | N:doubt …… | M:focus …… | N:laugh 同時に出よっか。
plane %passage | M:joy 紙飛行機、よく飛ぶ！ | = | N:doubt それ、今日のプリント。 | M:panic 戻ってきてー！
sleeve | N 袖、めくれてるよ。 | = | M:shy ありがと。……反対もお願い！
quiet %passage | N 放課後の学校、静かで好きだな。 | = | M ……うん。 | N:laugh める、静かにできるんだ。
fake-sleep #sleep | N:doubt@night-sleep める、寝ちゃった？ | M …… | N:sly おやつ、開けるね。 | M:panic ……起きてません。
rail-nagi #broom *0.3 %passage | N:focus …… | M:surprise 手すりで、ギター弾いてる！ | = | N:shy ……見なかったことにして。
third-step #stairs | N:sly 階段の三段目、さっき踏んだ？ | M:focus ……鳴らなかった！ | = | N:laugh 鳴るのは、あっちの階段だけだね。
first-word | N 最初に話した日、覚えてる？ | M:joy 「消しゴム落ちたよ」！ | = | N:shy ……あれ、わざと落とした。
`;

export const rare = `
shadow | M:surprise 廊下の影、動いた？ | = | N ……カーテンだよ。 || M:sly 確かめに行く？ | = | N ちょっとだけね。 || N:laugh やっぱりカーテンだった。
! M:joy なら安心！　練習いこ！ || M:joy ついでに、練習もしよ！
chime | N チャイム、今鳴った？ || M:joy 始まりの合図かも！ || M:laugh 私のおなかだった！
! M:joy 練習開始の合図だよ！ || N:joy じゃあ、練習始めよっか。
letter ~near | M:surprise かばんに手紙が入ってる！ | = | N 誰から？ || M:joy 「あとで来て」だって！ | = | N:shy ……私の字だ。 || N:shy また今度、渡し直すね。
! M:joy 名前はないけど、練習しよって！ || M:sly 練習のお誘いだね！
two-steps ~near #stairs | N:sly 二段とばしで行く？ || M:joy 負けないよ！ || M:laugh 結局、一段ずつだったね。
! M:joy 練習まで、競走だよ！ || N:sly 着いたら、そのまま練習ね。
whistle | M 口笛、どこから？ || N 上の階、かな。 | = | M:joy 見に行こ！ || N 風の音だったね。
! N:joy 外かな。私たちも、練習しよう。 || N:joy うん。見たら、私たちも練習ね。
chair | N:surprise ベンチがひとつ、外を向いてる。 || M:sly 誰かの特等席だ！ || M:joy 座ってみたら、眺めよかった！
! M:joy 私の足は、練習に向いてる！ || N じゃあ、私たちは練習だね。
signal ~near #signal | M:sly ナギ、合図、覚えてる？ | = | N:focus 肩を二回。 || M:focus とん、とん。 | = | N:sly 了解。 || N:laugh 肩もみで終わったね。
! M:joy 正解！　練習しに行こ！ || M:joy それじゃ、練習開始！
prints | M:surprise 床に足あと、続いてる！ || N 小さいね。たどる？ || M:shy 私の上履きの跡だった！
! N:sly 私たちも続こう。練習に。 || M:joy たどりながら、練習いこ！
light ~near | N:surprise 向こうの窓、明かりついた。 || M:joy 誰かいるのかな！ | = | N:focus 静かに行こう。 || N お日さまが映ってただけか。
! M:surprise 誰か練習してる？　私たちも！ || M:joy うん。練習まで、忍び足！
late ~near | M 今日、遅くなっても平気？ | = | N 少しなら。 || M:joy じゃあ少しだけ遠回り！ || M:laugh 校庭一周しただけだった！
! M:joy やった！　練習できるね！ || N:sly 遠回りより、練習しない？
scrap | N 楽譜の切れ端、落ちてる。 || M:joy 続き、探そ！ || N 一小節だけ、もらって帰ろ。
! M:joy この続き、練習しよ！ || N:joy 続きは、練習で作ろうか。
locker | M 掃除道具入れ、開いてる。 || N 閉めに行こうか。 | = | M:sly ついでに冒険！ || M:smug ちゃんと閉めて、よし！
! N 閉めたら、練習しようか。 || N:laugh 冒険より、練習でしょ。
draft #wind | N:surprise 今の風、奥から来たね。 || M:joy 奥ってどこまで？ || N 窓を閉めて、おしまい。
! M:joy 追い風だ！　練習いこ！ || N:sly 練習できる所まで、かな。
tug ~near | N:shy ねえ、ちょっと袖貸して。 || M:surprise どこ連れてくの？ | = | N:sly 着いてからのお楽しみ。 || N:laugh 水飲み場でした。
! M:joy もしかして、練習のお誘い？ || M:sly ギター持ってる。練習でしょ！
run ~hot | M:focus@night-run 走れる？ | = | N:focus いつでも。 || M:joy じゃあ、せーの！ || M:laugh 先生に見つかって歩いた！
! M:joy よし、練習まで走ろ！ || N:joy 練習まで、止まらないよ。
tap ~near #tap | M:sly 靴先で、とん、とん。 | = | N:focus ……とん。 || M:joy 今の返事、待ってた！ || M:joy もう一回だけ鳴らして帰ろ。
! M:joy ぴったり！　練習しよ！ || N:sly 続きは、練習で叩いてね。
pin | M:surprise ナギ、ヘアピン光った！ || N お日さまが当たったんだね。 | = | M:joy 呼ばれてるかも！ || N:laugh 呼んだのは、おやつかな。
! N:sly 練習の合図、だったりして。 || N:laugh お日さまに？　じゃあ、練習だね。
hallway | N 校門までの道、貸し切りだね。 || M:sly 真ん中歩こ！ || M:joy 端から端まで、歩いちゃった！
! M:joy 今なら、練習し放題だね！ || N そのまま、練習に行こうか。
wish ~hot | N:shy める。今日、行きたい所がある。 | = | M:surprise ナギから！？ || M:joy どこでもついてく！ || N:shy ……やっぱり、明日にする。
! N:shy うん。練習、つきあって。 || N:shy じゃあ、練習についてきて。
ready ~hot | M:focus 心の準備、できた？ | = | N:focus 朝からできてる。 || M:joy さすが相棒！ || M:shy 準備だけで満足しちゃった。
! M:joy 私も！　練習いこ！ || N:smug 練習でも、頼りにしてね。
same-tune ~near #hum | M:surprise 鼻歌、二人とも同じだった！ || N:sly 続き、歌いながら行く？ || N 歌い終わったら昇降口だったね。
! N:joy 合うね。このまま練習しよう。 || M:joy うん！　練習まで歌お！
button | M 落とし物のボタン、拾った。 || N 届けに行こうか。 || N:joy 無事、持ち主に戻ったね。
! N 届けたら、練習しようか。 || M:joy うん！　そのあと練習ね！
gaze ~hot #signal | M:focus@invite-eyes …… | N:focus …… | = | M:focus ……ね。 || N:sly うん。……行こ。 || M:shy ノート、教室に忘れてた！
! M:focus ……練習、だよね？ || M:joy うん！　練習しに行こ！
`;
