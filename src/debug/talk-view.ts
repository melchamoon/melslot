import { asset } from "../files.ts";
import { $ } from "../dom.ts";
import { shotFile } from "../cue-shot.ts";
import { expressionFor } from "../expression.ts";
import type { Beat, Talk } from "../talk-script.ts";
import { type TalkChoice, talkArt, talks } from "../talks.ts";
import type { DebugPreferences } from "./preferences.ts";
import { segment, segments } from "./segments.ts";
import { openSheet, sheetMarkup } from "./sheet.ts";
import { talkGroups } from "./talk-stage.ts";
import { icon } from "./tiles.ts";

export type TalkAction = "reserve" | "play" | "step";
export interface TalkRequest extends TalkChoice {
  // The third game of an invitation: the training room or a detour.
  enters: boolean;
}

export function talkPane() {
  return (
    '<div class="talk-find"><select id="talkGroup" aria-label="場面"></select>' +
    '<input type="search" id="talkSearch" placeholder="台詞・IDで検索" aria-label="会話を検索"></div>' +
    '<ul id="talkList" aria-label="会話の候補"></ul>' +
    "<p>押すと台を0Gに戻して予約します。再生ボタンは複製した台で流し、記録を変えません。</p>"
  );
}
export function talkSheet() {
  return sheetMarkup(
    "talkSheet",
    '<div class="sheet-body"><p id="talkId"></p><div class="draw-field" id="talkChoice"><span>オチ</span><div id="talkEndings"></div></div>' +
      '<ol id="talkLines"></ol></div>' +
      '<div class="sheet-actions"><button type="button" id="playTalk">再生</button>' +
      '<button type="button" id="stepTalk">停止ごと</button>' +
      '<button type="button" class="debug-gold" id="reserveTalk">この会話を予約</button></div>',
  );
}

const names = { M: "める", N: "ナギ", MN: "二人", "": "" };
export const talkLabel = (talk: Talk) =>
  talk.turns[0].find(({ text }) => !/^[…！？]*$/.test(text))?.text ?? talk.id;
function words({ speaker, text, mood, art, aside }: Beat) {
  if (!speaker) return "（消去）";
  return (
    `${names[speaker]}「${text}」${mood ?? expressionFor(text)}` +
    (aside ? ` → ${names[aside.speaker]}「${aside.text}」` : "") +
    (art ? ` ［${art}］` : "")
  );
}
const stops = ["レバー", "第1停止", "第2停止", "第3停止"];
const found = 60;

function matches({ id, turns, endings }: Talk, word: string) {
  return (
    id.includes(word) ||
    [...turns.flat(), ...endings.map(({ beat }) => beat)].some(
      ({ text, aside }) => text.includes(word) || aside?.text.includes(word),
    )
  );
}

