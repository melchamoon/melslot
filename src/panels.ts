import { debugBuild } from "./build.ts";
import { credits } from "./credits.ts";
import { displayMenu, bindDisplayMenu } from "./display-controls.ts";
import { atTracks, tracks } from "./tracks.ts";
import { instruments } from "./chart.ts";
import { $, element } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { moviesModes, signalModes, subtitleModes } from "./engine/rules.ts";
import { calibrate } from "./soundcheck.ts";
import { liveNet } from "./engine/results.ts";
import { gallery } from "./gallery.ts";
import { bindMenu, quickMenu } from "./machine-menu.ts";
import { resultsPanel } from "./analysis-panel.ts";
import { trend } from "./trend.ts";
import { showPayouts } from "./payout-guide.ts";
import { levels, unlock, pad } from "./audio.ts";

// Each stored choice has exactly one menu label.
function labelled<K extends string>(
  keys: readonly K[],
  titles: Record<K, string>,
) {
  return keys.map((key): [K, string] => [key, titles[key]]);
}

const number = (n: number) => n.toLocaleString("ja-JP");
const signed = (n: number) => (n > 0 ? "+" : "") + number(n);
function rows(entries: Record<string, string>) {
  return (
    "<dl>" +
    Object.entries(entries)
      .map(
        ([label, value]) =>
          "<div><dt>" + label + "</dt><dd>" + value + "</dd></div>",
      )
      .join("") +
    "</dl>"
  );
}
function runList(s: GameState) {
  if (!s.lives.length) return "";
  return (
    "<details><summary>ライブリザルト　直近" +
    s.lives.length +
    "件</summary>" +
    s.lives
      .map((r) => {
        const text = r.longest > 0 ? "　最大 " + r.longest + " COMBO" : "";
        return (
          '<div class="run"><b>' +
          (r.upper ? "上位ライブ　" : "ライブRUSH　") +
          r.chain +
          "連　" +
          number(r.paid) +
          "枚払出</b><br>" +
          (r.net == null ? "" : r.games + " G　差枚 " + signed(r.net) + " 枚") +
          "<small>" +
          number(r.end) +
          " G 終了" +
          text +
          "</small></div>"
        );
      })
      .join("") +
    "</details>"
  );
}
export function showStats(s: GameState, dialog: Dialog, transfer: Action) {
  const plot = trend(s);
  dialog(
    "遊技データ",
    plot.html +
      '<button id="openAnalysis">出玉率・小役・セッション成功率</button>' +
      rows({
        総回転数: number(s.games) + " G",
        ライブRUSH間: number(s.since) + " G",
        セッション突入: number(s.cz) + " 回",
        ライブRUSH初当たり: number(s.at) + " 回",
        大当たり: number(s.hits) + " 回",
        "DUAL DRIVE": number(s.legends) + " 回",
        和楽器セッション: number(s.extra) + " 回",
        上位ライブ突入: number(s.top) + " 回",
        フィナーレ: number(s.movies.finale || 0) + " 回",
        ...(s.live
          ? {
              今回のライブ差枚: signed(liveNet(s) ?? 0) + " 枚",
              次の完走まで:
                number(
                  Math.max(0, 2400 + (s.live.anchor || 0) - (liveNet(s) ?? 0)),
                ) + " 枚",
            }
          : {}),
        ライブ最大払い出し: number(s.best) + " 枚",
        累計借入: number(s.loan) + " 枚",
        ...(debugBuild ? { 強制フラグ使用: number(s.forced) + " 回" } : {}),
      }) +
      runList(s) +
      "<details><summary>演奏記録</summary>" +
      instruments
        .map((k) => {
          const r = s.records[k];
          return (
            "<h3>" +
            (k === "drum" ? "ドラム" : "ギター") +
            "</h3>" +
            rows({
              最大コンボ: number(r?.best || 0),
              PERFECT: number(r?.perfect || 0),
              GREAT: number(r?.great || 0),
              GOOD: number(r?.good || 0),
            })
          );
        })
        .join("") +
      "</details>" +
      '<button id="transfer">データ引き継ぎ</button>' +
      '<h3>当選履歴</h3><div id="history"></div>',
  );
  plot.wire();
  $("openAnalysis").onclick = () =>
    resultsPanel(s, dialog, () => showStats(s, dialog, transfer));
  $("transfer").onclick = transfer;
  const history = $("history");
  if (!s.history.length) history.textContent = "まだ当選履歴はありません。";
  for (const { g, label, diff } of s.history) {
    const row = document.createElement("div");
    for (const text of [number(g) + "G", label, signed(diff) + "枚"]) {
      const cell = document.createElement("span");
      cell.textContent = text;
      row.append(cell);
    }
    history.append(row);
  }
}
const guide =
  '<details id="howto"><summary>遊び方</summary>' +
  "<p>下のイラストか左のレバーをタップすると3枚で回転開始。もう一度タップするたびに、液晶の数字の順でリールが1つ止まります。数字がなければ左から止まります。</p>" +
  "<p>青いボタンやリールを直接タップしても止められます。数字が出たら1→2→3の順で15枚。すべて止めたら、すぐ次のゲームを始められます。</p>" +
  "<p>PCではスペースキーが下のイラストと同じ操作です。1・2・3キーで左・中・右のリールを止められます。</p>" +
  "<p>楽曲の動画中もすぐに止められます。ライブRUSHやアンコールの開演では、見出しが消えてからリールが回ります。動画だけ飛ばすときは液晶をタップしてください。</p>" +
  "<p>左中段チェリーの確率は1/16,384。通常時はライブRUSH直撃かDUAL DRIVE、ST中はダブル以上と1,000ptを獲得。和楽器セッションではDUAL DRIVEへ進みます。</p>" +
  "<h3>LIVE JUDGE</h3><p>STでボーナスが確定したら、次のレバーで1GのLIVE JUDGE。3つのリールを止め、その次のレバーで初めて種類を抽選します。このレバーにはメダルを使いません。</p>" +
  "<p>赤7シングルは100枚、赤7ダブルは200枚固定。どちらも7が揃った次のレバーで払い出しを始めます。</p>" +
  "<p>SKY BONUSは最初の6G、毎ゲーム第3停止で50〜300枚を上乗せします。7G目以降はリプレイかレア役で上乗せして継続し、ハズレかベルの第3停止で枚数が決まります。</p>" +
  "<p>メダルは無料で、課金・換金はありません。残りが3枚未満になると、リプレイ消化後に500枚ずつ借りられます。</p></details>" +
  "<details><summary>セッション・ST・上位ライブの流れ</summary>" +
  "<h3>夜の公園</h3><p>通常時の1・101・251・401・601G目に二人で夜の公園へ。16〜32Gを過ごした次のレバーで、練習に進むか、いつもの場所に戻ります。</p>" +
  "<p>赤いセリフや、二人そろって「せーの、あの曲をもう一度！」と声を合わせたら練習の大チャンス！</p>" +
  "<h3>楽屋と練習</h3><p>「もうすぐ出番かな？」など、二人の掛け合いが2G続いたら、次のレバーに注目。鏡のライトがつくと楽屋に移ります。</p>" +
  "<p>レア役や、通常時の51・151・301・501・701Gで出番の予感。楽屋にいるのは16〜32G。会話の途中から練習に進むこともあります。</p>" +
  "<p>通常時の750G目やレア役で、直接練習に進むこともあります。</p>" +
  "<p>何G目かは右上で確認できます。目盛りの暗い枠はこれから。白は予告なし、青はスキルアップ、緑はフルコンボ、赤はエクセレント。色付きの目盛りが多いほど、とくに赤が出ると期待大！</p>" +
  "<p>後半は「？」が白い光に変わり、下段の目盛りが出ます。最後の枠に出るギターとドラムの「セッション柄」は挑戦の印。成功は曲の最後に分かります。</p>" +
  "<p>8G目にそのまま後半の練習へ進むことがあります。楽曲に挑むときは、8G目か16G目を止めた次のレバーでスタート。曲名横の★が多いほどチャンス。3Gでクリアすればセッションへ！</p>" +
  "<p>練習中のレア役でも当選のチャンス。スタンプカードが出たらリプレイ12回で追加抽選。練習中にもう一度当選すると超セッションへ。</p>" +
  "<h3>結果の見方</h3><p>「最後の一音は…!?」などの合図が出たら、次のレバーで結果が分かります。MAX BETだけでは進みません。最初の曲を逃しても「練習継続！」で後半に進むことがあります。</p>" +
  "<p>当選時はリールが逆回転し、中段にセッション柄が3つ揃います。導光板が水色ならセッション、虹色ならボーナス！ 続けて本回転が始まります。</p>" +
  "<h3>セッションの進み方</h3><p>セッションと超セッションは最大8G。当選したら残りゲーム数にかかわらず、次のレバーで「プロローグBONUS」（100枚）からライブRUSHが始まります。</p>" +
  "<p>レバーでリールが止まって枠が光ったら、色に注目。青・黄・緑・赤の順にチャンスで、虹なら成功です。リールが1コマずれて止まり、当選なら逆回転して中段にセッション柄が揃います。" +
  "小役を引くと次のレバーの逆回転を抽選し、レア役なら緑以上。強レア役と中段チェリー、最終Gのレア役なら次のレバーで虹です。超セッションは成功しやすくなります。</p>" +
  "<p>和楽器セッションは和太鼓と三味線で最大10Gの合奏。リプレイや弱レア役でチャンス。最終Gに外れても、虹の逆回転で復活することがあります。「響き合うか…!?」の次のレバーで結果が分かります。</p>" +
  "<h3>天井と引き戻し</h3><p>ライブRUSH間の天井は最大850G。初回STで終了すると600G、和楽器セッション失敗後は250Gに短縮。通常ライブのアンコールST終了時にも短縮を抽選します。天井22G前は本作独自の最終予告のチャンス。天井は予告中・セッション中も有効です。</p>" +
  "<p>上位ライブ終了後、100G以内の当選で上位に復帰。101G目に夜の公園へ進んだら、公園から練習を経て入るセッションの結果まで有効です。</p>" +
  "<h3>ライブRUSHの3つのST</h3><p>「プロローグBONUS」100枚の間に、レア役でスキルを抽選します。続く初回ST（20G）でボーナスを引くと前半ST（50G）へ。前半はボーナス後も残りG数を引き継ぎます。アンコールST（10G）はボーナスごとに10Gへ戻ります。</p>" +
  "<h3>スキルランプ</h3><p>左からリプレイ・チェリー・スイカ・弱セッション目。ドラムはチェリー、ギターはスイカが常時V。上位ライブでは両方がVです。</p>" +
  "<p>初回STと前半STでは、ギフトなどで点灯したランプの対応役を引くと必ず物語に発展します。アンコールSTでは4つのランプがすべて点灯し、リプレイとすべてのレア役で必ず発展します。</p>" +
  "<p>どのSTでも、V点灯中の対応役・強セッション目・中段チェリーなら第3停止で金のVが出てボーナス確定。次のレバーで物語へ進みます。</p>" +
  "<h3>ストーリー</h3><p>STの通常画面では、リプレイかレア役で二人の掛け合いが始まります。V確定の役ならセリフが赤くなります。</p>" +
  "<p>次のレバーで逆回転してセッション柄が3つ揃うと、2〜6Gの物語が始まります。「消えたカウント」「アドリブの応酬」「最後のユニゾン」の3種類です。</p>" +
  "<p>物語の間はSTの残りG数を保ち、リプレイやレア役で当選・昇格を抽選します。液晶の枠は青→黄→緑→赤→虹の順に1Gずつ、最大5段階。色が上がるたびに二人に寄ります。最後の1Gは同じ色で決着。虹はボーナス確定です。</p>" +
  "<p>「ラスト一音」が出たら第1停止に注目。カットインは、なし→通常→赤の順に期待が高まります。カットインや枠が赤でも外れることがあります。</p>" +
  "<p>決着の次のレバーで結果を1G表示します。失敗画面のゲームで当選すると、次のレバーでリールが逆回転し、セッション図柄揃いでボーナスを告知します。外れても、スキルと次回ダブル以上のWは次のボーナスまで残ります。</p>" +
  "<h3>ギフト</h3><p>ボーナスでは100ptごとにゲージ上にプレゼントが登場。開封後は当たった特典のアイコンか、はずれを示す空箱が表示されます。" +
  "200ptと600ptの赤は必ず特典を獲得、それ以外の白は当たりが少なめ。Wやスキルのランプをチェックしよう。赤7シングルは全ゲーム、青7とエピソードは最初の5Gが加速状態です。</p>" +
  "<h3>上位ライブ</h3><p>ボーナスで1,000ptを集めて前半STを終えると和楽器セッションへ。アンコールSTで達成するとボーナス終了後に突入します。和楽器セッションに成功すると全ボーナスが200枚以上の上位ライブへ。上位ライブでは1,000ptで前半STが復活します。</p>" +
  "<h3>DUAL DRIVE</h3><p>通常時やセッション中の中段チェリーの一部、和楽器セッション中の中段チェリー、和楽器セッション成功の一部で特別ライブへ。</p>" +
  "<p>新曲に合わせて7Gの上乗せに挑戦。毎回50枚以上、リプレイは100枚以上、弱セッション目は200枚以上、チェリー・スイカ・強セッション目は300枚以上。レア役は残りG数を減らしません。</p>" +
  "<p>7つのランプを点灯して専用ボーナスへ。ここでもチェリー、スイカ、強セッション目で枚数を上乗せし、払い出し完了で上位ライブかDUAL DRIVE再演へ進みます。</p>" +
  "<h3>グランドフィナーレ</h3><p>1回のライブで差枚が＋2,400枚以上になり、ボーナスの払い出しを終えると、屋上の花火と新曲「明日の一曲目」が流れます。その後は上位ライブの前半ST（50G）へ。1/32でDUAL DRIVEに入ります。</p>" +
  "<p>次の完走までの差枚は、フィナーレが発生した時点から数えます。借りたメダルは差枚に含みません。現在の差枚は遊技データで確認できます。</p>" +
  "<p>実機の公開情報を参考にした独自の抽選です。</p></details>";
