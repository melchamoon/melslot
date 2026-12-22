import { dailyLocations } from "../daily-stage.ts";
import { locations } from "../story.ts";
import { setupPreview } from "./st-preview.ts";
import { settings } from "../engine/settings.ts";
import { $, element } from "../dom.ts";
import { asset } from "../files.ts";
import { symbolSource } from "../symbols.ts";
import { isFlag } from "../engine/rules.ts";
import type { Flag, GameState } from "../engine/types.ts";
import { categories, categoryOf, flagLabel } from "./draw-fields.ts";
import type { Draft, MarkBlock } from "./draw-fields.ts";
import type { DebugPreferences } from "./preferences.ts";
import { describe, firstPracticeEnd, practiceEnd } from "./draw-plans.ts";
import { outingChoice, outingTools } from "./outing.ts";
import { scenePicker, setupScenes } from "./scene-picker.ts";
import { talkPane } from "./talk-view.ts";

const icons: Record<string, number> = {
  cherry: 2,
  bell: 1,
  session: 7,
  roles: 4,
};
const jackets: Record<string, string> = {
  boost: "training-room",
  song: "challenge-duo",
  cz: "session",
  at: "stage-red",
};
function categoryButton(id: string, title: string) {
  const file = jackets[id];
  const url = file
    ? asset("assets/" + file + ".jpg")
    : icons[id]
      ? symbolSource(icons[id])
      : "";
  const style = file ? "scene-key" : url ? "role-key" : "";
  return (
    '<button type="button" data-force-group="' +
    id +
    '" class="' +
    style +
    '" aria-pressed="false">' +
    (url ? '<img alt="" src="' + url + '">' : "") +
    "<span>" +
    title +
    "</span></button>"
  );
}
export function drawPane() {
  return (
    scenePicker() +
    talkPane() +
    '<div class="debug-heading"><h3>日常ステージ</h3></div>' +
    '<label class="debug-row">場所<select id="dailyPlace">' +
    Object.entries({
      ...dailyLocations,
      "training-room": locations["training-room"],
    })
      .map(([id, title]) => '<option value="' + id + '">' + title + "</option>")
      .join("") +
    '</select></label><label class="debug-row">背景<select id="scenery" disabled>' +
    '<option value="normal">通常</option><option value="alt">小さな変化</option>' +
    '<option value="auto">抽選</option></select></label>' +
    outingChoice() +
    '<button type="button" id="moveDaily">この場所へ移動</button>' +
    outingTools() +
    "<p>進行中の特別区間・遊技はリセットされます。投入済みのメダルは戻りません。</p>" +
    '<div class="debug-heading"><h3>強制フラグ</h3><span>次の1Gのみ</span></div>' +
    '<div class="draw-picker" role="group" aria-label="フラグの種類">' +
    Object.entries(categories)
      .map(([id, [title]]) => categoryButton(id, title))
      .join("") +
    '</div><form id="drawForm"><div class="draw-choice">' +
    '<select id="force" aria-label="強制フラグの候補" disabled><option value="">種類を選択</option></select>' +
    '<button id="queueFlag" type="submit" disabled>予約</button></div>' +
    '<div id="drawOptions" hidden><label class="debug-check">詳細を指定<input type="checkbox" id="useDetails"></label>' +
    '<div id="drawFields"></div></div></form>' +
    '<label class="debug-row">台設定<select id="setting">' +
    settings
      .map((n) => '<option value="' + n + '">設定 ' + n + "</option>")
      .join("") +
    "</select></label><p>抽選結果はメダル・履歴に反映されます。</p>" +
    '<button type="button" id="resetState" aria-describedby="resetStateNote">内部状態リセット</button>' +
    '<p id="resetStateNote">累計ゲーム数・メダル・履歴を保持し、ボーナス・予約などを解除して通常時0Gに戻します。投入済みのメダルは戻りません。</p>'
  );
}

