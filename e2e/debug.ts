import { expect, type Page } from "@playwright/test";
import { pages } from "../src/debug/catalog.ts";
import type { TabId } from "../src/debug/view.ts";

export async function openDebug(page: Page, tab?: TabId) {
  const panel = page.locator("#debugPanel");
  await panel.waitFor({ state: "attached" });
  if (!(await panel.isVisible())) await page.click("#debugToggle");
  if (tab) await page.click("#tab-" + tab);
}
// One choice out of a row of radio buttons.
export async function choose(page: Page, id: string, value: string | number) {
  await page.locator(`#${id} input[value="${value}"]`).check();
}
export const chosen = (page: Page, id: string) =>
  page.locator(`#${id} input:checked`);

export async function openTile(page: Page, key: string) {
  const tab = Object.entries(pages).find(([, sections]) =>
    JSON.stringify(sections).includes(`"${key}"`),
  )?.[0];
  if (!tab) throw Error("Missing debug tile " + key);
  await openDebug(page);
  // An open sheet covers the tabs.
  const back = page.locator("#debugPanel .sheet-back:visible");
  if (await back.count()) await back.click();
  await page.click("#tab-" + tab);
}
export async function reserveScene(page: Page, id: string) {
  await openTile(page, "scene:" + id);
  await page.click(`[data-draw="scene:${id}"]`);
}
export async function forceNext(page: Page, flag: string, setting?: number) {
  if (setting !== undefined) {
    await openDebug(page, "run");
    await choose(page, "setting", setting);
  }
  await openTile(page, "flag:" + flag);
  await page.click(`[data-draw="flag:${flag}"]`);
}

export async function openConditions(page: Page, key: string) {
  await openTile(page, key);
  await page.click(`[data-edit="${key}"]`);
  // The sheet remembers the last conditions. A test names its own.
  await page.click("#resetDraft");
}
export async function setCondition(page: Page, key: string, value: string) {
  // The change handler rebuilds the fields synchronously. Inspect the
  // completed form in one call instead of polling it on the page's clock.
  const fields = await page
    .locator('#drawFields [id^="draw-"]')
    .evaluateAll((els) =>
      els.map((el) => ({
        key: el.id.slice(5),
        tag: el.tagName,
        level: Number(el instanceof HTMLElement && el.dataset.level),
        fixed: el instanceof HTMLSelectElement && el.disabled && el.value,
        part: el.closest<HTMLElement>("[data-part]")?.dataset.part,
        hidden: !!el.closest("[hidden]"),
      })),
    );
  const field = fields.find((entry) => entry.key === key);
  if (!field)
    throw Error(
      `No debug field "${key}". Available: ${fields.map((entry) => entry.key).join(", ")}`,
    );
  // The technique already decides the only choice.
  if (field.fixed === value) return;
  if (field.hidden)
    await page.click(`#drawGroups button[value="${field.part}"]`);
  const input = page.locator("#draw-" + key);
  if (field.tag === "FIELDSET") await choose(page, "draw-" + key, value);
  else if (field.tag === "SELECT") await input.selectOption(value);
  else if (field.tag === "INPUT") await input.fill(value);
  else
    for (
      let level = field.level;
      level !== Number(value);
      level = (level + 1) % 4
    )
      await input.click();
}
export async function forceDetails(
  page: Page,
  flag: string,
  settings: Record<string, string>,
  setting?: number,
) {
  if (setting !== undefined) {
    await openDebug(page, "run");
    await choose(page, "setting", setting);
  }
  await openConditions(page, "flag:" + flag);
  for (const [key, value] of Object.entries(settings))
    await setCondition(page, key, value);
  await page.click("#queueFlag");
}

export async function moveTo(
  page: Page,
  place: string,
  { art = "", scenery = "normal" } = {},
) {
  await openDebug(page, "place");
  await choose(page, "outingArt", art);
  await choose(page, "scenery", scenery);
  await page.click(`[data-visit="${place}"]`);
}
// The only conversation with these words, opened with its lines and endings.
export async function openTalk(page: Page, words: string) {
  await openDebug(page, "talk");
  await page.fill("#talkSearch", words);
  await expect(page.locator("#talkList [data-talk]")).toHaveCount(1);
  await page.locator("#talkList .talk-key").last().click();
}
export async function toggleAuto(page: Page) {
  await openDebug(page);
  await page.click("#auto");
}
