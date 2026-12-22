import { asset } from "../files.ts";
import { element, $ } from "../dom.ts";
import { shotFile } from "../cue-shot.ts";
import { expressionFor } from "../expression.ts";
import type { Beat, Talk } from "../talk-script.ts";
import { type TalkChoice, talkArt, talks } from "../talks.ts";
import type { DebugPreferences } from "./preferences.ts";
import { talkGroups } from "./talk-stage.ts";

export type TalkAction = "reserve" | "play" | "step";
export interface TalkRequest extends TalkChoice {
  // The third game of an invitation: the training room or a detour.
  enters: boolean;
}

export function talkPane() {
  return (
    '<details id="drawTalks"><summary>会話<small>台本から再生・予約</small></summary>' +
    '<div class="scene-choices">' +
    "<p>再生は複製した台で行い、メダル・履歴・進行を変えません。予約は台をリセットして、次のレバーで本番の会話として流します。</p>" +
    '<label class="debug-row">場面<select id="talkGroup"></select></label>' +
    '<input type="search" id="talkSearch" placeholder="ID・台詞で検索（全場面）" aria-label="会話を検索">' +
    '<select id="talkChoice" size="6" aria-label="会話の候補" aria-describedby="talkLines"></select>' +
    '<label class="debug-row">オチ<select id="talkEnding"></select></label>' +
    '<ol id="talkLines"></ol>' +
    '<div class="scene-actions"><button type="button" id="playTalk">通常速度で再生</button>' +
    '<button type="button" id="stepTalk">停止ごとに確認</button>' +
    '<button type="button" id="reserveTalk">この会話を予約</button>' +
    '<button type="button" id="endTalk" disabled>再生を終了</button></div>' +
    "</div></details>"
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

export function setupTalks(
  prefs: DebugPreferences,
  act: (action: TalkAction, request: TalkRequest) => void,
  end: () => void,
) {
  const panel = element(HTMLDetailsElement, "#drawTalks");
  const group = element(HTMLSelectElement, "#talkGroup");
  const search = element(HTMLInputElement, "#talkSearch");
  const choice = element(HTMLSelectElement, "#talkChoice");
  const ending = element(HTMLSelectElement, "#talkEnding");
  const actions = [
    ["playTalk", "play"],
    ["stepTalk", "step"],
    ["reserveTalk", "reserve"],
  ] as const;
  for (const { id, title, talks: list } of talkGroups)
    group.add(new Option(`${title}（${list.length}）`, id));

  function lines() {
    const talk = talks.get(choice.value);
    const list = $("talkLines");
    list.replaceChildren();
    for (const [id] of actions)
      element(HTMLButtonElement, "#" + id).disabled = !talk;
    if (!talk) return;
    const chosen = talk.endings.find(({ id }) => id === ending.value);
    for (const [turn, beats] of talk.turns.entries()) {
      if (turn === 2 && ending.value !== "miss") continue;
      for (const [stop, beat] of beats.entries()) {
        const shown = stop === 3 && chosen ? chosen.beat : beat;
        const row = document.createElement("li");
        const label = document.createElement("small");
        label.textContent =
          (talk.turns.length > 1 ? `${turn + 1}G目 ` : "") + stops[stop];
        row.append(
          label,
          stop && shown === beats[stop - 1] ? "（保持）" : words(shown),
        );
        list.append(row);
      }
    }
    for (const art of talkArt({ id: talk.id, ending: chosen?.id })) {
      const image = document.createElement("img");
      image.alt = "";
      image.src = asset(shotFile(art));
      list.append(image);
    }
  }
  function endings() {
    const talk = talks.get(choice.value);
    ending.replaceChildren(
      ...(talk?.turns.length === 3
        ? [new Option("特訓場へ", "enter"), new Option("見送り", "miss")]
        : [
            new Option("通常のオチ", ""),
            ...(talk?.endings.map(
              ({ id }) => new Option("別オチ: " + id, id),
            ) ?? []),
          ]),
    );
    ending.disabled = ending.options.length < 2;
    lines();
  }
  function candidates(selected?: string) {
    const word = search.value.trim();
    const pool = word
      ? [...talks.values()].filter(
          ({ id, turns, endings: last }) =>
            id.includes(word) ||
            [...turns.flat(), ...last.map(({ beat }) => beat)].some(
              ({ text, aside }) =>
                text.includes(word) || aside?.text.includes(word),
            ),
        )
      : (talkGroups.find(({ id }) => id === group.value)?.talks ?? []);
    choice.replaceChildren(
      ...pool.map(
        (talk) => new Option(talkLabel(talk) + "　" + talk.id, talk.id),
      ),
    );
    choice.value = selected ?? pool[0]?.id ?? "";
    endings();
  }
  panel.ontoggle = () => {
    if (panel.open && !choice.options.length) candidates();
  };
  group.onchange = () => {
    search.value = "";
    candidates();
  };
  search.oninput = () => candidates();
  choice.onchange = endings;
  ending.onchange = lines;
  for (const [id, action] of actions)
    $(id).onclick = () => {
      const { value } = ending;
      act(action, {
        id: choice.value,
        ...(value && value !== "enter" && value !== "miss"
          ? { ending: value }
          : {}),
        enters: value !== "miss",
      });
    };
  $("endTalk").onclick = end;
  // The name shown while a conversation waits for the next lever.
  return () => {
    const talk = prefs.talk && talks.get(prefs.talk.id);
    return talk ? "会話　" + talkLabel(talk) : "";
  };
}
