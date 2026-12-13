type Controls = {
  img: "target";
  button:
    | "pauseSet"
    | "start"
    | "story"
    | "data"
    | "menu"
    | "auto"
    | "fast"
    | "debugToggle"
    | "payoutTable"
    | "cancelFlag"
    | "endPreview"
    | "sound"
    | "attack"
    | "ok"
    | "back"
    | "again"
    | "jamStart"
    | "listen"
    | "playChapter";
  input:
    | "music"
    | "voice"
    | "fx"
    | "reverseLane"
    | "manualBet"
    | "vibrate"
    | "rhythm"
    | "timing"
    | "saveFile";
  select:
    | "scrollRate"
    | "practiceSection"
    | "musicRate"
    | "force"
    | "setting"
    | "autoSpeed"
    | "autoLimit"
    | "autoPause"
    | "subtitles"
    | "moviesMode";
  output: "offsetLabel";
  canvas: "lanes" | "field";
  video: "screening";
  dialog: "panel";
};
type TagFor<I> = {
  [K in keyof Controls]: I extends Controls[K] ? K : never;
}[keyof Controls];
type ById<I> = [TagFor<I>] extends [never]
  ? HTMLElement
  : HTMLElementTagNameMap[TagFor<I>];

// Required controls are looked up after the relevant view has been built.
// Conditional controls use a nullable query at the call site.
export function $<Id extends string>(id: Id): ById<Id>;
export function $(id: string) {
  const control = document.getElementById(id);
  if (!control) throw new Error("Missing control #" + id);
  return control;
}
export function element<T extends Element>(
  type: new () => T,
  selector: string,
): T;
export function element(selector: string, root?: ParentNode): HTMLElement;
export function element(
  target: string | (new () => Element),
  parent?: ParentNode | string,
) {
  const root = typeof parent === "object" ? parent : document;
  const selector =
    typeof target === "string"
      ? target
      : typeof parent === "string"
        ? parent
        : "";
  const expected = typeof target === "string" ? HTMLElement : target;
  const found = root.querySelector(selector);
  if (!(found instanceof expected))
    throw new Error("Missing element " + selector);
  return found;
}
export type Dialog = (title: string, html: string) => void;
export type Action = () => void;
