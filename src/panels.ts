import { debugBuild } from "./build.ts";
import { credits } from "./credits.ts";
import { displayMenu, bindDisplayMenu } from "./display-controls.ts";
import { atTracks, tracks } from "./tracks.ts";
import { instruments } from "./chart.ts";
import { $, element } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { calibrate } from "./soundcheck.ts";
import { liveNet } from "./engine/results.ts";
import { gallery } from "./gallery.ts";
import { bindMenu, quickMenu } from "./machine-menu.ts";
import { resultsPanel } from "./analysis-panel.ts";
import { trend } from "./trend.ts";
import { symbolSource } from "./symbols.ts";
import { levels, unlock, pad } from "./audio.ts";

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
          (r.upper ? "上位" : "") +
          "AT　" +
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
        AT間: number(s.since) + " G",
        セッション突入: number(s.cz) + " 回",
        AT初当たり: number(s.at) + " 回",
        大当たり: number(s.hits) + " 回",
        "DUAL DRIVE": number(s.legends) + " 回",
        和楽器セッション: number(s.extra) + " 回",
        上位AT: number(s.top) + " 回",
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
        最大AT払い出し: number(s.best) + " 枚",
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
const reelGuide =
  "<p>セッションで二人が掛け合いを始めたら、次の一音に注目。チェリーは左下段（BARの下）、スイカは右下がりです。最大4コマ引き込みます。</p>" +
  "<p>ベルは上段、共通ベルは右下がり、リプレイは中段。弱セッション目は中段にリプレイ・リプレイ・花。強セッション目は同じ並びが上段に揃い、左下段にチェリーが止まります。</p>" +
  "<p>目押しや押し順を外すとそのゲームの払い出しは0枚です。セッションや上乗せの抽選結果は変わりません。7はボーナスの種類を表します。目押しは不要です。</p>";