const audioKeys = ["music", "fx"] as const;
const soundNames = { music: "BGM", fx: "効果音" };
export function settings(
  s: GameState,
  dialog: Dialog,
  save: Action,
  sound: boolean,
) {
  dialog(
    "遊び方・設定",
    quickMenu(s) +
      guide +
      "<details><summary>演奏とリズム記録</summary><p>楽曲チャレンジ、セッション、ST、ボーナスで手動停止したときのリズムを記録できます。「遊技データ」の「演奏記録」で確認できます。記録はメダルや抽選に影響しません。</p>" +
      "<p>スロットの演出では音楽ゲームの画面は表示しません。譜面を見ながら演奏できるのは、サウンドルームの単独演奏だけです。「金ネームへの道」から「楽曲」を選んでください。</p></details>" +
      '<h3 id="controlTitle" tabindex="-1">操作・演出</h3>' +
      displayMenu() +
      '<label class="switch">MAX BETとレバーを分ける' +
      '<input id="manualBet" type="checkbox"></label><p class="hint">3枚を投入したら、レバーをタップするか下に引いてください。リプレイ時は追加の投入が不要です。</p>' +
      (typeof navigator.vibrate === "function"
        ? '<label class="switch">タップ時に振動<input id="vibrate" type="checkbox"></label>'
        : "") +
      '<label>演出動画<select id="moviesMode"></select></label>' +
      '<label>遊技中のセリフ字幕<select id="subtitles"></select></label>' +
      '<label>告知ランプ<select id="signal"></select></label>' +
      '<p class="hint" id="signalHint"></p>' +
      '<label class="switch">手動停止のリズムを記録<input id="rhythm" type="checkbox"></label>' +
      '<label for="timing">演奏タイミング補正</label><div class="adjust"><input type="range" min="-250" max="250" step="5" id="timing" value="' +
      s.timing +
      '"><output id="offsetLabel">' +
      s.timing +
      ' ms</output><button id="resetTiming">0 に戻す</button></div><p class="hint">単独演奏で SLOW が多ければ＋、FAST が多ければ−へ。リール停止の記録にも同じ補正を使います。</p>' +
      '<button id="startCheck">8拍タップして補正値を測る</button><p id="checkWarning" class="hint" hidden>サウンドと効果音をオンにしてください。</p>' +
      '<h3 id="soundTitle" tabindex="-1">サウンド</h3>' +
      '<label>ST中のBGM<select id="setlist"></select></label><p class="hint">自動ではプロローグの後にST専用曲が流れます。お好みで2曲から指定できます。</p>' +
      audioKeys
        .map(
          (key) =>
            '<label class="volume">' +
            soundNames[key] +
            '<input type="range" id="' +
            key +
            '" min="0" max="100" value="' +
            levels[key] +
            '"><output>' +
            levels[key] +
            "</output></label>",
        )
        .join("") +
      credits() +
      '<button class="primary" id="ok">戻る</button>',
  );
  const notices = element(HTMLDetailsElement, "#credits");
  notices.ontoggle = () => {
    if (notices.open) notices.scrollIntoView({ block: "start" });
  };
  bindDisplayMenu();
  $("story").onclick = () => gallery(s, dialog, save, sound);
  const back = () => settings(s, dialog, save, sound);
  bindMenu(s, dialog, back);
  $("payoutTable").onclick = () =>
    showPayouts(dialog, back, s.moviesMode === "all");
  for (const id of ["manualBet", "rhythm", "vibrate"] as const) {
    const input = document.querySelector<HTMLInputElement>("#" + id);
    if (!input) continue;
    input.checked = s[id];
    input.onchange = () => {
      s[id] = input.checked;
      save();
    };
  }
  function bindChoice<
    K extends "subtitles" | "moviesMode" | "signal" | "setlist",
  >(id: K, choices: [GameState[K], string][]) {
    const select = element(HTMLSelectElement, "#" + id);
    for (const [key, title] of choices)
      select.add(new Option(title, key, false, s[id] === key));
    select.onchange = () => {
      const choice = choices[select.selectedIndex];
      if (!choice) return;
      s[id] = choice[0];
      save();
    };
  }
  bindChoice(
    "moviesMode",
    labelled(moviesModes, {
      all: "すべて再生",
      major: "セッション・ST・大当たり",
      off: "再生しない",
    }),
  );
  bindChoice(
    "subtitles",
    labelled(subtitleModes, { on: "常に表示", off: "表示しない" }),
  );
  bindChoice("setlist", [
    ["auto", "ステージに合わせる"],
    ...atTracks.map((id): [typeof id, string] => [id, tracks[id][0]]),
  ]);
  bindChoice(
    "signal",
    labelled(signalModes, { normal: "標準", early: "先バレ", win: "一発告知" }),
  );
  function describe() {
    $("signalHint").textContent = {
      normal:
        "予告とリールの動きでチャンスを知らせます。告知方法を変えても当選率は変わりません。",
      early:
        "レバーで赤い音符が点灯したらチャンス。練習や物語のきっかけでも光り、そのまま外れることがあります。",
      win: "セッションやボーナスの当選、和楽器セッションの成功を告げる次のレバーで、金色のVが点灯します。",
    }[s.signal];
  }
  describe();
  $("signal").addEventListener("change", describe);
  $("setlist").addEventListener("change", () => {
    if (s.mode === "rush" || s.bonusType === "opening") unlock(sound, s);
  });
  $("startCheck").onclick = () => {
    if (!sound || !levels.fx) {
      $("checkWarning").hidden = false;
      return;
    }
    calibrate(s, dialog, save, () => settings(s, dialog, save, sound));
  };
  const updateTiming = () => {
    s.timing = $("timing").valueAsNumber;
    $("offsetLabel").value = s.timing + " ms";
    save();
  };
  $("timing").oninput = updateTiming;
  $("resetTiming").onclick = () => {
    $("timing").valueAsNumber = 0;
    updateTiming();
  };
  for (const key of audioKeys) {
    const input = $(key);
    input.oninput = () => {
      levels[key] = input.valueAsNumber;
      if (input.nextElementSibling instanceof HTMLOutputElement)
        input.nextElementSibling.value = String(levels[key]);
      unlock(sound, s);
      save();
    };
    $(key).onchange = () => {
      if (key === "fx") pad(1);
    };
  }
  $("ok").onclick = () => $("panel").close();
}