function readDraft(form: HTMLFormElement) {
  const data: Draft = {};
  for (const [key, value] of new FormData(form))
    if (typeof value === "string") data[key] = value;
  return data;
}
function marksBlock(container: HTMLElement, block: MarkBlock) {
  const heading = document.createElement("p");
  heading.textContent =
    block === "previous"
      ? `前半の目盛り（${firstPracticeEnd}G目は白固定）`
      : block === "later"
        ? "後半の目盛り"
        : "消化済みの目盛り";
  const marks = document.createElement("div");
  marks.dataset.block = block;
  marks.className = "draw-marks";
  if (block === "previous")
    marks.innerHTML = `<span class="draw-mark draw-boundary">${firstPracticeEnd}G<span>白</span></span>`;
  container.append(heading, marks);
  return marks;
}
function fieldList(
  flag: Flag,
  details: Draft,
  markColors?: ReadonlyMap<number, string>,
) {
  const { fields, plan } = describe(flag, details, markColors);
  const container = $("drawFields");
  container.replaceChildren();
  const text = document.createElement("p");
  text.textContent =
    plan?.zone === "cz"
      ? plan.preset.kind === "extra"
        ? "指定Gから和楽器セッションを開始。結果は次のレバーで告知します。"
        : "指定Gから開始。当選したら次のレバーでプロローグBONUS（100枚）を告知します。"
      : plan?.zone === "at"
        ? "第3停止後に反映。担当役はLv.2、アンコールでは全役がLv.1以上になります。"
        : "第3停止後に指定した状態へ移ります。";
  container.append(text);
  let marks: HTMLElement | undefined;
  for (const field of fields) {
    const label = document.createElement("label");
    label.textContent = field.label;
    const { mark } = field;
    label.className = mark ? "draw-mark" : "debug-row";
    const control = field.options
      ? document.createElement("select")
      : document.createElement("input");
    if (control instanceof HTMLSelectElement) {
      for (const [value, title] of field.options ?? [])
        control.add(new Option(title, String(value)));
      if (field.id === "holdPeak") {
        control.disabled = control.options.length === 1;
        control.dataset.level = field.value;
      }
    } else {
      control.type = "number";
      control.inputMode = "numeric";
      control.min = String(field.min);
      control.max = String(field.max);
      control.required = true;
      control.title = field.min + "〜" + field.max;
    }
    control.id = "draw-" + field.id;
    control.name = field.id;
    control.value = field.value;
    label.append(control);
    if (mark) {
      if (marks?.dataset.block !== mark.block)
        marks = marksBlock(container, mark.block);
      control.dataset.markGame = String(mark.game);
      label.dataset.level = field.value;
      marks.append(label);
    } else container.append(label);
  }
}
function detailSummary(flag: Flag, details: Draft) {
  const { fields } = describe(flag, details);
  // Keep the selected color visible even when the summary spans several lines.
  for (const id of ["move", "holdPeak"]) {
    const index = fields.findIndex((field) => field.id === id);
    if (index > 0) fields.unshift(...fields.splice(index, 1));
  }
  return fields
    .filter((f) => !f.mark && !f.id.startsWith("skill") && f.value !== "auto")
    .map(({ options, label, value, id }) => {
      const caption = options?.find(([key]) => String(key) === value)?.[1];
      if (
        id === "game" ||
        id === "songGame" ||
        id === "track" ||
        id === "phase"
      )
        return caption;
      return label + " " + (caption ?? value);
    })
    .join(" ・ ");
}

