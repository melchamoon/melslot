import { initial } from "../src/engine/game.ts";
import { progress, type SkillProgress } from "../src/skills/progress.ts";
import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import type { GameState, Snapshot } from "../src/engine/types.ts";
import { key } from "../src/storage.ts";

export function seedSave(
  page: Page,
  save: Pick<Snapshot, "s" | "sound"> & { levels?: Snapshot["levels"] },
  roll: number,
) {
  return addSaveInitScript(
    page,
    ({ storageKey, snapshot, random }) => {
      if (!localStorage.getItem(storageKey))
        window.testSave.setItem(storageKey, JSON.stringify(snapshot));
      Math.random = () => random;
    },
    { storageKey: key, snapshot: save, random: roll },
  );
}

export function savedGame(page: Page): Promise<GameState> {
  return page.evaluate((storageKey) => {
    const raw = window.testSave.getItem(storageKey);
    if (raw === null) throw new Error("The game has not been saved");
    return JSON.parse(raw).s;
  }, key);
}

// Mid-game scenes start after the one-time 200G tutorial, without any purchases.
export function afterSkillIntro(): SkillProgress {
  return { ...progress(initial()), introduced: true };
}
