import type { Page } from "@playwright/test";
import { initial } from "../src/engine/game.ts";
import type { GameState } from "../src/engine/types.ts";
import { drawsInSoftware } from "../src/titles/gl.ts";
import { sources } from "../src/titles/shaders.ts";
import { titleNames } from "../src/titles/titles.ts";
import { expect, test } from "./fixtures.ts";
import { entryTitle } from "./reveal-times.ts";
import { addSaveInitScript } from "./save-script.ts";
import { drawTitles, freeze, pictures, readyTitles } from "./title-stage.ts";

const card = "#encoreStart";
const lever = (page: Page) => page.keyboard.press("Space");

async function open(
  page: Page,
  { phase, left, upper }: Pick<GameState, "phase" | "left"> & { upper?: true },
  { plain = false } = {},
) {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.install({ time: Date.UTC(2026, 11, 23) });
  if (!plain) await drawTitles(page);
  const s = { ...initial(), mode: "rush", games: 80, at: 1, points: 125 };
  await addSaveInitScript(
    page,
    (state) => {
      window.testSave.setItem(
        "melslot.v3",
        JSON.stringify({ s: state, levels: {}, sound: false }),
      );
    },
    { ...s, phase, left, upper: !!upper, track: "drum" },
  );
  await page.goto("/");
  if (plain) return;
  // The runners of CI have none.
  const hasGpu = await page.evaluate<boolean>(
    `!!window.titleDrawing?.gl &&
      !(${drawsInSoftware.toString()})(window.titleDrawing.gl)`,
  );
  test.skip(!hasGpu, "GPU のない環境では文字だけの見出しになる");
  await readyTitles(page);
}

/** The share of the LCD that solid metal covers. */
function metal() {
  const picture = window.titleDrawing?.gl?.canvas;
  const [width, height] = [160, 90];
  const ctx = new OffscreenCanvas(width, height).getContext("2d");
  if (!ctx || !picture) return 0;
  ctx.drawImage(picture, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  let solid = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 250) solid++;
  return solid / (width * height);
}

/** Pixels that hold light but no alpha. WebKit would leave them out. */
function unseen() {
  const gl = window.titleDrawing?.gl;
  if (!gl) return -1;
  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
  const data = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
  let count = 0;
  for (let i = 0; i < data.length; i += 4)
    if (!data[i + 3] && (data[i] || data[i + 1] || data[i + 2])) count++;
  return count;
}

test("見出しのシェーダーはどれも WebGL2 でリンクできる", async ({ page }) => {
  const errors = await page.evaluate((programs) => {
    const gl = document.createElement("canvas").getContext("webgl2");
    return (
      gl &&
      programs.flatMap(([name, shaders]) => {
        const program = gl.createProgram();
        const logs = shaders.map((source, i) => {
          const kind = i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER;
          const shader = gl.createShader(kind)!;
          gl.shaderSource(shader, source);
          gl.compileShader(shader);
          gl.attachShader(program, shader);
          return gl.getShaderInfoLog(shader);
        });
        gl.linkProgram(program);
        return gl.getProgramParameter(program, gl.LINK_STATUS) === true
          ? []
          : [name, ...logs, gl.getProgramInfoLog(program)];
      })
    );
  }, Object.entries(sources));
  test.skip(!errors, "WebGL2 を使えない環境");
  expect(errors).toEqual([]);
});

