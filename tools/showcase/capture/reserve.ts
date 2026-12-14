// Use the local cabinet's real form submission, even on a narrow viewport.
// Only the closed drawer's controls are operated. A misplaced reservation or
// an open gallery aborts the recording rather than changing the saved state.
import assert from "node:assert/strict";
import { categoryOf } from "../../../src/debug/draw-fields.ts";
import { describe } from "../../../src/debug/draw-plans.ts";
import { sceneRequest } from "./checkpoint.ts";

import type { Page } from "@playwright/test";
import { splitRoll, type Action, type Roll } from "./plan.ts";
export async function reserve(
  page: Page,
  save: string,
  force: Action,
  rng: Roll,
  scene?: string,
) {
  const group = force ? categoryOf(force) : "";
  if (force) assert(group, "Unknown role " + force);
  if (scene) assert.equal(sceneRequest(scene).flag, force);
  const receipt = await page.evaluate(
    (request) => {
      const get = (id: string) => document.getElementById(id)!;
      const { scene: entry, force: flag } = request;
      const choose = (id: string, value: string) => {
        const el = get(id);
        if (!(el instanceof HTMLSelectElement))
          throw Error("No selector " + id);
        el.value = value;
        if (el.value !== value)
          throw Error("Unrecognized option " + id + " " + value);
        el.dispatchEvent(new Event("change", { bubbles: true }));
      };
      const snapshot = () => JSON.parse(localStorage.getItem(request.save)!);
      const contact = () => {
        const s = snapshot().s;
        return JSON.stringify([
          s.games,
          s.coins,
          s.mode,
          s.left,
          s.phase,
          s.spin,
          s.since,
          s.verdict,
          s.bonusNotice,
          s.judge,
          s.cue,
          s.bet,
          s.replay,
        ]);
      };
      const before = contact();
      if (
        get("debugToggle").getAttribute("aria-expanded") === "true" ||
        document.querySelector("dialog[open],main[inert]")
      )
        throw Error("Close overlay before recording");
      if (entry) {
        const list = document.querySelector<HTMLDetailsElement>("#drawScenes")!;
        list.open = true;
        choose("sceneChoice", entry);
        if (get("reserveScene").matches(":disabled"))
          throw Error(entry + " " + get("sceneBlocked").textContent);
        get("reserveScene").click();
        if (list.open) throw Error("The scene did not commit");
      } else if (flag) {
        document
          .querySelector<HTMLButtonElement>(
            '[data-force-group="' + request.group + '"]',
          )!
          .click();
        choose("force", flag);
        if (get("queueFlag").matches(":disabled"))
          throw Error("Local queue disabled");
        get("queueFlag").click();
      }
      const after = snapshot();
      // The same seeded draw is used in the engine preflight. No field of
      // the in-play save is written by this controller.
      if (!request.rolls.every((v) => v >= 0 && v < 1))
        throw Error("Invalid seed");
      const [first, rest] = request.rolls;
      let calls = 0;
      Math.random = () => (calls++ ? rest : first);
      return {
        reserved: after.debug?.force ?? "",
        silent: after.sound === false,
        details: after.debug?.details ?? null,
        preserved: before === contact(),
        visible: get("debugPanel").getClientRects().length,
      };
    },
    { save, force, rolls: splitRoll(rng), scene, group },
  );
  assert.equal(receipt.reserved, force);
  if (scene && force)
    assert.deepEqual(
      receipt.details,
      describe(force, sceneRequest(scene).details).data,
      scene,
    );
  else if (force)
    assert.equal(receipt.details, null, "Unexpected options on " + force);
  assert(receipt.preserved, "Reservation changed the current scene");
  assert(receipt.silent && !receipt.visible, "Debug menu or sound active");
}
