import type { Page } from "@playwright/test";
import { planSweep } from "../src/gauge/sweep.ts";

/** Times in ms from the third stop. The ring starts as the award arrives. */
export function gaugeRun(points: number, gain: number, arrival: number) {
  const { span, turns } = planSweep(points, gain);
  const launches = turns.map((at) => arrival + at);
  return {
    launches,
    /** The last chest leaves the ring, and all of them start to open. */
    launch: launches.at(-1) ?? arrival,
    /** The first frame that shows the new total. */
    rest: arrival + span + 17,
  };
}

/** Colour of the ring at a percent of the turn, between two of its marks. */
export function ringColor(page: Page, percent: number) {
  return page.locator("#points > canvas").evaluate((canvas, at) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw Error("No ring");
    const unit = canvas.width / 44;
    const angle = (at / 100) * Math.PI * 2 - Math.PI / 2;
    const x = Math.round((37 + 4.33 * Math.cos(angle)) * unit);
    const y = Math.round((25.25 + 4.33 * Math.sin(angle)) * unit);
    const [red, green, blue] = canvas
      .getContext("2d")!
      .getImageData(x, y, 1, 1).data;
    return { red, green, blue };
  }, percent);
}
