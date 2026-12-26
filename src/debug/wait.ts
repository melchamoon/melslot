import { reelWait } from "../reel-wait.ts";
import { segment, segments } from "./segments.ts";

// The pace belongs to this browser, like the recent conditions. It never
// travels with the save.
export const waitKey = "mel.debug.wait";
const waits = [
  [reelWait, "4.1秒"],
  [2000, "2秒"],
  [1000, "1秒"],
  [0, "カット"],
] as const;

export function waitSection() {
  return (
    '<section class="debug-inline"><h3>ウェイト</h3>' +
    segments("reelWait", "リールのウェイト", waits) +
    "<p>速打ちと短い方が有効。デバッグの高速オートはカット。</p></section>"
  );
}

export function setupWait() {
  const field = segment("reelWait");
  try {
    // An unknown value matches no choice and leaves the real wait.
    field.value = localStorage.getItem(waitKey) ?? reelWait;
  } catch {
    // A blocked storage only forgets the choice on a reload.
  }
  field.group.onchange = () => {
    try {
      localStorage.setItem(waitKey, field.value);
    } catch {
      // The choice still holds for this page.
    }
  };
  return () => Number(field.value);
}
