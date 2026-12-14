import assert from "node:assert/strict";

import { driveBeats } from "./checkpoint.ts";
import type { Timeline, Options } from "./plan.ts";
const titles: Record<string, string> = {
  curtain: "幕の向こう",
  hands: "冷たい手",
  stick: "スティックはどこ？",
  park: "夜の公園で、ふたりの声",
  lock: "超セッション・三つのカメラ",
  promise: "初回ST・約束のV",
  drive: "DUAL DRIVE・高鳴る舞台",
  ending: "アンコール・最後の3ゲーム",
};

export async function vignette(id: string, { play, wait, mark }: Timeline) {
  const track: Record<string, string> = {
    curtain: "normal",
    park: "park",
    lock: "session",
    drive: "notice",
    promise: "live",
    ending: "live",
  };
  mark(titles[id], track[id] ?? null);
  await wait(id === "drive" ? 430 : 315);
  const begin: Options = {
    scene: "green-room",
    pre: 1125,
    tick: 310,
    end: 515,
  };
  if (id === "curtain") {
    await play("boost", begin);
    await play("miss", {
      pre: 1380,
      tick: 325,
      end: 670,
      proof: { 0: "curtain:listen" },
    });
  } else if (id === "hands") {
    await play("boost", {
      ...begin,
      pre: 1060,
      rests: [1020, 280],
      proof: { 1: "hands:offer" },
    });
    await play("miss", {
      pre: 1230,
      tick: 325,
      end: 640,
      proof: { 0: "hands:reply" },
    });
  } else if (id === "stick") {
    await play("boost", begin);
    await play("miss", {
      pre: 790,
      rests: [270, 1300],
      end: 750,
      proof: { 2: "stick:found" },
    });
  } else if (id === "park") {
    await play("park", {
      scene: "park-duo",
      pre: 1440,
      rests: [1140, 1360],
      end: 660,
      proof: { 1: "park:count", 2: "park:reply" },
    });
  } else if (id === "lock") {
    const shot = await play("high", {
      scene: "high",
      pre: 1260,
      rests: [1140, 1530],
      end: 1500,
      proof: { 0: "lock:solo", 1: "lock:reply", 2: "lock:together" },
      input: "buttons",
    });
    assert.equal(shot.verdict?.kind, "opening");
  } else if (id === "promise") {
    const win = await play("strong", {
      rng: 0.4306,
      pre: 620,
      tick: 325,
      end: 1770,
      promise: true,
    });
    assert(win.hold?.guaranteed && win.hold.story === "unison");
    assert.equal(win.hold.total, 6);
  } else if (id === "ending") {
    for (const [index, stage] of (
      ["hush", "gather", "last"] as const
    ).entries()) {
      const final = index === 2;
      const s = await play("miss", {
        rng: 0.93,
        pre: final ? 745 : 465,
        tick: final ? 426 : 234,
        end: final ? 2500 : 235,
        ending: stage,
        input: "buttons",
      });
      if (final)
        assert(
          s.mode === "normal" && s.lives[0].upper && s.lives[0].chain === 2,
        );
      else assert(s.mode === "rush" && s.left === 2 - index);
    }
  } else if (id === "drive") {
    // The reserved scene is settled by the real engine in checkpoint().
    // First hit and final beat use the same cabinet as the guide.
    const opening = await play("miss", {
      rng: driveBeats[0][1],
      tick: 275,
      end: 480,
    });
    assert.equal(opening.bonusNotice?.kind, "legend");
    assert(opening.legend);
    const openingHits = opening.legend.gains;
    for (const [i, [role, rng]] of driveBeats.slice(1).entries()) {
      const final = i === 6,
        plus = role === "strong";
      const shot = await play(role, {
        rng,
        pre: i === 0 ? 1240 : final ? 685 : 270,
        tick: final ? 265 : 145,
        end: final ? 1380 : plus ? 815 : 305,
        input: "buttons",
        score: true,
      });
      assert(shot.legend);
      assert.equal(shot.legend.gains, openingHits + i + 1);
      assert.equal(shot.legend.plus, plus);
      assert.equal(shot.mode, final ? "bonus" : "legend");
      if (final) assert.equal(shot.left, shot.legend.total);
    }
    const payout = await play("bell", {
      rng: 0.19,
      pre: 1050,
      tick: 315,
      end: 1050,
      input: "buttons",
      launch: ["DUAL BONUS・ふたりの演奏", null],
    });
    assert.equal(payout.pay, 15);
    assert.equal(payout.left, 1335);
  }
}
