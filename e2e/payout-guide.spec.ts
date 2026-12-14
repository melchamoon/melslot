import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import { key } from "../src/storage.ts";
import { test, expect } from "./fixtures.ts";

const show = async (page: Page) => {
  await page.click("#menu");
  await page.click("#payoutTable");
};
const save = (page: Page) =>
  page.evaluate((id) => localStorage.getItem(id), key);
const legacy = /(^|[^a-zａ-ｚ])[aａ][tｔ](?![a-zａ-ｚ])/iu;

// Row-major symbol ids. A dash is a visible but unlit window.
const lines = {
  bell: "111------",
  common: "1---1---1",
  replay: "---666---",
  melon: "4---4---4",
  cherry: "------2--",
  middleCherry: "---2-----",
  chance: "---667---",
  strong: "667------",
  bonus: "---000---",
  double: "0-0-0-0-0",
  blue: "---333---",
  upperBlue: "---333---",
};

test.describe("片手で出目を比較", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 568 } });
  test("12役をタップしても例は固定。実際の揃いだけが各1回光り、文字と閉じるボタンは枠内", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await show(page);
    const matrix = page.locator("#payoutExample");
    await expect(matrix).toHaveAccessibleName("出目見本");
    await expect(matrix).toHaveAttribute("role", "status");
    await expect(matrix).toHaveAttribute("aria-atomic", "true");
    const first = await matrix.boundingBox();
    expect(first).not.toBeNull();
    const sizes = await page.locator(".payout").evaluateAll((options) =>
      options.map((el) => {
        const box = el.getBoundingClientRect();
        return (
          box.width >= 110 &&
          box.height >= 44 &&
          el.scrollWidth <= el.clientWidth
        );
      }),
    );
    expect(sizes).toEqual(Array(12).fill(true));
    const before = await save(page);
    for (const [id, expected] of Object.entries(lines)) {
      const choice = page.locator('.payout[data-pick="' + id + '"]');
      await choice.tap();
      await expect(choice).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator('.payout[aria-pressed="true"]')).toHaveCount(1);
      await expect(matrix.locator("strong")).toHaveText(
        await choice.locator("span:last-of-type").innerText(),
      );
      if (id === "chance" || id === "strong") {
        await expect(matrix.locator(".payout-info span")).toContainText(
          "リプレイ2つとセッション柄",
        );
      }
      const reading = await matrix.evaluate(async (root) => {
        const imgs = [...root.querySelectorAll("img")];
        await Promise.all(
          imgs.map(async (img) => {
            if (!img.complete) await img.decode();
          }),
        );
        const cells = [
          ...root.querySelectorAll<HTMLElement>(".payout-reels > i"),
        ];
        const active = cells.filter((el) => el.hasAttribute("data-lit"));
        const glows = cells.filter(
          (el) =>
            getComputedStyle(el, "::before").animationName ===
            "payout-sample-light",
        );
        const panel = root.closest("dialog")!;
        const close = panel
          .querySelector(".close-button")!
          .getBoundingClientRect();
        const box = root.getBoundingClientRect();
        const book = panel.querySelector("#payoutBook")!;
        return {
          pictures: imgs.length,
          buffered: imgs.every((el) => el.naturalWidth > 0),
          left: [0, 3, 6].map((i) => cells[i].dataset.symbol ?? "-").join(""),
          shutter: cells.flatMap((el, i) =>
            el.matches(".cell.shutter:empty:not([data-symbol])") ? [i] : [],
          ),
          mask: cells
            .map((el) =>
              el.hasAttribute("data-lit") ? el.dataset.symbol : "-",
            )
            .join(""),
          once:
            glows.length === active.length &&
            glows.every(
              (el) =>
                active.includes(el) &&
                getComputedStyle(el, "::before").animationIterationCount ===
                  "1",
            ),
          inside:
            root.scrollWidth <= root.clientWidth &&
            book.scrollWidth <= book.clientWidth &&
            panel.scrollHeight <= panel.clientHeight + 1 &&
            close.bottom <= box.top &&
            close.left >= 0 &&
            close.right <= innerWidth &&
            box.bottom <= book.getBoundingClientRect().top + 1,
        };
      });
      expect(reading, id).toEqual({
        pictures: id === "middleCherry" ? 8 : 9,
        buffered: true,
        shutter: id === "middleCherry" ? [6] : [],
        left:
          id === "middleCherry"
            ? "52-"
            : id === "melon"
              ? "416"
              : expect.not.stringContaining("4"),
        mask: expected,
        once: true,
        inside: true,
      });
      expect(await matrix.boundingBox()).toEqual(first);
      if (id === "strong") {
        expect(reading.left).toBe("697");
        await expect(choice.locator(".payout-mark img")).toHaveCount(3);
        await expect(matrix.locator(".payout-info span")).toContainText(
          "上段にリプレイ2つとセッション柄",
        );
        await expect(matrix.locator('[data-symbol="2"]')).toHaveCount(0);
      }
      if (id === "middleCherry") {
        const shutter = matrix.locator(".shutter");
        await expect(shutter).toBeVisible();
        await expect(shutter).toHaveCSS(
          "background-image",
          /repeating-linear-gradient/,
        );
        await expect(
          matrix.locator("i:nth-child(3n+1) img[src$='/melon.png']"),
        ).toHaveCount(0);
      }
      if (id === "cherry") {
        const plate = matrix.locator(
          'i:nth-child(4) img[src$="/bar.svg"] + .bar-label',
        );
        await expect(plate).toHaveText("スマスロめるちゃも");
        await expect(plate).toBeVisible();
      }
    }
    await expect(matrix).toContainText("プレミア演出");
    expect(await save(page)).toEqual(before);
    await page.locator("#panel .close-button").tap();
    await expect(page.locator("#panel")).toBeHidden();
    await expect(page.locator("#games")).toHaveText("0");
    await expect(page.locator("#coins")).toHaveText("500");
  });
});

