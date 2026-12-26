import { $, element } from "./dom.ts";
import { levels, unlock, pad } from "./audio.ts";
import { credits } from "./credits.ts";
import { drawing, restoreQuality, type Quality } from "./picture-quality.ts";
import { repaintTitle } from "./titles/player.ts";
import { displayMenu, bindDisplayMenu } from "./display-controls.ts";
import { playGuide } from "./play-guide.ts";
import { payoutGuide, bindPayoutGuide } from "./payout-guide.ts";
import type { Action, Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { symbolSource, symbolNames } from "./symbols.ts";
import { strips, position } from "./engine/reels.ts";
const audioKeys = ["music", "fx"] as const;
const soundNames = { music: "BGM", fx: "効果音" };
const qualities: Record<Quality, string> = {
  auto: "自動調整",
  high: "高画質モード",
  light: "軽量モード",
};

function settingsOptions() {
  return (
    '<h3 id="controlTitle">操作・演出</h3>' +
    '<p class="hint">ボーナス終了とライブ終演は、1回目のタップで結果を表示し、次のタップで回転します。PCではBキーでMAX BET、スペースキーで回転・停止できます。</p>' +
    displayMenu() +
    '<label class="switch">演出の画質<select id="quality">' +
    Object.entries(qualities)
      .map(([value, name]) => `<option value="${value}">${name}</option>`)
      .join("") +
    "</select></label>" +
    '<label class="switch">プレミア演出スキップ<input id="skipParody" type="checkbox"></label>' +
    '<p class="hint">中段チェリーのパロディ演出中、第3停止後は演出の終了を待たずに次のレバーで進めます。</p>' +
    (typeof navigator.vibrate === "function"
      ? '<label class="switch">タップ時に振動<input id="vibrate" type="checkbox"></label>'
      : "") +
    '<h3 id="volumeTitle">音量</h3>' +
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
    '<p class="version">バージョン ' +
    SLOT_VERSION +
    "</p>"
  );
}

function bindSettings(s: GameState, save: Action, sound: boolean) {
  bindDisplayMenu();
  const skipParody = element(HTMLInputElement, "#skipParody");
  skipParody.checked = s.skipParody;
  skipParody.onchange = () => {
    s.skipParody = skipParody.checked;
    save();
  };
  const vibrate = document.querySelector<HTMLInputElement>("#vibrate");
  if (vibrate) {
    vibrate.checked = s.vibrate;
    vibrate.onchange = () => {
      s.vibrate = vibrate.checked;
      save();
    };
  }
  const quality = element(HTMLSelectElement, "#quality");
  quality.value = drawing.quality;
  quality.onchange = () => {
    drawing.quality = restoreQuality(quality.value);
    repaintTitle();
    save();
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
}

export function showMachineMenu(
  s: GameState,
  dialog: Dialog,
  save: Action,
  sound: boolean,
) {
  const tabs = [
    {
      id: "settingsTab",
      label: "設定",
      render: settingsOptions,
      bind: () => bindSettings(s, save, sound),
    },
    { id: "howtoTab", label: "遊び方", render: playGuide },
    { id: "stripGuide", label: "配列", render: () => reelLayout(s) },
    {
      id: "payoutTable",
      label: "配当表",
      render: payoutGuide,
      bind: bindPayoutGuide,
    },
    { id: "creditsTab", label: "クレジット", render: credits },
  ];
  dialog(
    "遊び方・設定",
    '<div class="menu-tabs" role="tablist" aria-label="遊び方・設定">' +
      tabs
        .map(
          ({ id, label }) =>
            '<button type="button" role="tab" aria-selected="false" tabindex="-1" id="' +
            id +
            '" aria-controls="' +
            id +
            'Panel">' +
            label +
            "</button>",
        )
        .join("") +
      "</div>" +
      tabs
        .map(
          ({ id }) =>
            '<section role="tabpanel" class="menu-tab-panel" tabindex="0" id="' +
            id +
            'Panel" aria-labelledby="' +
            id +
            '" hidden></section>',
        )
        .join(""),
  );
  // The dialog may decline to open during a reel reveal.
  if (!$("panel").matches("[open][data-page]")) return;

  const buttons = tabs.map(({ id }) => element(HTMLButtonElement, "#" + id));
  const panels = tabs.map(({ id }) => $(id + "Panel"));
  function select(index: number) {
    for (const [i, button] of buttons.entries()) {
      const selected = i === index;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    }
    const panel = panels[index];
    if (!panel.hasChildNodes()) {
      panel.innerHTML = tabs[index].render();
      tabs[index].bind?.();
    }
  }

  for (const [i, button] of buttons.entries()) {
    button.onclick = () => {
      select(i);
      button.focus({ preventScroll: true });
    };
    button.onkeydown = (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const next = new Map([
        ["ArrowLeft", (i + tabs.length - 1) % tabs.length],
        ["ArrowRight", (i + 1) % tabs.length],
        ["Home", 0],
        ["End", tabs.length - 1],
      ]).get(event.key);
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      buttons[next].focus();
    };
  }
  select(0);
}

function reelLayout(s: GameState) {
  const names = symbolNames;
  const center = strips.map((_, i) =>
    s.spin && !s.spin.stopped.includes(i) ? null : position(s, i),
  );
  const cells = strips[0]
    .map(
      (_, k) =>
        '<tr><th scope="row">' +
        String(strips[0].length - k).padStart(2, "0") +
        "</th>" +
        strips
          .map((row, i) => {
            const symbol = row[k];
            const active = center[i] === k;
            return (
              "<td" +
              (active ? ' class="centerCell"' : "") +
              '><img alt="' +
              names[symbol] +
              (active ? "（停止中段）" : "") +
              '" src="' +
              symbolSource(symbol) +
              '"></td>'
            );
          })
          .join("") +
        "</tr>",
    )
    .join("");
  return (
    '<p class="hint">各20コマ。金枠は停止中の中段です。図柄は上から下へ流れ、20番の次は01番です。</p>' +
    '<div class="strip-layout"><table><thead><tr><th>NO.</th><th>左</th><th>中</th><th>右</th></tr></thead><tbody>' +
    cells +
    "</tbody></table></div>" +
    '<p class="hint">目押し中も回転速度は変わりません。BARは左中段、スイカは左上・中段を狙います。右は12番の赤7がスイカの代用になるため目押し不要です。逆回転中のセッション柄と7は自動で揃います。</p>'
  );
}
