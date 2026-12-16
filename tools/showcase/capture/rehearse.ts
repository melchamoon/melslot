// The fast test follows the exact same shot list as Chrome. Only the
// presentation cues, timing, and the reel-stop positions are left to Chrome.
import assert from "node:assert/strict";
import { decideJudge } from "../../../src/engine/live-judge.ts";
import { leverAccent } from "../../../src/reveal-timing.ts";
import type { GameState } from "../../../src/engine/types.ts";
import { driveAddition } from "./drive-cue.ts";
import { blueGains } from "./blue-gains.ts";
import { finalCut, storyLevel } from "../../../src/engine/hold-story.ts";
import { finalLeverCue } from "../../../src/engine/sound-cues.ts";
import { storyCue } from "../../../src/st-story.ts";
import { checkpoint } from "./checkpoint.ts";
import { judgeRoll, playAward, sevenChapter } from "./decisions.ts";
import { musicPlan } from "../../../src/zone-music.ts";
import { showPlan } from "./showplan.ts";
import type { Controls, Evidence, Timeline } from "./plan.ts";
import type { Segment } from "./segments.ts";

export async function rehearse(
  segment: Segment,
  seed = (roll: number) => roll,
) {
  const live = checkpoint(segment);
  const start = live.snapshot();
  const gains: Evidence[] = [];
  const effects: Controls["effects"] = [];
  const gain = blueGains(start.s, effects, gains);
  let input = 0;
  const lights: number[] = [];
  const sounds: string[] = [];
  const bonusMusic: string[] = [];
  const duets: {
    lever: ReturnType<typeof leverAccent>;
    gain: ReturnType<typeof driveAddition>;
  }[] = [];
  let notice = start.s.bonusNotice;
  let active: GameState | undefined;
  const endings: {
    story: string;
    total?: number;
    level: number;
    cut: string;
  }[] = [];
  live.onInput = (s, step) => {
    gain(s, step, ++input);
    if (segment === "drive") {
      if (step === 1) active = structuredClone(s);
      if (step === 4) {
        assert(active?.spin);
        const lever = leverAccent(active, null, notice);
        const spin = { ...active.spin, stopped: active.spin.nav ?? [0, 1, 2] };
        duets.push({ lever, gain: driveAddition(active, s, spin) });
        notice = s.bonusNotice;
      }
    }
    if (
      step === 1 &&
      (s.bonusNotice || s.judge || s.mode === "bonus" || s.mode === "legend")
    ) {
      bonusMusic.push(s.bonusNotice ? "notice" : musicPlan(s).mode);
    }
    if (step === 4 && s.bonusResult) bonusMusic.push("result");
    if (step !== 1 || !s.hold?.story) return;
    const sound = storyCue(s);
    if (sound) {
      lights.push(storyLevel(s));
      sounds.push(sound);
    }
    if (finalLeverCue(s))
      endings.push({
        story: s.hold.story,
        total: s.hold.total,
        level: storyLevel(s),
        cut: finalCut(s),
      });
  };
  const play: Timeline["play"] = (flag, options = {}) => {
    const rng = options.rng ?? 0.84;
    const roll =
      typeof rng === "number" ? seed(rng) : ([rng[0], seed(rng[1])] as const);
    const result = options.scene
      ? live.scene(options.scene, roll)
      : live.turn(flag, roll);
    if (options.clip) assert.equal(result.lastClip, options.clip);
    return Promise.resolve(result);
  };
  await showPlan(segment, {
    play,
    revealDrive() {
      assert(live.s.judge?.drive);
      assert(decideJudge(live.s));
      duets.push({ lever: "sirenHigh", gain: undefined });
      return Promise.resolve(live.s);
    },
    choose(kind) {
      assert(decideJudge(live.s, () => judgeRoll[kind]));
      assert.equal(live.s.judge?.kind, kind);
      bonusMusic.push(sevenChapter(live.s)[1]);
      return playAward(kind, play);
    },
    mark() {},
    wait: () => Promise.resolve(),
    visibleTitle: () => Promise.resolve(),
  });
  const hits = segment === "premium" ? [50, 50, 50, 50, 50, 50, 100] : [];
  const additions = gains.filter(({ kind }) => kind === "blue-add");
  let value = 0;
  const expected = hits.map((added, round) => {
    const time = additions[0].time + round * 4;
    value += added;
    return { kind: "blue-add", time, step: 4, added, value };
  });
  assert.deepEqual(additions, expected);
  assert.deepEqual(
    gains.filter(({ kind }) => kind === "blue-total"),
    hits.length
      ? [{ kind: "blue-total", time: expected.at(-1)!.time + 4, value }]
      : [],
  );
  assert.deepEqual(
    effects,
    expected.map(({ time, added }) => ({
      key: added === 100 ? "overlayResultMediumB" : "overlayResultSmallB",
      time,
      trigger: "blue-add",
    })),
  );
  return { start, end: live.s, endings, lights, sounds, bonusMusic, duets };
}