for (const [name, words, state] of [
  ["live", "ライブRUSH！", { phase: "intro", left: 20 }],
  ["encore", "アンコールRUSH！", { phase: "st", left: 10 }],
  ["upper", "超ライブRUSH！", { phase: "main", left: 50, upper: true }],
] as const)
  test(`動きを減らす設定の${words}は描いた文字を1.58秒だけ止めて見せる`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, state);
    await freeze(page);
    await lever(page);
    const title = page.locator(card);
    await expect(title).toHaveAttribute("data-title", name);
    await expect(title).toHaveAttribute("data-still");
    // The same words stay readable for a screen reader under the picture.
    await expect(title).toHaveText(words);
    await expect(title.locator("strong")).toHaveCSS("opacity", "0");
    await expect(title.locator("canvas")).toHaveCount(1);
    const covered = await page.evaluate(metal);
    expect(covered).toBeGreaterThan(0.2);
    expect(covered).toBeLessThan(0.7);
    expect(await page.evaluate(unseen)).toBe(0);
    await page.clock.fastForward(entryTitle.still - 1);
    expect(await pictures(page)).toBe(titleNames.length + 1);
    await expect(title).toHaveCount(1);
    await expect(page.locator(".spinning")).toHaveCount(0);
    await page.clock.fastForward(1);
    await expect(title).toHaveCount(0);
    await expect(page.locator(".spinning")).toHaveCount(3);
  });

test("描いた見出しは舞台と一緒に揺れて動き、終わると何も残さずリールが回る", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, { phase: "intro", left: 20 });
  const shaking = () =>
    page
      .locator("#backdrop")
      .evaluate(
        (el) =>
          el
            .getAnimations()
            .filter(
              ({ effect }) =>
                effect instanceof KeyframeEffect && effect.composite === "add",
            ).length,
      );
  expect(await shaking()).toBe(0);
  await lever(page);
  const title = page.locator(card);
  await expect(title.locator("canvas")).toHaveCount(1);
  await expect(title).not.toHaveAttribute("data-still");
  expect(await shaking()).toBe(1);
  await expect(page.locator(".spinning")).toHaveCount(0);
  await page.addScriptTag({ content: `window.metal = ${metal.toString()}` });
  const most = await page.evaluate(
    (selector) =>
      new Promise<number>((resolve) => {
        const shown = document.querySelector(selector);
        let covered = 0;
        const look = () => {
          covered = Math.max(covered, Reflect.get(window, "metal")());
          if (shown?.isConnected) setTimeout(look, 50);
          else resolve(covered);
        };
        look();
      }),
    card,
  );
  expect(most).toBeGreaterThan(0.2);
  await expect(page.locator(".spinning")).toHaveCount(3);
  expect(await shaking()).toBe(0);
  expect(await page.evaluate(metal)).toBe(0);
});

test("描画を失っても文字で見出しを続け、復帰後の見出しは描き直す", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, { phase: "st", left: 10 });
  const context = (action: "loseContext" | "restoreContext") =>
    page.evaluate((call) => {
      const { gl } = window.titleDrawing!;
      const key = "WEBGL_lose_context";
      const lost = Reflect.get(window, key) ?? gl?.getExtension(key);
      Reflect.set(window, key, lost);
      lost[call]();
    }, action);
  await context("loseContext");
  await context("restoreContext");
  await readyTitles(page, 2);
  await freeze(page);
  await lever(page);
  const title = page.locator(card);
  await expect(title.locator("canvas")).toHaveCount(1);
  await page.clock.fastForward(1000);
  await context("loseContext");
  await expect(title.locator("canvas")).toHaveCount(0);
  await expect(title.locator("strong")).toHaveCSS("opacity", "1");
  await expect(title).toHaveText("アンコールRUSH！");
  await page.clock.fastForward(entryTitle.encore - 1000);
  await expect(title).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});

test("WebGL のない環境では、文字だけの見出しを同じ時間だけ出す", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, { phase: "main", left: 50, upper: true }, { plain: true });
  await freeze(page);
  await lever(page);
  const title = page.locator(card);
  await expect(title).toHaveAttribute("data-still");
  await expect(title).toHaveText("超ライブRUSH！");
  await expect(title.locator("canvas")).toHaveCount(0);
  await expect(title.locator("strong")).toHaveCSS("opacity", "1");
  await expect(title).toHaveCSS("animation-name", "title-still");
  await expect(title).toHaveCSS("animation-duration", "3s");
  await page.clock.fastForward(entryTitle.upper - 1);
  await expect(title).toHaveCount(1);
  await page.clock.fastForward(1);
  await expect(title).toHaveCount(0);
  await expect(page.locator(".spinning")).toHaveCount(3);
});
