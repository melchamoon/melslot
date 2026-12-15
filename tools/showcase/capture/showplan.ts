import assert from "node:assert/strict";
import { runStory } from "./route.ts";
import { vignette } from "./vignette.ts";
import type { Timeline } from "./plan.ts";
import { features, type Segment } from "./segments.ts";
export async function showPlan(segment: Segment, ctx: Timeline) {
  const { play, choose, wait, mark, visibleTitle } = ctx;
  if (segment === "intro") {
    mark("レバーと停止ボタン", "normal");
    await wait(1350);
    await play("common", { pre: 780, tick: 480, end: 1050, input: "lever" });
    // Keep both exchanges in front of the backstage lights.
    const exchange = await play("boost", {
      scene: "green-room",
      pre: 795,
      tick: 295,
      end: 550,
    });
    assert.equal(exchange.boostView, "first");
    const reply = await play("miss", {
      rng: 0.95,
      pre: 765,
      tick: 288,
      end: 620,
    });
    assert.equal(reply.boostView, "second");
    mark("楽屋", null);
    const room = await play("miss", {
      rng: 0.93,
      pre: 1620,
      tick: 315,
      end: 685,
    });
    assert.equal(room.boostView, "stage");
    await visibleTitle(/^楽屋$/);
    await play("practice8", {
      pre: 800,
      tick: 275,
      end: 810,
    });
    for (const rng of [0.21, 0.56, 0.25, 0.86, 0.41, 0.62, 0.97, 0.88]) {
      const ending = rng === 0.88;
      await play("miss", {
        rng,
        pre: ending ? 650 : rng === 0.21 ? 1200 : 335,
        tick: 185,
        end: ending ? 1090 : rng === 0.97 ? 1900 : rng > 0.45 ? 480 : 240,
        practiceArt: rng === 0.97 ? "drum" : undefined,
        launch: rng === 0.21 ? ["練習", "rehearsal"] : null,
        clip: ending ? "duo" : "",
      });
    }
    for (const g of [1, 2, 3]) {
      await play("miss", {
        launch: g === 1 ? ["彗星ユニゾン", "songDuo"] : null,
        pre: g === 1 ? 2180 : 550,
        tick: 300,
        end: g === 3 ? 550 : 615,
        input: "buttons",
        clip: g === 3 ? "session" : "",
      });
    }
    await play("bell", {
      rng: 0.94,
      pre: 660,
      tick: 330,
      end: 670,
      input: "lever",
    });
    const winner = await play("strong", {
      rng: 0.25,
      pre: 1150,
      tick: 440,
      end: 710,

      clip: "live",
    });
    assert.equal(winner.left, 100);
    assert.equal(winner.bonusType, "opening");
    const r = await play("bell", {
      rng: 0.812,
      pre: 850,
      tick: 486,
      end: 1450,
    });
    assert.equal(r.pay, 15);
    assert.equal(r.bonusNotice?.kind, "opening");
    for (let i = 0; i < 6; i++) {
      const shot = await play("bell", {
        rng: [0.91, 0.42, 0.26, 0.96, 0.54, 0.33][i],
        pre: i === 0 ? 1700 : 450,
        tick: 270,
        end: i === 5 ? 4650 : 455,
        input: i % 2 ? "buttons" : "panel",
      });
      assert.equal(shot.pay, 15);
      if (i === 5) {
        assert(shot.bonusResult);
        assert.equal(shot.bonusResult.paid, 105);
        assert.equal(shot.bonusResult.games, 7);
      }
    }
    await play("miss", {
      rng: 0.97,
      pre: 1150,
      tick: 390,
      end: 1260,
      input: "buttons",
    });
    // Vary only the cut-in digits. Rehearsal checks that each choice
    // preserves the result and balance for its complete story.
    await runStory(play, "", 0.1303001, "count", 2);
    await play("miss", { rng: 0.93, pre: 1250, tick: 274, end: 920 });
  } else if (segment === "double") {
    mark("ライブRUSH・ドラム", "live");
    await wait(1190);
    await play("miss", { rng: 0.96, pre: 1280, tick: 295, end: 790 });
    await runStory(play, "strong", 0.43069000075, "unison", 6, "judge");
    await play("miss", { rng: 0.91, tick: 340, end: 1080, input: "buttons" });
    await play("miss", {
      rng: 0.94,
      pre: 1270,
      tick: 420,
      end: 1240,
      input: "buttons",
    });
    await choose("double");
  } else if (segment === "red") {
    mark("LIVE JUDGE・赤7の抽選", "live");
    await wait(1550);
    await choose("bonus");
  } else if (segment === "story") {
    mark("Wボーナスの終盤", "originalBonus");
    await wait(1140);
    const lastBell = await play("bell", {
      rng: 0.85,
      pre: 990,
      tick: 340,
      end: 4620,
      input: "buttons",
    });
    assert.equal(lastBell.bonusResult?.paid, 210);
    assert.equal(lastBell.lastClip, "encore");
    await play("miss", { rng: 0.95, pre: 1850, tick: 350, end: 670 });
    // Draw a replay, then land inside the newly eligible half of the
    // conversion interval without forcing a story, a prize or a cut-in.
    await runStory(play, "", [0.13, 0.81220000045], "answer", 5);
    const aftermath = await play("miss", {
      rng: 0.95,
      pre: 1490,
      tick: 290,
      end: 810,
    });
    // The failure card's game spends the story's single game.
    assert.equal(aftermath.left, 8);
    mark("アンコールの終盤", null);
    for (let step = 0; step < 8; step++) {
      const final = step === 7;
      const out = await play("miss", {
        rng: 0.93,
        pre: final ? 835 : step >= 5 ? 455 : 200,
        tick: final ? 410 : step >= 5 ? 275 : 146,
        end: final ? 2380 : step >= 5 ? 380 : 150,
        resultShot: final,
      });
      assert.equal(out.mode, final ? "normal" : "rush");
      if (final) assert.equal(out.since, 0);
    }
    const park = await play("", {
      rng: 0.95,
      pre: 2240,
      tick: 455,
      end: 2530,
      input: "lever",
      launch: ["夜の公園", "park"],
    });
    assert.equal(park.park?.gate, 1);
    assert.equal(park.since, 1);
    await visibleTitle(/^夜の公園$/);
  } else if (segment === "late") {
    mark("ギター練習・後半の目盛り", "rehearsal");
    await wait(1180);
    await play("miss", {
      rng: 0.995,
      pre: 760,
      tick: 265,
      end: 1840,
      practiceArt: "guitar",
    });
    await play("miss", {
      rng: 0.63,
      pre: 895,
      tick: 298,
      end: 1290,
      clip: "guitar",
    });
    await play("miss", {
      rng: 0.93,
      pre: 2050,
      tick: 315,
      end: 615,
      launch: ["群青リフレイン", "songGuitar"],
    });
    await play("miss", { rng: 0.93, pre: 590, tick: 290, end: 445 });
    const verdict = await play("miss", {
      rng: 0.93,
      pre: 520,
      tick: 310,
      end: 1000,
    });
    assert.equal(verdict.verdict?.kind, "song");
    const failed = await play("miss", {
      rng: 0.94,
      pre: 1190,
      tick: 305,
      end: 1120,
      launch: ["課題曲の結果", "normal"],
    });
    assert.equal(failed.resultNotice?.kind, "song");
  } else if (segment === "festival") {
    mark("和楽器セッションへの挑戦", "live");
    await wait(970);
    const entrant = await play("extra", {
      pre: 670,
      tick: 330,
      end: 790,
      clip: "session",
    });
    assert.equal(entrant.mode, "extra");
    assert.equal(entrant.verdict?.kind, "extra");
    await play("miss", { rng: 0.97, tick: 440, end: 720 });
    for (let i = 0; i < 4; i++) {
      const shared = await play("miss", {
        rng: 0.97,
        pre: i === 0 ? 1440 : 510,
        tick: 237,
        end: 375,
      });
      assert.equal(shared.left, 8 - i);
    }
    const cleared = await play("strong", {
      pre: 1140,
      tick: 500,
      end: 870,
      input: "buttons",
    });
    assert.equal(cleared.verdict?.kind, "upper");
    const paid = await play("bell", { rng: 0.48, tick: 355, end: 1250 });
    assert.equal(paid.pay, 15);
    assert.equal(paid.upper, true);
  } else if (segment === "premium") {
    mark("ライブRUSHの物語", "live");
    await wait(1330);
    await play("miss", { rng: 0.91, tick: 385, end: 940, input: "buttons" });
    await play("miss", {
      rng: 0.94,
      pre: 960,
      tick: 336,
      end: 1120,
      input: "buttons",
    });
    await choose("blue");
  } else {
    assert(features.includes(segment));
    await vignette(segment, ctx);
  }
}
