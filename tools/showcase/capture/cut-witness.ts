import assert from "node:assert/strict";
import type { Page } from "@playwright/test";
import { storyLevel } from "../../../src/engine/hold-story.ts";
import type { GameState } from "../../../src/engine/types.ts";
import type { Evidence } from "./plan.ts";

declare global {
  interface Window {
    redShots: Evidence[];
  }
}

// Runs in the muted recording page. Ignore stills on a restored screen,
// copied transitions and mouth/eye movements within an existing portrait.
export function observePortraits() {
  window.redShots = [];
  const story = document.getElementById("stStory")!;
  let heard = false;
  function note(source: string) {
    const time = (performance.timeOrigin + performance.now()) / 1000;
    window.redShots.push({ kind: "hot-cut", source, time });
  }
  function practice(shot: HTMLElement) {
    const face = shot.querySelector(".practice-reaction");
    const animation = face?.getAnimations()[0]?.effect;
    if (!animation) return;
    // The hand gets the original EXCELLENT on the third stop. Follow the
    // actual shutter's duration and cancel a face interrupted by a lever.
    setTimeout(
      () => {
        if (shot.isConnected && !shot.hasAttribute("data-leaving"))
          note("practice");
      },
      Math.round(Number(animation.getTiming().duration) * 0.12),
    );
  }
  const observer = new MutationObserver((edits) => {
    if (story.dataset.step !== "4") heard = false;
    for (const edit of edits) {
      for (const el of edit.addedNodes) {
        if (!(el instanceof HTMLElement) || !el.isConnected) continue;
        if (el.matches("#cueShot[data-kind=park][data-arrive]")) note("park");
        if (el.matches(".practice-take[data-color=red]")) practice(el);
        if (
          el.matches(
            '#lock[data-take][data-lock-color=red] > .session-camera:is([data-step="1"],[data-step="2"])',
          )
        )
          note("session");
        if (
          !heard &&
          edit.target === story &&
          story.dataset.step === "4" &&
          el.matches(".st-moment[data-face]") &&
          el.querySelector(".st-glance")
        ) {
          heard = true;
          note("story");
        }
      }
    }
  });
  // Only direct children of live layers can start new shots.
  for (const target of document.querySelectorAll(
    ".lcd,#backdrop,#lock,#stStory",
  ))
    observer.observe(target, { childList: true });
}

export async function closingStill(page: Page, state: GameState) {
  const story = state.hold?.story;
  assert(story);
  const actual = await page
    .locator("#stStory[data-step=final] > img.ready")
    .evaluate((photo: HTMLImageElement) => ({
      picture: new URL(photo.currentSrc).pathname.split("/").at(-1),
      loaded: photo.complete && photo.naturalWidth > 0,
      level: Number(photo.closest<HTMLElement>(".lcd")?.dataset.stLevel),
    }));
  assert(actual.loaded);
  assert.equal(actual.picture, "st-last-" + story + ".jpg");
  assert.equal(actual.level, storyLevel(state));
  return { story, picture: actual.picture, level: actual.level };
}
