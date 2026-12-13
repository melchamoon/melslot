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
export function element<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
) {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error("Missing element " + selector);
  return found;
}
export type Dialog = (title: string, html: string) => void;
export type Action = () => void;