export function setupTalks(
  prefs: DebugPreferences,
  place: () => string,
  act: (action: TalkAction, request: TalkRequest) => void,
) {
  const group = $("talkGroup");
  const search = $("talkSearch");
  const list = $("talkList");
  for (const { id, title, talks: entries } of talkGroups)
    group.add(new Option(`${title}（${entries.length}）`, id));

  let shown: Talk | undefined;
  let visited: string | undefined;
  function request(action: TalkAction, choice: TalkRequest) {
    act(action, choice);
    // A reservation may move the cabinet. That keeps the group chosen here.
    if (action === "reserve") visited = place();
  }
  function lines() {
    const box = $("talkLines");
    box.replaceChildren();
    if (!shown) return;
    const { value } = segment("talkEnding");
    const chosen = shown.endings.find(({ id }) => id === value);
    for (const [turn, beats] of shown.turns.entries()) {
      if (turn === 2 && value !== "miss") continue;
      for (const [stop, beat] of beats.entries()) {
        const next = stop === 3 && chosen ? chosen.beat : beat;
        const line = document.createElement("li");
        const label = document.createElement("small");
        label.textContent =
          (shown.turns.length > 1 ? `${turn + 1}G目 ` : "") + stops[stop];
        line.append(
          label,
          stop && next === beats[stop - 1] ? "（保持）" : words(next),
        );
        box.append(line);
      }
    }
    for (const art of talkArt({ id: shown.id, ending: chosen?.id })) {
      const image = document.createElement("img");
      image.alt = "";
      image.src = asset(shotFile(art));
      box.append(image);
    }
  }
  function open(talk: Talk) {
    shown = talk;
    $("talkId").textContent = talk.id;
    $("talkEndings").innerHTML = segments(
      "talkEnding",
      "オチ",
      talk.turns.length === 3
        ? [
            ["enter", "特訓場へ"],
            ["miss", "見送り"],
          ]
        : [
            ["", "通常のオチ"],
            ...talk.endings.map(({ id }) => [id, "別オチ: " + id] as const),
          ],
    );
    $("talkChoice").hidden = talk.turns.length < 3 && !talk.endings.length;
    lines();
    openSheet("talkSheet", talkLabel(talk));
  }
  $("talkEndings").onchange = lines;
  const plain = (talk: Talk): TalkRequest => ({ id: talk.id, enters: true });
  for (const [id, action] of [
    ["playTalk", "play"],
    ["stepTalk", "step"],
    ["reserveTalk", "reserve"],
  ] as const)
    $(id).onclick = () => {
      if (!shown) return;
      const { value } = segment("talkEnding");
      const ending = shown.endings.some(({ id: key }) => key === value)
        ? value
        : undefined;
      request(action, {
        id: shown.id,
        ...(ending ? { ending } : {}),
        enters: value !== "miss",
      });
    };

  function button(className: string, label: string, action: () => void) {
    const node = document.createElement("button");
    node.type = "button";
    node.className = className;
    node.setAttribute("aria-label", label);
    node.onclick = action;
    return node;
  }
  function row(talk: Talk) {
    const item = document.createElement("li");
    const label = talkLabel(talk);
    const main = button("talk-main", label + "を予約", () =>
      request("reserve", plain(talk)),
    );
    main.dataset.talk = talk.id;
    const id = document.createElement("small");
    id.textContent = talk.id;
    main.append(label, id);
    const play = button("talk-key", label + "を再生", () =>
      request("play", plain(talk)),
    );
    play.innerHTML = icon("films");
    play.title = "複製した台で再生";
    const more = button("talk-key", label + "の台詞とオチ", () => open(talk));
    more.innerHTML = icon("run");
    more.title = "台詞とオチを見て予約";
    item.append(main, play, more);
    return item;
  }
  function mark() {
    const id = prefs.talk?.id ?? prefs.details?.boostTalk;
    for (const node of list.querySelectorAll<HTMLElement>("[data-talk]"))
      node.setAttribute("aria-pressed", String(node.dataset.talk === id));
  }
  function candidates() {
    const word = search.value.trim();
    const pool = word
      ? [...talks.values()].filter((talk) => matches(talk, word))
      : (talkGroups.find(({ id }) => id === group.value)?.talks ?? []);
    list.replaceChildren(...pool.slice(0, found).map(row));
    if (!pool.length || pool.length > found) {
      const note = document.createElement("li");
      note.className = "talk-note";
      note.textContent = pool.length
        ? `ほか${pool.length - found}件。言葉を足すと減らせます。`
        : "この言葉を含む会話はありません。";
      list.append(note);
    }
    list.scrollTop = 0;
    mark();
  }
  group.onchange = () => {
    search.value = "";
    candidates();
  };
  search.oninput = candidates;
  let last: string | undefined;
  return {
    // Start from the conversations of the place on screen. A group chosen by
    // hand stays until the place changes.
    enter() {
      const here = place();
      if (visited === here) return;
      visited = here;
      const id = here === "training-room" ? "studio" : "daily." + here;
      if (talkGroups.some((entry) => entry.id === id)) group.value = id;
      if (!search.value) candidates();
    },
    display() {
      const id = prefs.talk?.id ?? prefs.details?.boostTalk;
      if (id === last) return;
      last = id;
      mark();
    },
  };
}