// The form keeps its saved field names, but colors follow the game number.
function practiceColors(form: HTMLFormElement) {
  const colors = new Map<number, string>();
  for (const mark of form.querySelectorAll<HTMLSelectElement>(
    "[data-mark-game]",
  ))
    colors.set(Number(mark.dataset.markGame), mark.value);
  return colors;
}
export function setupDraw(
  prefs: DebugPreferences,
  commit: () => void,
  reserveScene: (flag: Flag, details: Draft, fixedStory?: boolean) => void,
  waitingTalk: () => string,
) {
  const buttons =
    document.querySelectorAll<HTMLButtonElement>("[data-force-group]");
  const choices = $("force");
  const advanced = element(HTMLInputElement, "#useDetails");
  const form = element(HTMLFormElement, "#drawForm");
  const submit = element(HTMLButtonElement, "#queueFlag");
  function configure(details?: Draft) {
    const flag = choices.value;
    const available = isFlag(flag) && !!describe(flag).plan;
    $("drawOptions").hidden = !available;
    advanced.checked = !!details && available;
    $("drawFields").replaceChildren();
    if (available && details) fieldList(flag, details);
  }
  function choose(id?: string, flag?: Flag | "", details?: Draft) {
    const list = id ? categories[id][1] : [];
    for (const button of buttons)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.forceGroup === id),
      );
    choices.replaceChildren(
      ...list.map((key) => new Option(flagLabel(key), key)),
    );
    if (!list.length) choices.add(new Option("種類を選択", ""));
    choices.disabled = submit.disabled = !list.length;
    if (flag) choices.value = flag;
    configure(details);
  }
  setupPreview((details) => reserveScene("hold", details, true));
  const displayScenes = setupScenes(prefs, ({ flag, details }, reserve) => {
    choose(categoryOf(flag), flag, details);
    if (reserve) reserveScene(flag, describe(flag, details).data);
    else {
      choices.focus({ preventScroll: true });
      form.scrollIntoView({ block: "start" });
    }
  });
  for (const button of buttons)
    button.onclick = () => choose(button.dataset.forceGroup);
  choices.onchange = () => configure();
  advanced.onchange = () => configure(advanced.checked ? {} : undefined);
  $("drawFields").onchange = (event) => {
    const node = event.target;
    if (!(node instanceof HTMLSelectElement) || !isFlag(choices.value)) return;
    const id = node.id;
    const mark = node.closest<HTMLElement>(".draw-mark");
    if (mark) {
      mark.dataset.level = node.value;
      return;
    }
    const draft = readDraft(form);
    const changingPractice = id === "draw-game" || id === "draw-songGame";
    if (id === "draw-songGame" && draft.songGame !== "0")
      draft.game = String(practiceEnd(Number(draft.game)));
    // A new section or new story length starts from its first game.
    if (
      id === "draw-phase" ||
      (id === "draw-rank" && draft.phase === "intro")
    ) {
      if (categoryOf(choices.value) === "at") delete draft.left;
      else delete draft.resume;
    }
    if (id === "draw-holdTotal") delete draft.holdLeft;
    fieldList(
      choices.value,
      draft,
      changingPractice ? practiceColors(form) : undefined,
    );
    document.getElementById(id)?.focus({ preventScroll: true });
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const flag = choices.value;
    if (!isFlag(flag)) return;
    delete prefs.fixedStory;
    delete prefs.talk;
    prefs.force = flag;
    if (advanced.checked) prefs.details = describe(flag, readDraft(form)).data;
    else delete prefs.details;
    commit();
  };
  $("cancelFlag").onclick = () => {
    delete prefs.fixedStory;
    prefs.force = "";
    delete prefs.details;
    delete prefs.talk;
    choose();
    commit();
  };
  let last: string | undefined;
  return (s: GameState, restore = false) => {
    displayScenes(s);
    const { force, details } = prefs;
    const state = JSON.stringify([force, details, prefs.talk]);
    if (state === last && !restore) return;
    last = state;
    // Keep the detailed draft available when play consumes the reservation.
    if (restore || force || !advanced.checked)
      choose(categoryOf(force), force, details);
    const talk = waitingTalk();
    const title = force ? flagLabel(force) : talk || "通常抽選";
    $("queued").textContent = force || talk ? "次回　" + title : "";
    $("debugQueue").textContent = title;
    $("drawSummary").textContent =
      force && details ? detailSummary(force, details) : "";
    $("cancelFlag").disabled = !force && !talk;
  };
}
