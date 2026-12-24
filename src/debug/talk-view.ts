import { asset } from "../files.ts";
import { $ } from "../dom.ts";
import { shotFile } from "../cue-shot.ts";
import { expressionFor } from "../expression.ts";
import { pictures as places } from "../outing.ts";
import type { Beat, Talk } from "../talk-script.ts";
import { practiceBeat, type TalkChoice, talks } from "../talks.ts";
import type { DebugPreferences } from "./preferences.ts";
import { remembered } from "./selection.ts";
import { segment, segments } from "./segments.ts";
import { openSheet, sheetMarkup } from "./sheet.ts";
import {
  routeTurns,
  talkGroups,
  type TalkRoute,
  talkRoutes,
} from "./talk-stage.ts";
import { icon } from "./tiles.ts";

export type TalkAction = "reserve" | "play" | "step";
export interface TalkRequest extends TalkChoice {
  route: TalkRoute;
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
// The pictures of its place that a conversation is limited to.
const labels: ReadonlyMap<string, string> = new Map(
  Object.values(places)
    .flat()
    .map(([id, label]) => [id, label]),
);
const scenes = (talk: Talk) =>
  talk.pictures
    ? "　絵：" + talk.pictures.map((id) => labels.get(id) ?? id).join("・")
    : "";
const stops = ["レバー", "第1停止", "第2停止", "第3停止"];
const found = 60;

function matches({ id, turns, endings, practice }: Talk, word: string) {
  return (
    id.includes(word) ||
    [...turns.flat(), ...endings.map(({ beat }) => beat), ...practice].some(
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
  // The endings and the routes of a conversation share one row of choices.
  function chosen(talk: Talk): TalkRequest {
    const { value } = segment("talkEnding");
    const ending = talk.endings.find(({ id }) => id === value)?.id;
    const route = talkRoutes(talk).find(([key]) => key === value)?.[0] ?? "";
    return { id: talk.id, ...(ending ? { ending } : {}), route };
  }
  function lines() {
    const box = $("talkLines");
    box.replaceChildren();
    if (!shown) return;
    const { id, ending, route } = chosen(shown);
    const pictures = new Set<string>();
    for (const turn of routeTurns(shown, route)) {
      const beats = shown.turns[turn];
      const last = route.startsWith("practice")
        ? practiceBeat(id, turn)
        : shown.endings.find((entry) => entry.id === ending)?.beat;
      for (const [stop, beat] of beats.entries()) {
        const next = (stop === 3 && last) || beat;
        if (next.art) pictures.add(next.art);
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
    for (const art of pictures) {
      const image = document.createElement("img");
      image.alt = "";
      image.src = asset(shotFile(art));
      box.append(image);
    }
  }
  function open(
    talk: Talk,
    from: HTMLElement,
    { ending, focus }: { ending?: string; focus?: boolean } = {},
  ) {
    shown = talk;
    $("talkId").textContent = talk.id + scenes(talk);
    const [usual, ...routes] = talkRoutes(talk);
    const choices = [
      usual,
      ...talk.endings.map(({ id }) => [id, "別オチ: " + id] as const),
      ...routes,
    ];
    $("talkEndings").innerHTML = segments("talkEnding", "オチ", choices);
    $("talkChoice").hidden = choices.length < 2;
    if (ending) segment("talkEnding").value = ending;
    lines();
    openSheet("talkSheet", talkLabel(talk), from, { focus });
  }
  $("talkEndings").onchange = lines;
  const plain = (talk: Talk): TalkRequest => ({ id: talk.id, route: "" });
  for (const [id, action] of [
    ["playTalk", "play"],
    ["stepTalk", "step"],
    ["reserveTalk", "reserve"],
  ] as const)
    $(id).onclick = () => {
      if (!shown) return;
      request(action, chosen(shown));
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
    const more = button("talk-key", label + "の台詞とオチ", () =>
      open(talk, more),
    );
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
  const kept = remembered("talk", () => ({
    group: group.value,
    search: search.value,
    ...(visited ? { visited } : {}),
    ...(shown && !$("talkSheet").hidden
      ? { id: shown.id, ending: segment("talkEnding").value }
      : {}),
  }));
  if (kept.visited) {
    visited = kept.visited;
    if (talkGroups.some(({ id }) => id === kept.group))
      group.value = kept.group ?? "";
    search.value = kept.search ?? "";
    candidates();
  }
  const opened = kept.id && talks.get(kept.id);
  if (opened)
    open(opened, $("tab-talk"), { ending: kept.ending, focus: false });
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