test("実リールを1つ停止したまま矢印・Space・数字キーで見本を操作し、閉じたら残りの2つを止められる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.addInitScript(() => {
    Math.random = () => 0.98;
  });
  await page.goto("/");
  await page.click("#lowerPanel");
  await page.keyboard.press("1");
  await expect(page.locator(".spinning")).toHaveCount(2);
  const before = await save(page);
  expect(before).not.toBeNull();
  await show(page);
  await page.locator(".payout").first().focus();
  for (const [command, pick] of [
    ["ArrowRight", "common"],
    ["ArrowDown", "melon"],
    ["End", "upperBlue"],
    ["ArrowUp", "double"],
    ["ArrowLeft", "bonus"],
    ["Home", "bell"],
  ]) {
    await page.keyboard.press(command);
    const active = page.locator(".payout:focus");
    await expect(active).toHaveAttribute("data-pick", pick);
    await expect(active).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#payoutExample")).toHaveAttribute(
      "data-pick",
      pick,
    );
  }
  // Exercise all menu callbacks in one event-loop turn. Background sound
  // and animation work must not contribute to the random-draw count.
  const sweep = await page.locator("#payoutBook").evaluate((book) => {
    const previous = Math.random;
    let draws = 0;
    const clipped: string[] = [];
    Math.random = () => {
      draws++;
      return previous();
    };
    try {
      const frame = book.getBoundingClientRect();
      for (const choice of book.querySelectorAll<HTMLButtonElement>(
        ".payout",
      )) {
        choice.click();
        const box = choice.getBoundingClientRect();
        if (box.top < frame.top - 1 || box.bottom > frame.bottom + 1)
          clipped.push(choice.textContent ?? "");
      }
    } finally {
      Math.random = previous;
    }
    return { draws, clipped };
  });
  expect(sweep).toEqual({ draws: 0, clipped: [] });
  for (const command of ["Space", "Enter", "1", "2", "3"])
    await page.keyboard.press(command);
  await page.keyboard.press("Escape");
  await expect(page.locator("#panel")).toBeHidden();
  expect(await save(page)).toBe(before);
  await expect(page.locator(".spinning")).toHaveCount(2);
  await page.keyboard.press("2");
  await page.keyboard.press("3");
  await expect(page.locator(".spinning")).toHaveCount(0);
  await expect(page.locator("#games")).toHaveText("1");
});

