import { finaleGames } from "./engine/rules.ts";
import { $ } from "./dom.ts";
import type { GameState, Verdict } from "./engine/types.ts";
import { showAward } from "./award-view.ts";
import { showBonusResult } from "./bonus-result.ts";
import { cabinetReadout } from "./cabinet-readout.ts";
import { showFailure } from "./failure.ts";
import { showLeftFirst } from "./left-first.ts";
import { finalGifts } from "./gift-view.ts";
import { showFinaleStill, showing } from "./movie.ts";
import { showMedals } from "./payout-counter.ts";
import { showParody } from "./parody/view.ts";
import { displayedScene } from "./scene-view.ts";
import { setScene } from "./show.ts";
import { showPerformance } from "./session-performance.ts";
import { stageFilm } from "./stage-film.ts";
import { showSuspense } from "./suspense.ts";

export function renderPlayScreen(
  game: GameState,
  {
    auto,
    reveal,
    skipEffects,
    speed,
    panelOpen,
    liveVerdict,
    parodyDone,
  }: {
    auto: boolean;
    reveal: {
      active: boolean;
      turning: boolean;
      sevenLanded: boolean;
    };
    skipEffects: boolean;
    speed: number;
    panelOpen: boolean;
    liveVerdict?: Verdict;
    parodyDone: () => void;
  },
) {
  showLeftFirst(game);
  // An idle game moves nothing, so the picture waits as the last game left it.
  const s = game.spin?.idle ? { ...game, spin: null } : game;
  const gifts = finalGifts(s);
  const view = displayedScene(
    gifts ? { ...s, scene: { ...gifts.scene, readout: undefined } } : s,
  );
  if (gifts) view.points = gifts.points;
  for (const id of ["games", "at", "hits"] as const)
    $(id).textContent = view[id].toLocaleString();
  showMedals(s);
  cabinetReadout(view, s, reveal.turning);
  showFinaleStill(
    view.mode === "finale" && (!!s.spin || s.left < finaleGames),
    panelOpen || document.hidden,
  );

  const suspense = showSuspense(s, reveal.active, auto);
  const recap = setScene(view, reveal, s, {
    auto,
    suspense,
  });
  const movie = showing();
  const active = !reveal.active && !movie && !s.bonusResult && !recap;
  const fresh = active && !!liveVerdict && liveVerdict === s.spin?.verdict;
  showFailure(s, fresh, recap);
  const finalCut = showParody(s, reveal.active, parodyDone, skipEffects);
  showAward(s, active, fresh, finalCut);
  const bonusResult = !!s.bonusResult && s.resultBet;
  showBonusResult(s, s.resultBet && !movie);

  const filmCovered =
    movie ||
    !!s.parody ||
    suspense ||
    !!s.bonusNotice ||
    bonusResult ||
    !!s.resultNotice ||
    !!s.judge ||
    !!s.amount ||
    !!s.amountResult ||
    !!s.legend?.climb ||
    panelOpen ||
    recap ||
    skipEffects ||
    speed > 1;
  stageFilm(view, filmCovered);
  showPerformance(s, view, reveal.active);
  return fresh;
}
