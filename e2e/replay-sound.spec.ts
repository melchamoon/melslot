import { expectChimes, observeChimes, readyChimes } from "./chimes.ts";
import { forceNext } from "./debug.ts";
import { expect, test } from "./fixtures.ts";

declare global {
  interface Window {
    replayNotes: number[];
  }
}

test("リプレイは第3停止だけで専用音が鳴り、旧合成音・ベル・消音・SEゼロと区別できる", async ({
  page,
}) => {
  await page.addInitScript(observeChimes);
  await page.addInitScript(() => {
    Math.random = () => 0.99;
    window.replayNotes = [];
    // Inspect the initial pitch of each oscillator before the muted output.
    const notes = new WeakMap<AudioParam, number>();
    const params = AudioParam.prototype;
    params.setValueAtTime = new Proxy(Reflect.get(params, "setValueAtTime"), {
      apply(set, param: AudioParam, args: [number, number]) {
        notes.set(param, args[0]);
        return Reflect.apply(set, param, args);
      },
    });
    const nodes = OscillatorNode.prototype;
    nodes.start = new Proxy(Reflect.get(nodes, "start"), {
      apply(start, node: OscillatorNode, args: [number?]) {
        const pitch = notes.get(node.frequency);
        if (pitch && [1295, 1739, 2217, 4438, 988, 1319, 1568].includes(pitch))
          window.replayNotes.push(pitch);
        return Reflect.apply(start, node, args);
      },
    });
  });
  await page.goto("/");
  await readyChimes(page);
  const notes = () => page.evaluate(() => window.replayNotes.splice(0));
  const spin = async (role: string) => {
    await forceNext(page, role);
    await page.click("#lowerPanel");
    await page.keyboard.press("1");
    await page.keyboard.press("2");
    expect(await notes()).toEqual([]);
    await page.keyboard.press("3");
    return notes();
  };
  expect(await spin("replay")).toEqual([]);
  await expectChimes(page, "replay");
  expect(await spin("common")).toEqual([]);
  await expectChimes(page, "replay", "bell");
  await page.click("#sound");
  expect(await spin("replay")).toEqual([]);
  await page.click("#sound");
  await page.click("#menu");
  await page.fill("#fx", "0");
  await page.click("#ok");
  expect(await spin("replay")).toEqual([]);
  await expectChimes(page, "replay", "bell");
});
