import assert from "node:assert/strict";
import { closingStill } from "./cut-witness.ts";
import { driveAddition } from "./drive-cue.ts";
import { blueGains } from "./blue-gains.ts";
import { displayedScene } from "../../../src/scene-view.ts";
import { bonusTracks } from "../../../src/bonus-track.ts";
import { musicPlan } from "../../../src/zone-music.ts";
import { storyCue } from "../../../src/st-story.ts";
import { lastShot } from "../../../src/st-shot.ts";
import { cutSounds } from "../../../src/sample-bank.ts";
import {
  finalLeverCue,
  practiceCue,
  payoutCue,
  victoryCue,
} from "../../../src/engine/signal.ts";
import { leverAccent, startsSet } from "../../../src/reveal-timing.ts";
import {
  proof,
  vow,
  closingBeat,
  liveResult,
  duoPosition,
} from "./detail-proof.ts";
import {
  freezeDuration,
  reelFlashDuration,
} from "../../../src/guide-timing.ts";
import { flowerTime, readGuide } from "./observe.ts";
import type { Action, Controls, Chapter, Options } from "./plan.ts";
import type { Take } from "./take.ts";
const changes = (opening: boolean): Record<string, Chapter> => ({
  session: opening
    ? ["和楽器セッション", "festival"]
    : ["セッション", "session"],
  live: ["プロローグBONUS 確定", "notice"],
  bonus: ["ボーナス確定", "notice"],
  legend: ["ボーナス確定", "notice"],
});
export function spins(controller: Omit<Controls, "play">, state: Take) {
  const { page, wait, setFlag, mark, tap, snapshot, effects } = controller;
  const { segment, guides, evidence, draws, sampleTimes } = state;
  return async function play(flag: Action, opts: Options = {}) {
    const {
      rng = 0.84,
      pre = 420,
      tick = 265,
      end = 420,
      input = "panel",
      scene,
      launch = null,
      clip = "",
    } = opts;
    await setFlag(flag, rng, scene);
    const previous = await snapshot();
    const won = previous.verdict?.won;
    const key = previous.verdict?.won ? previous.verdict.clip : "";
    const upperReturn = won && previous.verdict?.kind === "upper";
    const opening = won && previous.verdict?.kind === "extra";
    if (previous.manualBet && !previous.bet && !previous.replay) {
      const host = page.locator("#lowerPanel");
      assert.equal(await host.getAttribute("data-action"), "bet");
      const before = await page.locator("#stage").textContent();
      await tap("#lowerPanel", previous.lastClip === "guitar" ? 710 : 315);
      assert((await snapshot()).bet);
      assert.equal((await snapshot()).games, previous.games);
      assert.equal(await page.locator("#stage").textContent(), before);
      assert.equal(await host.getAttribute("data-action"), "lever");
    }
    const lever = await tap(input === "lever" ? "#lever" : "#lowerPanel", 0);
    const active = await snapshot();
    assert(
      active.spin && active.spin.stopped.length === 0,
      "No accepted lever: " + flag,
    );
    const keyAudio = leverAccent(
      active,
      previous.bonusResult,
      previous.bonusNotice,
    );
    const hit = (sound: string, time: number, cap?: number) =>
      effects.push({ key: sound, time, cap });
    // A session freeze holds the reels first. The result and its accent wait.
    const frozen = active.moviesMode !== "off" ? active.spin.freeze : undefined;
    const reveal = frozen ? lever + freezeDuration / 1000 : lever;
    if (keyAudio) hit(keyAudio, reveal);
    if (frozen) {
      await page.waitForSelector('.frame[data-reveal="freeze"]', {
        timeout: 1000,
      });
      assert.equal(
        await page.locator(".light-guide").getAttribute("data-tone"),
        frozen,
      );
      hit("freeze", lever);
      evidence.push({ kind: "freeze", color: frozen, time: lever });
      await page.waitForFunction(
        () =>
          document.querySelector<HTMLElement>(".frame")?.dataset.reveal !==
          "freeze",
        null,
        { timeout: freezeDuration + 1500 },
      );
    }
    const gain = blueGains(previous, effects, evidence);
    gain(active, 1, lever);
    if (launch) {
      if (segment === "drive") assert.equal(launch[1], musicPlan(active).mode);
      mark(...launch, lever);
    }
    const judging = previous.bonusNotice?.kind === "judge";
    if (judging) {
      mark("LIVE JUDGE・運命の1ゲーム", "live", lever);
      assert.equal(active.judge?.step, "live");
    } else if (previous.bonusNotice && !won) {
      const drive = previous.bonusNotice.kind === "legend";
      assert(drive || previous.bonusNotice.kind === "opening");
      if (drive) {
        assert.equal(keyAudio, "sirenHigh");
        assert.equal(active.mode, "legend");
        assert.equal(active.left, 7);
      }
      mark(
        drive
          ? "DUAL DRIVE・連続上乗せ"
          : `プロローグ・${bonusTracks.prologueBonus.title}`,
        musicPlan(active).mode,
        lever,
      );
    }
    const entrance =
      !previous.verdict &&
      previous.mode === "rush" &&
      previous.hold?.story &&
      previous.hold.left === previous.hold.total;
    const begin =
      (!!previous.bonusNotice && !judging && !won) ||
      ["bonus", "double"].includes(previous.judge?.kind ?? "") ||
      !!previous.amountResult;
    const trackIntro =
      ["duo", "guitar"].includes(previous.lastClip) && previous.cue?.left === 3;
    if (keyAudio === "stEntry" && !upperReturn && startsSet(active)) {
      const names = {
        intro: "初回ST 20G",
        main: "前半ST 50G",
        st: "アンコールST 10G",
      };
      assert(active.phase);
      mark(
        names[active.phase],
        segment === "double" ? null : musicPlan(active).mode,
        lever,
      );
      assert.equal(
        await page.locator("#encoreStart").getAttribute("data-phase"),
        active.phase,
      );
    }
    if (entrance || (won && !upperReturn)) {
      const tone = entrance ? "silver" : key === "session" ? "cyan" : "rainbow";
      state.criticalFrom = lever;
      state.criticalUntil =
        reveal + flowerTime(tone) + reelFlashDuration / 1000 + 0.28;
      assert.equal(
        await page.locator(".light-guide").getAttribute("data-tone"),
        tone,
      );
      assert(!(await page.locator("#awardArt").isVisible()));
      await page.waitForFunction(
        () => document.querySelectorAll(".spinning").length === 3,
        null,
        { timeout: 10000 },
      );
      const light = await readGuide(
        page,
        reveal,
        tone,
        guides.length,
        sampleTimes,
      );
      guides.push(light);
      if (tone !== "rainbow")
        hit(
          "reveal",
          reveal,
          entrance ? light.release - light.time : undefined,
        );
      if (entrance) {
        await page.waitForSelector("#stStory:not([hidden])");
        assert.equal(
          await page.locator("#stStory").getAttribute("data-story"),
          previous.hold?.story,
        );
        await page.waitForSelector("#stStory img.ready");
      }
    }
    if (begin || trackIntro || keyAudio === "stEntry") {
      assert.equal(await page.locator(".spinning").count(), 3);
      assert.equal(await page.locator(".stops button:enabled").count(), 3);
      if (begin) {
        assert.equal(
          await page.locator("#bonusStart strong").textContent(),
          "BONUS START",
        );
        assert(!(await page.locator("#awardArt").isVisible()));
        if (keyAudio === "sirenHigh") {
          assert.equal(
            await page.locator("#bonusStart").getAttribute("data-kind"),
            "legend",
          );
        }
      } else if (trackIntro) {
        await page.waitForSelector(".lcd > .challenge-intro");
        const isDuo = previous.lastClip === "duo";
        assert.equal(
          await page.locator("main").getAttribute("data-music"),
          isDuo ? "songDuo" : "songGuitar",
        );
        assert(
          (await page.locator("#stage").textContent())?.includes(
            isDuo ? "彗星ユニゾン" : "群青リフレイン",
          ),
        );
      }
    }
    const duo =
      segment === "drive" &&
      active.mode === "bonus" &&
      active.bonusType === "legend"
        ? await duoPosition(page)
        : null;
    if (!won) await wait(pre);
    if (keyAudio === "sirenHigh") {
      const shot = await page
        .locator("#driveStage > video.ready")
        .evaluate((v: HTMLVideoElement) => ({
          src: new URL(v.currentSrc).pathname.split("/").at(-1),
          running: !v.paused && v.muted && v.readyState >= 2,
        }));
      assert.equal(shot.src, "legend.mp4");
      assert(shot.running, "DUAL DRIVE film stalled at the opening lever");
    }
    if (duo) {
      const second = await duoPosition(page);
      assert(
        second.frames > duo.frames && second.seconds !== duo.seconds,
        "DUAL BONUS still frame",
      );
      evidence.push({ kind: "duo", time: duo.time, start: duo, end: second });
      console.log(
        "DUAL BONUS",
        duo.src,
        duo.frames,
        "->",
        second.frames,
        "decoded frames",
      );
    }
    if (upperReturn) {
      await page.waitForFunction(
        () => document.querySelectorAll(".spinning").length === 3,
      );
      assert.equal(
        await page.locator(".light-guide,.frame[data-reveal]").count(),
        0,
      );
      assert.equal(
        await page.locator("#awardArt").getAttribute("data-kind"),
        "upper",
      );
      mark("和楽器セッション成功・ライブRUSH", "live", lever);
      assert.equal(keyAudio, "stEntry");
      assert(await page.locator(".wagakki-fanfare").isVisible());
      await wait(1420);
    } else if (won) {
      await page.waitForSelector("#awardArt:not([hidden])");
      const change = changes(!!opening)[key];
      assert.ok(change, key);
      if (key !== "legend")
        mark(...change, key === "session" ? guides.at(-1)!.end : reveal);
      assert.equal(
        await page.locator("#awardArt").getAttribute("data-award-clip"),
        key,
      );
      if (["legend", "judge"].includes(previous.verdict?.kind ?? ""))
        assert.equal(
          (await page.locator("#awardArt").innerText()).trim(),
          "ボーナス確定",
        );
      await wait(opening ? 3410 : 2150);
      if (opening)
        assert(
          await page.locator("#awardArt video.ready[src*=wagakki]").isVisible(),
        );
    }
    await page.waitForFunction(
      () =>
        document.querySelector<HTMLElement>("#lowerPanel")?.dataset.action ===
        "stop",
      null,
      { timeout: 5500 },
    );
    await wait(100);
    const running = await snapshot();
    const spin = running.spin;
    assert.ok(spin, "Expected running spin " + flag);
    const nav = spin.nav || [0, 1, 2];
    const meter = page.locator("#points");
    if (await meter.isVisible()) {
      const value = Math.min(displayedScene(running).points, 1000);
      const expected = value === 1000 ? "MAX" : value + "/1000 pt";
      assert.equal(await meter.innerText(), expected);
      assert.equal(await meter.locator("b").innerText(), expected);
      assert.equal(await meter.getAttribute("aria-valuenow"), String(value));
    }
    if (spin.nav) {
      assert.equal(await page.locator("#orderTrails:not(:empty)").count(), 0);
      assert.equal(await page.locator("#bonusOrder > span > svg").count(), 3);
      const digits = await page.locator("#bonusOrder > span").allTextContents();
      assert.deepEqual(
        digits,
        [0, 1, 2].map((i) => String(nav.indexOf(i) + 1)),
      );
      assert.equal(await page.locator("#bonusOrder .next").textContent(), "1");
    }
    assert.equal(await page.locator("#judge,#lanes,.lcd .combo").count(), 0);
    assert(
      !/GREAT|PERFECT|FAST|SLOW|MAX COMBO|CZ|前兆|STチャンス|上位|AT終了|AT継続|数字の順に叩いて/.test(
        await page.locator(".lcd").innerText(),
      ),
    );
    if (previous.mode === "extra" && active.mode === "extra" && !won) {
      assert.equal(
        await page
          .locator("#backdrop")
          .evaluate((e) => getComputedStyle(e).animationName),
        "wagakki-pair",
      );
    }
    await proof(page, opts.proof, 0, evidence);
    if (opts.ending) await closingBeat(page, opts.ending, 0, evidence);
    const storySound = storyCue(active);
    if (active.hold?.story) {
      const { left, total } = active.hold;
      assert(total);
      const frame = await page.locator("#stStory").evaluate((el) => ({
        step: el.getAttribute("data-step"),
        light: el.closest(".lcd")?.getAttribute("data-st-level"),
      }));
      const beat = total - left + 1;
      assert.equal(frame.step, left === 1 ? "final" : String(beat));
      assert.equal(frame.light, String(Math.min(beat, total - 1)));
      assert.equal(
        storySound,
        left === 1 ? "" : frame.light === "5" ? "hotCut" : "session",
      );
    }
    const lastBeat = finalLeverCue(active);
    const lastPicture = lastBeat ? await closingStill(page, active) : null;
    let storyEnd;
    let settled = 0;
    for (let i = 0; i < 3; i++) {
      const button =
        input === "panel"
          ? "#lowerPanel"
          : ".stops button:nth-child(" + (nav[i] + 1) + ")";
      settled = await tap(button, 0);
      hit("reelStop", settled);
      if (lastBeat && i === 0) {
        // Read the first accepted stop, even for right- or centre-first play.
        // Record the same mix as the game only if the cut actually appeared.
        const plan = lastShot(await snapshot(), false, false);
        const cut = await page.evaluate(
          () =>
            document.querySelector<HTMLElement>("#stStory > .st-last-cut")
              ?.dataset.cut,
        );
        assert.equal(cut, plan?.cut, "ST first-stop cut and sound disagree");
        storyEnd = {
          ...lastPicture,
          key: lastBeat,
          first: settled,
          cut: plan?.cut ?? "none",
          note: plan && cutSounds[plan.cut],
        };
      }
      if (i < 2) {
        if (active.amount) gain(await snapshot(), i + 2, settled);
        await proof(page, opts.proof, i + 1, evidence);
        if (opts.ending) await closingBeat(page, opts.ending, i + 1, evidence);
        await wait(opts.rests?.[i] ?? tick);
      }
    }

    const s = await snapshot();
    if (active.amount) gain(s, 4, settled);
    const oldMarks = previous.cue?.course?.marks,
      newMarks = s.cue?.course?.marks;
    const crossed =
      oldMarks && newMarks && newMarks.length === oldMarks.length + 1;
    const stopped = { ...spin, stopped: nav };
    const payout = payoutCue(s, stopped);
    const drive = driveAddition(active, s, stopped);
    const practice = practiceCue(s, previous.cue ?? undefined);
    const victory = victoryCue(s, stopped);
    if (victory) hit(victory, settled);
    const storyBeat = storySound
      ? entrance
        ? guides.at(-1)!.end
        : lever
      : null;
    draws.push({
      flag,
      scene: scene ?? null,
      role: spin.role,
      time: settled,
      pay: s.pay,
      last: s.lastRole,
      verdict: !!s.verdict,
      result: !!s.bonusResult,
      drive,
      boost: crossed ? newMarks.at(-1) : 0,
      lever,
      payout,
      practice,
      victory,
      storyBeat,
      storySound: storySound || undefined,
      storyEnd,
      common: spin.common,
      phase: active.phase,
      left: active.left,
      nav,
      motion: active.moviesMode,
    });
    if (opts.practiceArt) {
      assert.equal(practice, "excellent");
      const still = page.locator("#backdrop .practice-take[data-color=red]");
      await still.waitFor({ state: "visible", timeout: 1550 });
      const shot = await still.evaluate((section: HTMLElement) => ({
        player: section.dataset.player,
        pan: section.dataset.pan,
        cue: section.querySelector<HTMLElement>(".practice-reaction")?.dataset
          .cue,
        loaded: section.querySelector<HTMLImageElement>(
          ".practice-reaction > img",
        )?.complete,
        details: [...section.querySelectorAll("img")].map((i) => ({
          src: new URL(i.src).pathname,
          width: i.naturalWidth,
        })),
        portrait: getComputedStyle(section.querySelector(".practice-face")!)
          .backgroundImage,
        instrument: getComputedStyle(section).getPropertyValue("--take-photo"),
        face: getComputedStyle(section).getPropertyValue("--take-portrait"),
      }));
      assert.equal(shot.player, opts.practiceArt);
      {
        const drum = shot.player === "drum";
        assert.equal(shot.cue, drum ? "first" : "repeat");
        assert.equal(shot.loaded, true);
        assert(
          shot.details.some(
            (p) => p.width >= 1000 && p.src.endsWith("/assets/rehearsal.jpg"),
          ),
          JSON.stringify(shot),
        );
      }
      evidence.push({ kind: "practice-art", time: settled, ...shot });
    }
    if (opts.promise) await vow(page, s, settled, evidence);
    if (opts.ending === "last" || opts.resultShot) {
      if (opts.ending === "last") mark("終演・LIVE RESULT", null, settled);
      await liveResult(page, s, settled, evidence);
    }
    if (opts.score) {
      const score = page.locator("#driveScore");
      await score.waitFor({ state: "visible", timeout: 1100 });
      const closing = s.mode === "bonus";
      assert(s.legend);
      const total = closing ? s.legend.total : s.legend.value;
      const value = (await score
        .locator(".drive-figure")
        .textContent())!.replaceAll(",", "");
      assert.equal(Number(value), total);
      const extended = await score.evaluate((el) =>
        el.hasAttribute("data-extended"),
      );
      assert.equal(extended, s.legend.plus);
      const backdrop = await page.locator("#driveStage").evaluate((el) => ({
        loaded: [
          ...el.querySelectorAll<HTMLImageElement>(
            ".drive-lens img[data-ready]",
          ),
        ].map((img) => new URL(img.src).pathname.split("/").at(-1)),
        flare: el.hasAttribute("data-flare"),
      }));
      assert.deepEqual(backdrop.loaded, ["drive-duet.jpg", "drive-flare.jpg"]);
      assert.equal(backdrop.flare, closing || s.legend.value >= 300);
      evidence.push({
        kind: "drive",
        value: total,
        extended,
        closing,
        time: settled,
        ...backdrop,
      });
    }
    if (s.boostView === "stage" && previous.boostView === "second")
      hit("power", lever);
    const announced = await page.locator(".light-guide").count();
    assert.equal(announced, 0, "indication only after next lever");
    if (s.bonusResult) {
      mark("ボーナス終了", "result", settled);
      hit("result", settled);
      assert(await page.locator("#bonusResult").isVisible());
    }
    if (s.bonusNotice)
      assert(await page.locator("#awardArt[data-confirmed]").isVisible());
    if (s.resultNotice) {
      assert(
        await page
          .locator(s.resultNotice.won ? "#awardArt" : "#failure")
          .isVisible(),
      );
      assert(!(await page.locator("#suspense").isVisible()));
    }
    if (s.verdict?.won && !s.bonusResult && !s.bonusNotice && !s.resultNotice)
      assert(
        await page
          .locator("#suspense,#stStory[data-step=suspense]")
          .evaluateAll((items) =>
            items.some((el) => el.getClientRects().length),
          ),
      );
    console.log(
      flag,
      s.games,
      s.mode,
      s.left,
      s.cue?.course?.marks?.join(""),
      s.cue?.left,
      s.lastClip,
      s.pay,
      "guide",
      announced,
    );
    assert(!s.spin, "all stops finished");
    if (clip) assert.equal(s.lastClip, clip);
    if (clip === "duo" || clip === "guitar") {
      const n = clip === "duo" ? 8 : 16;
      assert.equal(
        await page.locator("#count").textContent(),
        n + " / " + n + " G",
      );
      assert.equal(
        await page.locator("main").getAttribute("data-music"),
        "chance",
      );
      assert.equal(
        await page
          .locator("#practiceRail span")
          .last()
          .getAttribute("data-color"),
        "white",
      );
      assert.equal(await page.locator(".lcd > video:visible").count(), 0);
      if (n === 16)
        assert.equal(await page.locator("#practicePrevious span").count(), 8);
    }
    if (await page.locator(".lcd > video").isVisible()) {
      assert.equal(await page.locator(".lcd > video").count(), 1);
      await page.waitForFunction(
        () =>
          document.querySelector<HTMLElement>("#lowerPanel")?.dataset.action !==
          "skip",
        null,
        { timeout: 14500 },
      );
    }
    await wait(end);
    if (opts.ending === "last") {
      // Let the ending breathe without tapping or hiding the result.
      assert.equal(evidence.at(-1)?.kind, "live-result");
      await wait(1570);
      const card = page.locator("#recap");
      assert(await card.locator("#tourStill img[data-ready]").isVisible());
      assert(await card.locator("#tourValue").isVisible());
      assert.deepEqual(await snapshot(), s, "The result must stay on screen");
    }
    return s;
  };
}
