import type { Page } from "@playwright/test";
import { isDailyPlace } from "../src/daily-stage.ts";
import { type OutingArt, pictures } from "../src/outing.ts";
import { talkPools, talks } from "../src/talks.ts";

// The display draws of one lever: whether anyone speaks, which talk and,
// for a talk with several endings, which of them. Only the talks that fit the
// picture on screen are drawn, and a place opens on its first one.
export function talkRolls(id: string, last = 0, art?: OutingArt) {
  const { pool } = talks.get(id)!;
  const place = pool.slice(pool.indexOf(".") + 1);
  const shown = art ?? (isDailyPlace(place) ? pictures[place][0][0] : "");
  const list = talkPools
    .get(pool)!
    .filter((talk) => talk.pictures?.includes(shown) ?? true);
  const sum = (part: typeof list) =>
    part.reduce((total, { weight }) => total + weight, 0);
  const at = list.findIndex((talk) => talk.id === id);
  if (at < 0) throw Error(id + " does not fit the picture " + shown);
  const pick = (sum(list.slice(0, at)) + list[at].weight / 2) / sum(list);
  return pool.startsWith("daily.") || pool === "live"
    ? [0, pick, last]
    : [pick, last];
}

// Fix the live conversation draws of every page load. The final roll repeats.
export function fixTalks(page: Page, rolls: readonly number[]) {
  return page.addInitScript((list) => {
    const random = crypto.getRandomValues.bind(crypto);
    let at = 0;
    crypto.getRandomValues = (values) => {
      if (!(values instanceof Uint32Array) || values.length !== 1)
        return random(values);
      values[0] = Math.floor(list[Math.min(at++, list.length - 1)] * 2 ** 32);
      return values;
    };
  }, rolls);
}

const words = (list: readonly string[]) =>
  new RegExp(
    "^(?:" +
      [...new Set(list)]
        .map((text) =>
          text
            .replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")
            .replaceAll(/\s+/g, "\\s+"),
        )
        .join("|") +
      ")$",
  );
// Every line an invitation can show in its first, second or third game.
export const inviteWords = [0, 1, 2].map((turn) =>
  words(
    [...talks.values()].flatMap(({ turns }) =>
      turns.length === 3 ? turns[turn].map(({ text }) => text) : [],
    ),
  ),
);
