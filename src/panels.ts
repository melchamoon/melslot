import { displayMenu, bindDisplayMenu } from "./display-controls.ts";
import { trackNames, tracks } from "./tracks.ts";
import { instruments } from "./chart.ts";
import { isFlag } from "./engine/rules.ts";
import { $, element } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import type { Flag, GameState } from "./engine/types.ts";
import { calibrate } from "./soundcheck.ts";
import { liveNet } from "./engine/results.ts";
import { bindMenu, quickMenu } from "./machine-menu.ts";
import { resultsPanel } from "./analysis-panel.ts";
import { trend } from "./trend.ts";
import { asset } from "./files.ts";
import { symbols, flags } from "./engine/game.ts";
import { levels, unlock, speak, pad } from "./audio.ts";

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
      '<button id="openAnalysis">設定別の出玉率・小役・CZ成功率</button>' +
      rows({
        総回転数: number(s.games) + " G",
        AT間: number(s.since) + " G",
        CZ突入: number(s.cz) + " 回",
        AT初当たり: number(s.at) + " 回",
        大当たり: number(s.hits) + " 回",
        "DUAL DRIVE": number(s.legends) + " 回",
        "上位CZ / 上位AT": number(s.extra) + " / " + number(s.top) + " 回",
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
        強制フラグ使用: number(s.forced) + " 回",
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
function payouts() {
  return (
    [
      [[1], "ベル・共通ベル", "15枚"],
      [[6], "ピエロ", "リプレイ"],
      [[2], "チェリー", "2枚"],
      [[4], "スイカ", "5枚"],
      [[5], "チャンス目", "1枚"],
      [[5, 2, 5], "強チャンス目", "1枚"],
      [[0], "赤7", "100枚 / ダブル200枚以上"],
      [[3], "青7", "平均385枚"],
      [[7], "金7", "500枚＋上位AT / 特化ゾーン"],
    ] as const
  )
    .map(
      ([ids, label, amount]) =>
        '<div class="payout">' +
        ids
          .map(
            (i) =>
              '<img alt="" src="' +
              asset("assets/reels/" + symbols[i] + ".png") +
              '">',
          )
          .join("") +
        "<span>" +
        label +
        "</span><b>" +
        amount +
        "</b></div>",
    )
    .join("");
}
const guide =
  '<details id="howto"><summary>遊び方と配当</summary>' +
  "<p>START で3枚掛け。青いボタンかリールをタップして停止。基本は中央の横1ラインで、共通ベルは右下がりに揃います。中央のSTOPでも1つずつナビ順に止まります。PCではスペースキーで中央ボタンを操作、1・2・3で左・中・右を停止できます。</p>" +
  "<p>数字が出たら1→2→3の順で15枚。順番を間違えると1枚です。オートはナビに従います。通常のウェイトは前回の開始から4.1秒です。WAITを押すと次の1Gを予約し、もう一度押すと取り消します。</p>" +
  "<p>同じ図柄を3つ揃えます。強チャンス目のみ「BAR・チェリー・BAR」。7はボーナスの払い出し目標です。</p>" +
  payouts() +
  "<p>赤7は中段と下段のダブル揃いで200枚以上。エピソードは300枚、カウントダウン発生時は1,000・2,000・3,000枚のいずれかです。青7は7回のPUSHで1音につき50〜500枚を加算します。PUSHは演出のみで、メダルを消費せず、速さも結果に影響しません。</p>" +
  "<p>メダルは無料で、課金・換金はありません。残りが3枚未満になると、リプレイ消化後に500枚ずつ借りられます。</p></details>" +
  "<details><summary>CZ・AT・上位ライブの流れ</summary>" +
  "<h3>変換高確と予告</h3><p>チェリー、スイカ、チャンス目などでリールが逆回転すると、3Gのセッション予告へ。変換高確は20〜35G。変換高確の帯が出ている間は弱レア役の62.5%で変換。予告中は逆回転しません。</p>" +
  "<p>100・250・400・600・750Gなどでも予告が発生。スタンプカードが出たらリプレイ12回で追加抽選。予告中の二重当選で超セッションへ。</p>" +
  "<h3>セッション CZ</h3><p>8Gで成功を引くと最終ゲームでライブが開幕。通常CZは約53%、超セッションは約83%。どちらも最終Gは弱レア役でも成功。リールが3段階でロックし、FREEZEが出ればATへ。</p>" +
  "<h3>天井と引き戻し</h3><p>AT間の天井は最大850G。初回20Gで終了すると600G、上位CZ失敗後は250Gに短縮。通常ATの後半終了時にも短縮を抽選します。天井20G前は本作独自の最終予告のチャンス。天井は予告中・CZ中も有効です。</p>" +
  "<p>上位AT終了後、100G以内の当選で上位に復帰。100Gで始まった予告からCZに入った場合は、その結果まで有効です。</p>" +
  "<h3>ライブRUSH AT</h3><p>オープニングで100枚以上払い出した後、20Gのライブ。ドラムはチェリー、ギターはスイカがチャンス。初ボーナスの後は前半50Gと後半10G。前半は残りG数を引き継ぎ、後半はボーナスごとに10Gへ戻ります。</p>" +
  "<h3>スキルランプとHOLD</h3><p>ドラムはチェリー、ギターはスイカが常時V。上位では両方点灯します。暗いランプは通常、点灯で対応役のHOLD、Vで対応役のボーナスが確定します。HOLD中の2Gは残りG数を維持。1G目のリプレイやレア役で当選・昇格のチャンス、2G目に結果が出ます。</p>" +
  "<p>オープニングを除くボーナス中に100ptごとにギフト抽選。リプレイ・チェリー・スイカ・チャンス目のいずれかのランプが強化されたり、Wが点灯したりします。強化は対応役でHOLDに入るまで、Wは次のボーナスがダブル以上になるまで有効です。</p>" +
  "<h3>上位ライブ</h3><p>ボーナスで1,000ptを集めて前半を終えると上位CZへ。後半で達成するとボーナス終了後に突入します。10Gの上位CZに成功すると全ボーナスが200枚以上の上位ATへ。上位ATでは1,000ptで前半が復活します。</p>" +
  "<h3>DUAL DRIVE</h3><p>金7の一部と上位CZ成功の一部で特別ライブへ。新曲に合わせて7Gの上乗せに挑戦。毎回50枚以上、リプレイは100枚以上、チャンス目は200枚以上、チェリー・スイカ・強チャンス目は300枚以上。レア役は残りG数を減らしません。</p>" +
  "<p>7つのランプを点灯して専用ボーナスへ。ここでもチェリー、スイカ、強チャンス目で枚数を上乗せし、払い出し完了で上位ATかDUAL DRIVE再演へ進みます。</p>" +
  "<h3>グランドフィナーレ</h3><p>1回のライブで差枚が＋2,400枚以上になり、ボーナスの払い出しを終えると、屋上の花火と新曲「明日の一曲目」が流れます。その後は上位ATの前半50Gへ。1/32でDUAL DRIVEに入ります。</p>" +
  "<p>次の完走までの差枚は、フィナーレが発生した時点から数えます。借りたメダルは差枚に含みません。現在の差枚は遊技データで確認できます。</p>" +
  "<p>実機の公開情報を参考にした独自の抽選です。設定によってCZ、AT、ボーナスの振り分けが変わります。</p></details>";
const audioKeys = ["music", "fx", "voice"] as const;
const soundNames = { music: "BGM", fx: "効果音", voice: "ボイス" };
export function settings(
  s: GameState,
  dialog: Dialog,
  save: Action,
  options: SettingsOptions,
) {
  dialog(
    "遊び方・設定",
    quickMenu() +
      guide +
      "<details><summary>リズムセッション</summary><p>ドラムやギターの練習中、CZ・ATの手動プレイで、光るラインとノーツが重なるタイミングに合わせてリールを停止。ドラムは下へ、ギターは上へ流れます。" +
      "PERFECT・GREATでコンボが続きます。演奏成績はメダルや抽選に影響しません。曲だけを演奏したいときは、液晶右上の本をタップし、楽曲から選んでください。</p></details>" +
      '<h3 id="controlTitle" tabindex="-1">操作・演出</h3>' +
      displayMenu() +
      '<label class="switch">MAX BETとレバーを分ける' +
      '<input id="manualBet" type="checkbox"></label><p class="hint">3枚を投入したら、レバーをタップするか下に引いてください。リプレイ・オート中は自動で投入します。</p>' +
      (typeof navigator.vibrate === "function"
        ? '<label class="switch">タップ時に振動<input id="vibrate" type="checkbox"></label>'
        : "") +
      '<label>ウェイト解除中のオート速度<select id="autoSpeed"></select></label><label>オートの回転上限' +
      '<select id="autoLimit"></select></label><label>オートを止めるタイミング<select id="autoPause"></select></label><label>演出動画' +
      '<select id="moviesMode"></select></label>' +
      '<label>遊技中のセリフ字幕<select id="subtitles"></select></label>' +
      '<label>告知ランプ<select id="signal"></select></label>' +
      '<p class="hint" id="signalHint"></p>' +
      '<label class="switch">リズム判定<input id="rhythm" type="checkbox"></label>' +
      '<label for="timing">演奏タイミング補正</label><div class="adjust"><input type="range" min="-250" max="250" step="5" id="timing" value="' +
      s.timing +
      '"><output id="offsetLabel">' +
      s.timing +
      ' ms</output><button id="resetTiming">0 に戻す</button></div><p class="hint">SLOW が多ければ＋、FAST が多ければ−へ。音の遅延に合わせて判定と表示が一緒に動きます。</p>' +
      '<button id="startCheck">8拍タップして補正値を測る</button><p id="checkWarning" class="hint" hidden>サウンドと効果音をオンにしてください。</p>' +
      '<h3 id="soundTitle" tabindex="-1">サウンド</h3>' +
      '<label>AT中のBGM<select id="setlist"></select></label><p class="hint">選んだ曲のテンポに合わせてノーツとステージも変化します。ボーナスと特化ゾーンは専用曲です。</p>' +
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
      '<p class="credits">音声合成　VOICEVOX Nemo</p>' +
      '<button class="primary" id="ok">戻る</button>',
  );
  bindDisplayMenu();
  bindMenu(s, dialog, options.choose, () => settings(s, dialog, save, options));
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
    K extends
      | "autoLimit"
      | "autoSpeed"
      | "autoPause"
      | "subtitles"
      | "moviesMode"
      | "signal"
      | "setlist",
  >(id: K, choices: [GameState[K], string][]) {
    const select = element(HTMLSelectElement, "#" + id);
    for (const [key, title] of choices)
      select.add(new Option(title, String(key), false, s[id] === key));
    select.onchange = () => {
      const choice = choices[select.selectedIndex];
      if (!choice) return;
      s[id] = choice[0];
      save();
    };
  }
  bindChoice(
    "autoLimit",
    [0, 10, 30, 100, 300, 1000].map((n) => [
      n,
      n ? number(n) + " G" : "上限なし",
    ]),
  );
  bindChoice("autoSpeed", [
    [1, "標準"],
    [2, "2倍"],
    [4, "4倍"],
  ]);
  bindChoice("autoPause", [
    ["never", "停止しない"],
    ["cz", "CZ・AT・大当たり"],
    ["at", "AT・大当たり"],
    ["bonus", "大当たり"],
    ["premium", "プレミア・特化ゾーン"],
  ]);
  bindChoice("moviesMode", [
    ["all", "すべて再生"],
    ["major", "CZ・AT・大当たりのみ"],
    ["off", "再生しない"],
  ]);
  bindChoice("subtitles", [
    ["auto", "ミュート・声量0のとき"],
    ["on", "常に表示"],
    ["off", "表示しない"],
  ]);
  bindChoice("setlist", [
    ["auto", "ステージに合わせる"],
    ...trackNames.map((id): [typeof id, string] => [id, tracks[id][0]]),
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
        "レバーで赤い音符が点灯すれば、セッション予告・HOLD・CZ・AT・ボーナスのいずれか。予告とHOLDは失敗することもあります。",
      win: "CZ・AT・ボーナスなどの当選ゲームで虹色のVが点灯。CZ中は成功を引いた瞬間にお知らせします。",
    }[s.signal];
  }
  describe();
  $("signal").addEventListener("change", describe);
  $("setlist").addEventListener("change", () => {
    if (s.mode === "rush" || s.bonusType === "opening")
      unlock(options.sound, s);
  });
  $("startCheck").onclick = () => {
    if (!options.sound || !levels.fx) {
      $("checkWarning").hidden = false;
      return;
    }
    calibrate(s, dialog, save, () => settings(s, dialog, save, options));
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
      unlock(options.sound, s);
      save();
    };
    $(key).onchange = () => {
      if (key === "voice") void speak("session");
      if (key === "fx") pad(1);
    };
  }
  for (const [v, label] of Object.entries({ "": "通常抽選", ...flags }))
    $("force").add(new Option(label, v, false, v === options.force));
  const settingsList = [1, 2, 3, 4, 5, 6] as const;
  for (const i of settingsList)
    $("setting").add(
      new Option("設定 " + i, String(i), false, s.setting === i),
    );
  $("setting").onchange = () => {
    s.setting = settingsList[$("setting").selectedIndex] ?? s.setting;
    save();
  };
  $("force").onchange = () => {
    const flag = $("force").value;
    if (flag !== "" && !isFlag(flag)) return;
    options.force = flag;
    options.choose(flag);
  };
  $("ok").onclick = () => $("panel").close();
}
interface SettingsOptions {
  sound: boolean;
  force: Flag | "";
  choose: (flag: Flag | "") => void;
}