test("軽量・オフ・視差軽減もダブルの5マスは読める。見本の光は動かさない", async ({
  page,
}) => {
  await page.goto("/");
  for (const mode of ["major", "off", "all"]) {
    await page.emulateMedia({
      reducedMotion: mode === "all" ? "reduce" : "no-preference",
    });
    await page.click("#menu");
    await page.selectOption("#moviesMode", mode);
    await page.click("#payoutTable");
    await page.locator('.payout[data-pick="double"]').click();
    const matrix = page.locator("#payoutExample");
    await expect(matrix.locator("[data-lit]")).toHaveCount(5);
    await expect(matrix).toContainText("斜めの2ラインが中央で交差");
    expect(
      await matrix.evaluate(
        (root) => root.getAnimations({ subtree: true }).length,
      ),
    ).toBe(0);
    await page.click("#backToMenu");
    await expect(page.locator("#payoutTable")).toBeFocused();
    await page.click("#ok");
  }
});

test("ライブRUSHと上位ライブの名称は遊び方・物語・遊技実績でも統一。旧履歴は表示のみ更新", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await page.click("#menu");
  await expect(page.locator("#panel")).not.toContainText(legacy);
  await expect(page.locator('#moviesMode option[value="major"]')).toHaveText(
    "セッション・ST・大当たり",
  );
  await page.click("#story");
  await expect(page.locator("#panel")).toContainText("ライブRUSHに突入");
  await expect(page.locator("#panel")).toContainText("上位ライブに突入");
  const s = initial();
  s.games = 72;
  s.since = 12;
  s.at = 3;
  s.top = 2;
  s.best = 1413;
  s.history = [
    { g: 72, label: "上位ＡＴ終了", diff: 45 },
    { g: 12, label: "AT突入", diff: -9 },
    { g: 1, label: "GREAT！ SOLO ATTACK", diff: 4 },
  ];
  await page.evaluate(
    ({ state, id }) =>
      localStorage.setItem(
        id,
        JSON.stringify({ s: state, sound: false, levels: {} }),
      ),
    { state: s, id: key },
  );
  await page.reload();
  const old = await save(page);
  await page.click("#data");
  for (const [title, amount] of [
    ["ライブRUSH間", "12 G"],
    ["ライブRUSH初当たり", "3 回"],
    ["上位ライブ突入", "2 回"],
    ["ライブ最大払い出し", "1,413 枚"],
  ]) {
    await expect(
      page.getByText(title, { exact: true }).locator("..").locator("dd"),
    ).toHaveText(amount);
  }
  await expect(page.locator("#history")).toContainText("上位ライブ終了");
  await expect(page.locator("#history")).toContainText("ライブRUSH突入");
  await expect(page.locator("#history")).toContainText("GREAT！ SOLO ATTACK");
  await expect(page.locator("#panel")).not.toContainText(legacy);
  await page.click("#openAnalysis");
  await expect(
    page.getByRole("rowheader", { name: "ライブRUSH初当たり" }),
  ).toBeVisible();
  await expect(page.locator("#panel")).not.toContainText(legacy);
  const icon = (name: string) =>
    page
      .getByRole("rowheader", { name, exact: true })
      .locator("img")
      .getAttribute("src");
  const session = await icon("弱セッション目");
  expect(session).toBeTruthy();
  expect(await icon("強セッション目")).toBe(session);
  expect(await icon("チェリー")).not.toBe(session);
  await page.click("#returnStats");
  await page.click("#transfer");
  await expect(page.locator("#content")).toContainText("ライブRUSH 3 回");
  await expect(page.locator("#panel")).not.toContainText(legacy);
  expect(await save(page)).toEqual(old);
});
