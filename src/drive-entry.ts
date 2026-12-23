import { playSample } from "./audio.ts";
import { element } from "./dom.ts";
import { driveEntryDuration, driveStrike } from "./guide-timing.ts";
import { clearCard, drawTitle, titleCard } from "./title-card.ts";
import type { Play } from "./titles/player.ts";
import "./styles/drive-entry.css";

const lcd = element(".lcd");
/** Until the first game may begin. The title is still on its way out then. */
const struck = driveEntryDuration - driveStrike;

/** What sounds at the blows of the title, milliseconds after the strike. */
export const driveBlows = [
  [90, "hotCut"],
  [930, "jackpotHit"],
  [1540, "episodeHit"],
  [2590, "skyBoom"],
] as const;

// The seven lever blacks out the LCD. The strike then lights the stage and
// forges DUAL DRIVE over it.
export function driveEntry() {
  const card = titleCard("dualDrive", ["DUAL ", "DRIVE"]);
  card.id = "driveEntry";
  card.setAttribute("role", "status");
  const line = document.createElement("div");
  line.className = "drive-phosphor";
  card.prepend(line);
  lcd.append(card);
  let ms = 0;
  return {
    strike(elapsed: Play["elapsed"]) {
      card.setAttribute("data-strike", "");
      ({ ms } = drawTitle(card, "dualDrive", { elapsed, rest: struck }));
    },
    blow(cue: (typeof driveBlows)[number][1]) {
      if (!card.hasAttribute("data-still")) playSample(cue);
    },
    /** The title flies on past the glass over the stage. */
    leave() {
      card.removeAttribute("id");
      setTimeout(() => clearCard(card), ms - struck);
    },
    remove: () => card.remove(),
  };
}