function payouts() {
  return (
    [
      [[1], "ベル・共通ベル", "15枚"],
      [[6], "リプレイ", "再遊技"],
      [[2], "チェリー", "2枚"],
      [[4], "スイカ", "5枚"],
      [[6, 6, 7], "弱セッション目", "1枚"],
      [[6, 6, 7], "強セッション目", "1枚"],
      [[2], "中段チェリー", "2枚"],
      [[0], "赤7", "100枚 / W 200〜350枚"],
      [[3], "青7", "300枚到達後も加算"],
      [[3], "上位の青7", "同じ配当・プレミア演出"],
    ] as const
  )
    .map(
      ([ids, label, amount]) =>
        '<div class="payout">' +
        ids.map((i) => '<img alt="" src="' + symbolSource(i) + '">').join("") +
        "<span>" +
        label +
        "</span><b>" +
        amount +
        "</b></div>",
    )
    .join("");
}
function showPayouts(dialog: Dialog, back: Action) {
  dialog(
    "配当表",
    payouts() +
      reelGuide +
      "<p>7の枚数はボーナスの払い出し目標です。青7は300枚到達の次のゲームまで上乗せし、押し順ベル以外の小役でさらに継続します。</p>" +
      '<button id="backToMenu">設定へ戻る</button>',
  );
  $("backToMenu").onclick = back;
}
const guide =
  '<details id="howto"><summary>遊び方</summary>' +
  "<p>下のイラストか左のレバーをタップすると3枚で回転開始。もう一度タップするたびに、液晶の数字の順でリールが1つ止まります。数字がなければ左から止まります。</p>" +
  "<p>青いボタンやリールを直接タップしても止められます。数字が出たら1→2→3の順で15枚。すべて止めたら、すぐ次のゲームを始められます。</p>" +
  "<p>PCではスペースキーが下のイラストと同じ操作です。1・2・3キーで左・中・右のリールを止められます。</p>" +
  "<p>楽曲やアンコールの動画中もすぐに止められます。動画だけ飛ばすときは液晶をタップしてください。</p>" +
  "<p>左中段チェリーの確率は1/16,384。通常時はAT直撃かDUAL DRIVE、AT中はダブル以上と1,000ptを獲得。和楽器セッションではDUAL DRIVEへ進みます。</p>" +
  "<h3>LIVE JUDGE</h3><p>STでボーナスが確定したら、次のレバーで1GのLIVE JUDGE。3つのリールを止め、その次のレバーで初めて種類を抽選します。このレバーにはメダルを使いません。</p>" +
  "<p>赤7シングルなら100枚。赤7ダブルと青7は、7が揃った次のゲームから枚数を決めます。</p>" +
  "<p>赤7ダブルはPUSHを連打するか長押しして200〜350枚を獲得。押す速さで枚数は変わりません。</p>" +
  "<p>青7はレバーと3回の停止で、それぞれ5〜50枚を加算。300枚に届いたら次のゲームで終了します。押し順ベル以外の小役を引くと、さらにもう1ゲーム続きます。</p>" +
  "<p>メダルは無料で、課金・換金はありません。残りが3枚未満になると、リプレイ消化後に500枚ずつ借りられます。</p></details>" +
  "<details><summary>セッション・ST・上位ライブの流れ</summary>" +
  "<h3>夜の公園ステージ</h3><p>通常時の1・101・251・401・601G目に二人で夜の公園へ。16〜32Gを過ごした次のレバーで、練習に進むか、いつもの場所に戻ります。</p>" +
  "<p>赤いセリフや、二人そろって「せーの、あの曲をもう一度！」と声を合わせたら練習の大チャンス！</p>" +
  "<h3>楽屋ステージと練習</h3><p>「もうすぐ出番かな？」など、二人の掛け合いが2G続いたら、次のレバーに注目。鏡のライトがつくと楽屋ステージです。</p>" +
  "<p>レア役や、通常時の51・151・301・501・701Gで出番の予感。楽屋ステージは16〜32G。会話の途中から練習に進むこともあります。</p>" +
  "<p>通常時の750G目やレア役で、直接練習に進むこともあります。</p>" +
  "<p>何G目かは右上で確認できます。目盛りの暗い枠はこれから。白は予告なし、青はスキルアップ、緑はフルコンボ、赤はエクセレント。色付きの目盛りが多いほど、とくに赤が出ると期待大！</p>" +
  "<p>後半は、前半最後の「？」は白い光だけになり、下段に後半の目盛りが出ます。最後の花はセッションへの挑戦の印です。成功は曲の最後に判明します。</p>" +
  "<p>8G目のレバーで楽曲に挑むか、練習を続けて16G目のレバーで勝負。曲名横の★が多いほどチャンス。3Gでクリアすればセッションへ！</p>" +
  "<p>練習中のレア役でも当選のチャンス。スタンプカードが出たらリプレイ12回で追加抽選。練習中にもう一度当選すると超セッションへ。</p>" +
  "<h3>結果の見方</h3><p>「最後の一音は…!?」などの合図が出たら、次のレバーで結果が分かります。MAX BETだけでは進みません。最初の曲を逃しても「練習継続！」で後半に進むことがあります。</p>" +
  "<p>当選時はリールが逆回転して中段に花が3つ揃います。導光板が水色ならセッション、虹色ならボーナス！ そのまま次のゲームが回り始めます。</p>" +
  "<h3>セッションの進み方</h3><p>セッションと超セッションは最大8G。当選したら残りの小節を待たず、次のレバーでAT開始の「プロローグBONUS」（100枚）をお知らせします。</p>" +
  "<p>超セッションではリプレイやベルにも注目。強レア役は成功、最終Gは弱レア役でも成功します。ロックは最大3段階。2G続けて同じ奏者が登場すると期待大。FREEZEで成功です。</p>" +
  "<p>和楽器セッションは和太鼓と三味線で最大10Gの合奏。リプレイや弱レア役でチャンス。最終Gの復活はENCORE。「響き合うか…!?」の次のレバーで結果が分かります。</p>" +
  "<h3>天井と引き戻し</h3><p>AT間の天井は最大850G。初回STで終了すると600G、和楽器セッション失敗後は250Gに短縮。通常ATのアンコールST終了時にも短縮を抽選します。天井22G前は本作独自の最終予告のチャンス。天井は予告中・セッション中も有効です。</p>" +
  "<p>上位AT終了後、100G以内の当選で上位に復帰。101G目に夜の公園へ進んだら、公園から練習を経て入るセッションの結果まで有効です。</p>" +
  "<h3>ライブRUSHの3つのST</h3><p>「プロローグBONUS」100枚の間に、レア役でスキルを抽選します。続く初回ST（20G）でボーナスを引くと前半ST（50G）へ。前半はボーナス後も残りG数を引き継ぎます。アンコールST（10G）はボーナスごとに10Gへ戻ります。</p>" +
  "<h3>スキルランプ</h3><p>左からリプレイ・チェリー・スイカ・弱セッション目。対応役を引くと点灯中はチャンス、Vならボーナス確定。ドラムはチェリー、ギターはスイカが常時V。上位ATでは両方がVです。</p>" +
  "<p>アンコールSTでは4つの対応役がすべてLv.1以上。Lv.1のリプレイは50%、レア役は80%で物語へ。どのSTも、V対応役・強セッション目・中段チェリーなら第3停止で金のVが出て、必ず物語に進みます。</p>" +
  "<h3>ストーリー</h3><p>どのSTでも、レバーでリールが逆回転して花が3つ揃うと、2〜5Gの物語が始まります。「消えたカウント」「アドリブの応酬」「最後のユニゾン」の3つの物語があります。</p>" +
  "<p>物語の間はSTの残りG数を保ち、リプレイやレア役で当選・昇格を抽選します。液晶の枠は青→黄→緑→赤。長く続くほど期待大ですが、赤でも確定ではありません。</p>" +
  "<p>決着の次のレバーで結果を1G表示します。外れても、スキルと次回ダブル以上のWは次のボーナスまで残ります。</p>" +
  "<h3>ギフトチェック</h3><p>ボーナスでは100ptごとにギフトを集めて、最後にまとめて開封。白は33%、赤は必ず特典を獲得。Wやスキルのランプをチェックしよう。赤7シングルは全ゲーム、青7とエピソードは最初の5Gが加速状態です。</p>" +
  "<h3>上位ライブ</h3><p>ボーナスで1,000ptを集めて前半STを終えると和楽器セッションへ。アンコールSTで達成するとボーナス終了後に突入します。和楽器セッションに成功すると全ボーナスが200枚以上の上位ATへ。上位ATでは1,000ptで前半STが復活します。</p>" +
  "<h3>DUAL DRIVE</h3><p>通常時やセッション中の中段チェリーの一部、和楽器セッション中の中段チェリー、和楽器セッション成功の一部で特別ライブへ。</p>" +
  "<p>新曲に合わせて7Gの上乗せに挑戦。毎回50枚以上、リプレイは100枚以上、弱セッション目は200枚以上、チェリー・スイカ・強セッション目は300枚以上。レア役は残りG数を減らしません。</p>" +
  "<p>7つのランプを点灯して専用ボーナスへ。ここでもチェリー、スイカ、強セッション目で枚数を上乗せし、払い出し完了で上位ATかDUAL DRIVE再演へ進みます。</p>" +
  "<h3>グランドフィナーレ</h3><p>1回のライブで差枚が＋2,400枚以上になり、ボーナスの払い出しを終えると、屋上の花火と新曲「明日の一曲目」が流れます。その後は上位ATの前半ST（50G）へ。1/32でDUAL DRIVEに入ります。</p>" +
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
      "<details><summary>演奏とリズム記録</summary><p>楽曲チャレンジ、セッション、AT、ボーナスで手動停止したときのリズムを記録できます。「遊技データ」の「演奏記録」で確認できます。記録はメダルや抽選に影響しません。</p>" +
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
  $("payoutTable").onclick = () => showPayouts(dialog, back);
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
  bindChoice("moviesMode", [
    ["all", "すべて再生"],
    ["major", "セッション・AT・大当たり"],
    ["off", "再生しない"],
  ]);
  bindChoice("subtitles", [
    ["on", "常に表示"],
    ["off", "表示しない"],
  ]);
  bindChoice("setlist", [
    ["auto", "ステージに合わせる"],
    ...atTracks.map((id): [typeof id, string] => [id, tracks[id][0]]),
  ]);
  bindChoice("signal", [
    ["normal", "標準"],
    ["early", "先バレ"],
    ["win", "一発告知"],
  ]);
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
