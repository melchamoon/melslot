export const checkpoint = `
daily.invite.snack | M 今日、ちょっと寄れる？ || N 例のとこ？ || M その前に、おやつ！
! N:joy 練習なら、いくらでも。 || M:joy そう！　練習したい！
daily.invite.time | N ねえ、まだ時間ある？ || M あるある！ | = | M で、どこ行く？ || N やっぱり、もう少しここで。
! M:joy ある！　練習しよ！ || N:joy じゃあ、練習しようか。
daily.invite.secret | M しっ、内緒だよ？ | M あそこ、空いてるって！ || N ほんと？　行っちゃう？ || M まずは、いつもの寄り道！
! N:joy じゃあ、練習できるね。 || M:joy 行く！　練習したい！
daily.invite.footstep | N 今の音、聞こえた？ || M@listen うん、タッ、タタン！ || N あ、めるの足だ。
! M:joy うん。練習したくなる！ || N:joy それ、練習で叩いて。
daily.invite.restless | M 待って、足が勝手に… | M もうリズム踏んでる！ || N その続き、どこでやる？ || M とりあえず、足だけ！
! N:laugh じゃあ、練習で踏もうか。 || M:joy 練習で！　今すぐ！
daily.invite.humming #hum | N ねえ、誰か口ずさんでる？ || M@listen 耳、澄まして… | = | M あれ、私たちの曲だ！ || N ふふっ。めるのが移ってた。
! M:joy 私！　練習したくて！ || N:sly 聴こえた。練習しよう、って。
daily.invite.hands | M ナギ、手、冷たくない？ | M@hands 私の手、貸そうか？ || N@hands あったかい。ありがと！ || M このまま、のんびりしよ。
! N:shy 練習したら、あったまるよ。 || M:joy これで練習できるね！
daily.invite.stick #sticks | N スティック、一本しかない！ || M えっ、落とした？ | = | M@stick あ、髪に挟んでた！ || N ふふっ。安心したし、ひと休み。
! M:joy 練習に行けば、予備あるよ！ || N:laugh よかった。これで練習だね。
daily.invite.glance #signal | M 最後の一拍、覚えてる？ || N@glance 目が合ったら、でしょ？ || M 今、合っちゃった。
! N:sly 練習で確かめようか。 || M:joy そう！　練習でやろ！
daily.invite.picks #pick | N ピック、今日は二枚あるよ。 || M てことは… | = | M 弾く気、満々だ！ || N 一枚は、めるのお守りね。
! M:joy 練習する気だね！ || N:sly うん。練習するつもり。
daily.invite.homework #homework | M うずうずしてきた… | M ナギ、叩きに行こ！ || N 宿題、もう終わったの？ || M あ、そっちが先だった！
! N:joy いいよ。練習しよう。 || M:sly 練習のあとでやる！
daily.invite.count #count | N カウント、どうやって出す？ || M 顔、上げて。 | = | M@glance 目が合ったら始めよう！ || N うん。今日はイメトレだけね。
! M:smug 練習で見せるね！ || N:focus 目、合ったね。練習しよう。
`;

export const key = `
daily.key.borrowed | M こっそり鍵借りちゃった。 || N ふふっ。行く気まんまんだね。 || M ちょっと寄り道してこっか。
! N:sly それで練習できるね。 || M:joy 早く練習したいもん！
daily.key.nagi | N:sly@key-nagi 今日は、私が借りてきた。 | = | M:surprise ナギが！？ || M:joy じゃあ、今日は隊長だね！ || N:shy ……先に、飲み物買おうか。
! N:shy 練習、したかったから。 || N:smug では、練習に出発！
daily.key.pocket | N:doubt@key-pocket ……今、ちゃりんって。 | = | M:shy ……気のせい！ || N:sly そのポケット、楽しみだね。 || M:laugh 小銭も一緒に鳴ってた！
! N:sly 練習の音がしたよ。 || M:shy ばれた！　練習しよ！
daily.key.palm | M:sly 鍵、どっちの手だ！ | N:focus …… | = | N:smug 右。 || M:joy 正解！　さ、行こっか！ || N:laugh もう一問、が終わらないね。
! M:sly 正解したら、練習ね！ || N:smug じゃあ、ごほうびに練習。
daily.key.return | N:sly 返しに行く係、じゃんけんね。 | = | M:focus 負けないよ！ || M:joy その前に、使わなくちゃ！ || MN:laugh あいこが続いて、決まらない！
! N:sly 勝負は、練習のあとで。 || N:joy うん。まずは練習だね。
`;
