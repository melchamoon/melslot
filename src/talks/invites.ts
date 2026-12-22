export const checkpoint = `
daily.invite.snack | M 今日、ちょっと寄れる？ || N 例のとこ？ || M その前に、おやつ！
daily.invite.time | N ねえ、まだ時間ある？ || M あるある！ | = | M で、どこ行く？ || N やっぱり、もう少しここで。
daily.invite.secret | M しっ、内緒だよ？ | M あそこ、空いてるって！ || N ほんと？　行っちゃう？ || M まずは、いつもの寄り道！
daily.invite.footstep | N 今の音、聞こえた？ || M@listen うん、タッ、タタン！ || N あ、めるの足だ。
daily.invite.restless | M 待って、足が勝手に… | M もうリズム踏んでる！ || N その続き、どこでやる？ || M とりあえず、足だけ！
daily.invite.humming #hum | N ねえ、誰か口ずさんでる？ || M@listen 耳、澄まして… | = | M あれ、私たちの曲だ！ || N ふふっ。めるのが移ってた。
daily.invite.hands | M ナギ、手、冷たくない？ | M@hands 私の手、貸そうか？ || N@hands あったかい。ありがと！ || M このまま、のんびりしよ。
daily.invite.stick #sticks | N スティック、一本しかない！ || M えっ、落とした？ | = | M@stick あ、髪に挟んでた！ || N ふふっ。安心したし、ひと休み。
daily.invite.glance #signal | M 最後の一拍、覚えてる？ || N@glance 目が合ったら、でしょ？ || M 今、合っちゃった。
daily.invite.picks #pick | N ピック、今日は二枚あるよ。 || M てことは… | = | M 弾く気、満々だ！ || N 一枚は、めるのお守りね。
daily.invite.homework #homework | M うずうずしてきた… | M ナギ、叩きに行こ！ || N 宿題、もう終わったの？ || M あ、そっちが先だった！
daily.invite.count #count | N カウント、どうやって出す？ || M 顔、上げて。 | = | M@glance 目が合ったら始めよう！ || N うん。今日はイメトレだけね。
`;

export const key = `
daily.key.borrowed | M こっそり鍵借りちゃった。 || N ふふっ。行く気まんまんだね。 || M ちょっと寄り道してこっか。
daily.key.nagi | N:sly@key-nagi 今日は、私が借りてきた。 | = | M:surprise ナギが！？ || M:joy じゃあ、今日は隊長だね！ || N:shy ……先に、飲み物買おうか。
daily.key.pocket | N:doubt@key-pocket ……今、ちゃりんって。 | = | M:shy ……気のせい！ || N:sly そのポケット、楽しみだね。 || M:laugh 小銭も一緒に鳴ってた！
daily.key.palm | M:sly 鍵、どっちの手だ！ | N:focus …… | = | N:smug 右。 || M:joy 正解！　さ、行こっか！ || N:laugh もう一問、が終わらないね。
daily.key.return | N:sly 返しに行く係、じゃんけんね。 | = | M:focus 負けないよ！ || M:joy その前に、使わなくちゃ！ || MN:laugh あいこが続いて、決まらない！
`;
