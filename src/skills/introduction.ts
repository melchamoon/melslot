import { $ } from "../dom.ts";
import type { GameState } from "../engine/types.ts";
import { byId } from "./catalog.ts";
import { iconDefs } from "./icons.ts";
import { levelOf, progress, unlockGames } from "./progress.ts";
import { tile } from "./tile.ts";

export function introduceSkills(
  s: GameState,
  dialog: (title: string, body: string) => void,
  save: () => void,
) {
  // Saves from before the skill tree may have passed 200G already.
  if (
    s.games < unlockGames ||
    s.skills?.introduced ||
    s.spin ||
    $("panel").open ||
    $("cabinet").inert ||
    document.hidden
  )
    return;
  progress(s).introduced = true;
  save();
  const first = byId.waitCut;
  if (levelOf(s, first.id)) return;
  dialog(
    "スキル解放！",
    `<div id="skillIntro">
    <svg width="0" height="0" style="position:absolute" aria-hidden="true">${iconDefs()}</svg>
    <div class="intro-ticket">
      ${tile(first, "lit")}
      <div><b>${first.name} Lv.1</b><span>今すぐ無料で取得できます</span></div>
    </div>
    <p>累計${unlockGames}G達成！<br>筐体左上の <strong>☆</strong> からスキルを選べます。</p>
    <p>「${first.name} Lv.1」を取ると、リールの待ち時間が4.1秒から${first.levels[0].note}に短くなります。</p>
    <div class="actions">
      <button type="button" id="skillLater">あとで</button>
      <button type="button" id="skillOpen">スキルを見る</button>
    </div>
  </div>`,
  );
  $("skillLater").onclick = () => $("panel").close();
  $("skillOpen").onclick = () => {
    // Both views share the dialog. Drain its old close event before attaching
    // the tree’s Escape handler and resize observer.
    $("panel").addEventListener("close", () => $("skills").click(), {
      once: true,
    });
    $("panel").close();
  };
  $("skillOpen").focus({ preventScroll: true });
}
