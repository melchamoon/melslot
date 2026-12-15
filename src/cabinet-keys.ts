interface Keys {
  // The debug menu or an open dialog takes the keys first.
  ignore: (e: KeyboardEvent) => boolean;
  lever: () => void;
  bet: () => void;
  halt: (reel: number) => void;
}
// Space pulls the lever, B places MAX BET and 1, 2, 3 stop the reels.
export function bindCabinetKeys({ ignore, lever, bet, halt }: Keys) {
  function cabinetKey(e: KeyboardEvent) {
    const space = e.code === "Space";
    if (
      (e.type === "keyup" && !space) ||
      ignore(e) ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey
    )
      return;
    if (space) {
      // Touch can leave a focused button active. Cancel the native click on
      // release too, so Space cannot press that button as a second action.
      e.preventDefault();
      if (e.type === "keydown" && !e.repeat) lever();
    } else if (!e.repeat && e.code === "KeyB") {
      e.preventDefault();
      bet();
    } else if (!e.repeat && ["1", "2", "3"].includes(e.key)) halt(+e.key - 1);
  }
  document.addEventListener("keydown", cabinetKey);
  document.addEventListener("keyup", cabinetKey);
}
