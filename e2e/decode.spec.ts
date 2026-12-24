import { readFile } from "node:fs/promises";
import { test, expect } from "./fixtures.ts";
import { bonusTracks, readBonusRecording } from "../src/bonus-track.ts";
import { cut } from "../src/decode.ts";
import { readScore } from "../src/zone-score.ts";

const asset = async (name: string) =>
  Uint8Array.from(await readFile(new URL("../" + name, import.meta.url)));

// The other browsers decode the whole recording at once.
test.skip(({ browserName }) => browserName !== "chromium");

test("断片ごとにデコードした曲は、全体を一度にデコードした曲と同じ音になる", async ({
  page,
}) => {
  const score = await readScore((await asset("assets/stage.score")).buffer);
  const { archive } = bonusTracks.driveBonus;
  const drive = (await asset("assets/" + archive)).buffer;
  const songs = {
    mp3: new Uint8Array(await readBonusRecording(drive, "driveBonus")),
    tagged: await asset("public/audio/songDuo.mp3"),
    opus: score.get("encore")!.encoded,
  };
  const files = new Map<string, Uint8Array>();
  await page.route("**/songs/**", (route) => {
    const name = route.request().url().split("/songs/")[1];
    const body = files.get(name);
    return route.fulfill(
      body
        ? { body: Buffer.from(body) }
        : { contentType: "text/html", body: "<!doctype html>" },
    );
  });
  await page.goto("/songs/");
  for (const [name, bytes] of Object.entries(songs)) {
    const { pieces, length } = cut(bytes, 44100)!;
    files.set(name, bytes);
    for (const [i, { data }] of pieces.entries())
      files.set(name + i, new Uint8Array(data));
    const places = pieces.map(({ at, lead, frames }) => ({ at, lead, frames }));
    const result = await page.evaluate(
      async ([song, stretches]) => {
        const load = async (file: string) =>
          new OfflineAudioContext(2, 1, 44100).decodeAudioData(
            await (await fetch(file)).arrayBuffer(),
          );
        const whole = await load(song);
        const covered = new Uint8Array(whole.length);
        let error = 0;
        for (const [i, { at, lead, frames }] of stretches.entries()) {
          const piece = await load(song + i);
          for (const channel of [0, 1]) {
            const expected = whole.getChannelData(channel);
            const sound = piece.getChannelData(channel);
            const end = Math.min(frames, whole.length - at);
            for (let n = Math.max(0, -at); n < end; n++) {
              // The resampler may round the last frame away.
              if (lead + n >= sound.length) continue;
              const off = Math.abs(sound[lead + n] - expected[at + n]);
              error = Math.max(error, off);
              covered[at + n]++;
            }
          }
        }
        const missing = covered.reduce((sum, n) => sum + Number(n !== 2), 0);
        return { error, missing, length: whole.length };
      },
      [name, places] as const,
    );
    expect(result.error, name).toBeLessThan(1e-5);
    expect(result.missing, name).toBeLessThanOrEqual(1);
    expect(Math.abs(result.length - length), name).toBeLessThanOrEqual(1);
  }
});
