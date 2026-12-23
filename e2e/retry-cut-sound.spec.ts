import { addSaveInitScript } from "./save-script.ts";
import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { forceDetails } from "./debug.ts";
import { expect, test } from "./fixtures.ts";
import { expectedGain, observeTakes, playLog, readyTakes } from "./takes.ts";

async function cuts(page: Page) {
  return (await playLog(page)).filter(({ key }) =>
    ["normalCut", "hotCut", "practiceRetry"].includes(key),
  );
}
async function turn(page: Page) {
  await page.click("#lowerPanel");
  for (const i of "123") await page.keyboard.press(i);
}

test("「もう一回！」の目元カットインで専用音を題字に合わせて一度だけ鳴らす", async ({
  page,
}) => {
  await observeTakes(page);
  await addSaveInitScript(
    page,
    (state) => {
      Math.random = () => 0.98;
      if (!localStorage.getItem("melslot.v3"))
        window.testSave.setItem(
          "melslot.v3",
          JSON.stringify({ s: state, sound: true, levels: {} }),
        );
    },
    initial(),
  );
  await page.goto("/");
  await readyTakes(page);
  await forceDetails(page, "fail8", {
    songGame: "3",
    game: "8",
    route: "retry",
    prize: "",
  });
  await turn(page);
  await turn(page);
  await page.click("#lowerPanel");
  await expect(page.locator("#failure")).toHaveText(
    "もう一歩…あのフレーズ、もう一度やろう。",
  );
  for (const key of "132") await page.keyboard.press(key);
  // The failure card itself stays silent on this sound.
  expect(await cuts(page)).toEqual([]);
  await page.click("#lowerPanel");
  const title = page.locator('.title-card[data-title="retry"]');
  await expect(title.locator(".st-last-cut")).toHaveCount(1);
  const [hit, ...rest] = await cuts(page);
  expect(rest).toEqual([]);
  expect(hit.key).toBe("practiceRetry");
  expect(hit.gain).toBeCloseTo(expectedGain("practiceRetry"), 5);
  // Stops and a reload never replay it.
  for (const key of "123") await page.keyboard.press(key);
  await expect(title).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#stage")).toHaveText("ギター練習");
  expect(await cuts(page)).toEqual([]);
});
