import { $ } from "./dom.ts";
import type { Action, Dialog } from "./dom.ts";
import { payoutCells, payoutExamples } from "./payout-examples.ts";
import type { PayoutExample } from "./payout-examples.ts";
import { barLabel, symbolSource } from "./symbols.ts";
import "./styles/payout-guide.css";

function picture(symbol: number) {
  return '<img alt="" draggable="false" src="' + symbolSource(symbol) + '">';
}

function button(example: PayoutExample) {
  const { key, role, name, amount } = example;
  const matches = payoutCells(example).flatMap(({ lit, symbol }) =>
    lit && symbol !== null ? [symbol] : [],
  );
  const count =
    role === "double"
      ? 2
      : role === "chance" || role === "strong"
        ? matches.length
        : 1;
  const icons = matches.slice(0, count).map(picture).join("");
  return (
    '<button type="button" class="payout" data-pick="' +
    key +
    '" aria-controls="payoutExample"><span class="payout-mark" aria-hidden="true">' +
    icons +
    "</span><span>" +
    name +
    "</span><b>" +
    amount +
    "</b></button>"
  );
}

function group(title: string, bonus: boolean) {
  return (
    "<h3>" +
    title +
    '</h3><div class="payout-list">' +
    payoutExamples
      .filter((e) => e.bonus === bonus)
      .map(button)
      .join("") +
    "</div>"
  );
}

function sample(example: PayoutExample) {
  const cells = payoutCells(example)
    .map(({ symbol, lit }) =>
      symbol === null
        ? '<i class="cell shutter" aria-hidden="true"></i>'
        : '<i data-symbol="' +
          symbol +
          '"' +
          (lit ? " data-lit" : "") +
          ">" +
          picture(symbol) +
          barLabel(symbol) +
          "</i>",
    )
    .join("");
  return (
    '<div class="payout-reels" aria-hidden="true">' +
    cells +
    '</div><div class="payout-info"><strong>' +
    example.name +
    "</strong><b>" +
    (example.bonus ? "目標 " : "") +
    example.amount +
    "</b><span>" +
    example.hint +
    "</span></div>"
  );
}

const notes =
  "<p>目押しや押し順を外すと、そのゲームの払い出しは0枚です。セッションや上乗せの抽選結果は変わりません。チェリーとスイカは最大4コマ引き込みます。</p>" +
  "<p>7は目押し不要です。7の枚数はボーナスの払い出し目標です。7揃いの瞬間にメダルの投入・払い出しはありません。</p>" +
  "<p>青7は300枚到達後も加算します。次のゲームで押し順ベル以外の小役を引くと、さらにもう1ゲーム続きます。</p>";

export function showPayouts(dialog: Dialog, back: Action, motion: boolean) {
  dialog(
    "配当表 <small>出目見本</small>",
    '<div id="payoutExample" role="status" aria-atomic="true" aria-label="出目見本"></div>' +
      '<section id="payoutBook" aria-label="役の早見表">' +
      group("小役・再遊技 <small>役を選んで見比べる</small>", false) +
      group("ボーナスの払い出し目標", true) +
      notes +
      '<button id="backToMenu" type="button">設定へ戻る</button></section>',
  );

  const display = $("payoutExample");
  const choices = [
    ...$("payoutBook").querySelectorAll<HTMLButtonElement>(".payout"),
  ];
  function select(index: number, animate: boolean) {
    const example = payoutExamples[index];
    for (const [i, choice] of choices.entries())
      choice.setAttribute("aria-pressed", String(i === index));
    display.dataset.pick = example.key;
    display.toggleAttribute(
      "data-animate",
      animate &&
        motion &&
        !document.hidden &&
        !matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    display.innerHTML = sample(example);
    choices[index].scrollIntoView({ block: "nearest" });
  }

  for (const [i, choice] of choices.entries()) {
    choice.onclick = () => select(i, true);
    choice.onkeydown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const next = new Map([
        ["ArrowLeft", i - 1],
        ["ArrowRight", i + 1],
        ["ArrowUp", i - 2],
        ["ArrowDown", i + 2],
        ["Home", 0],
        ["End", choices.length - 1],
      ]).get(event.key);
      if (next === undefined) return;
      event.preventDefault();
      if (!choices[next]) return;
      choices[next].focus();
      select(next, true);
    };
  }
  select(0, false);
  $("backToMenu").onclick = () => {
    back();
    $("payoutTable").focus({ preventScroll: true });
  };
}
