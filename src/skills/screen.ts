import { isDailyPlace } from "../daily-stage.ts";
import { $, element } from "../dom.ts";
import { changeSeat } from "../engine/seat.ts";
import { isSetting } from "../engine/settings.ts";
import type { GameState, Setting } from "../engine/types.ts";
import { byId, isSkillId, skills, type SkillId } from "./catalog.ts";
import { iconDefs } from "./icons.ts";
import {
  buy,
  hasNewSkills,
  levelOf,
  markSkillsSeen,
  toggle,
  unlocked,
  usable,
  useFlag,
} from "./progress.ts";
import { layout, num, presentation } from "./view.ts";

interface Host {
  state: () => GameState;
  show: (html: string) => void;
  change: (s: GameState) => void;
  save: () => void;
  sync: () => boolean;
}
const calm = matchMedia("(prefers-reduced-motion:reduce)");
const markup = () => `<section id="skillScreen" aria-label="スキルツリー">
  <svg width="0" height="0" style="position:absolute" aria-hidden="true">${iconDefs()}</svg>
  <div class="bar">
    <svg class="wave" viewBox="0 0 32 26" width="30" height="26" stroke="currentColor" aria-hidden="true">
      <path stroke-width="3" d="M3 11v4M8 7v12M13 2.5v21M18 8.5v9M23 5v16M28 10v6"/>
    </svg>
    <h2>スキル</h2><small id="skillTally" aria-label="入手した数"></small>
    <p class="purse">所持メダル<b id="skillCoins"></b>枚</p>
  </div>
  <div class="tree" id="skillTree"><div class="floor" id="skillFloor"></div></div>
  <section class="sheet" id="skillSheet" aria-labelledby="sheet-title" inert>
    <div class="grip"></div>
    <button type="button" class="x" id="skillShut" aria-label="説明を閉じる">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>
    </button>
    <div id="skillDetail" aria-live="polite"></div>
  </section>
</section>`;

export function showSkillKey(s: GameState) {
  const key = $("skills");
  const locked = !unlocked(s);
  const ready = hasNewSkills(s);
  key.toggleAttribute("data-ready", ready);
  key.hidden = locked;
  key.setAttribute(
    "aria-label",
    ready ? "スキル（新しく取得できるスキルあり）" : "スキル",
  );
}
export function installSkills(host: Host) {
  let scroll = 0;
  $("skills").onclick = () => {
    if (host.sync() || !unlocked(host.state())) return;
    host.show(markup());
    const panel = $("panel");
    if (!panel.open || panel.dataset.page !== "skills") return;
    if (markSkillsSeen(host.state())) {
      showSkillKey(host.state());
      host.save();
    }
    const tree = $("skillTree"),
      floor = $("skillFloor"),
      sheet = $("skillSheet"),
      detail = $("skillDetail");
    const node = (id: SkillId) =>
      floor.querySelector<HTMLElement>(`[data-id="${id}"]`);
    let open: SkillId | null = null;
    let dialed: Setting | null = null;
    let geometry = layout(tree.clientWidth);
    function draw(fresh: SkillId | null = null) {
      const s = host.state();
      const view = presentation(s);
      sheet.classList.toggle("up", !!open);
      sheet.inert = !open;
      if (open) detail.innerHTML = view.sheetHtml(byId[open], dialed);
      floor.style.height =
        geometry.height + (open ? sheet.offsetHeight : 0) + "px";
      floor.innerHTML = view.treeHtml(geometry, { open, fresh });
      $("skillCoins").textContent = num(usable(s));
      $("skillTally").textContent =
        skills.filter((skill) => levelOf(s, skill.id)).length +
        "／" +
        skills.length;
    }
    function select(id: SkillId | null, fresh: SkillId | null = null) {
      const last = open;
      if (id !== last) sheet.scrollTop = 0;
      dialed = null;
      open = id;
      draw(fresh);
      if (!id) {
        if (last) node(last)?.focus({ preventScroll: true });
        return;
      }
      const room = tree.clientHeight - sheet.offsetHeight;
      const y = geometry.pos[id].y;
      const top = y - geometry.size / 2 - 18;
      if (
        y + geometry.size / 2 + 30 - tree.scrollTop > room ||
        top < tree.scrollTop
      )
        tree.scrollTo({
          top: Math.min(top, y + 6 - room / 2),
          behavior: calm.matches ? "instant" : "smooth",
        });
      const target =
        detail.querySelector<HTMLElement>("select, button:not(:disabled)") ??
        $("skillShut");
      target.focus({ preventScroll: true });
    }
    tree.onclick = (e) => {
      const id =
        e.target instanceof Element
          ? e.target.closest<HTMLElement>("[data-id]")?.dataset.id
          : null;
      select(id && isSkillId(id) && id !== open ? id : null);
    };
    detail.onchange = (e) => {
      if (
        open !== "stageMove" ||
        !(e.target instanceof HTMLSelectElement) ||
        host.sync()
      )
        return;
      const s = host.state();
      const place = e.target.value;
      if (
        !s.skills?.levels.stageMove ||
        !isDailyPlace(place) ||
        place === s.daily.place
      )
        return;
      s.skills.destination = place;
      host.save();
      draw();
      $("stageDestination").focus({ preventScroll: true });
    };
    detail.onclick = (e) => {
      const btn =
        e.target instanceof Element ? e.target.closest("button") : null;
      if (!btn || !open || host.sync()) return;
      const { jump, seat, do: action } = btn.dataset;
      if (jump && isSkillId(jump)) return select(jump);
      const picked = Number(seat);
      if (isSetting(picked)) {
        dialed = picked;
        draw();
        element(`[data-seat="${picked}"]`, detail).focus({
          preventScroll: true,
        });
        return;
      }
      const s = host.state();
      if (action === "move" || action === "setting") {
        if (action === "setting" && dialed === null) return;
        const next = changeSeat(s, dialed ?? undefined);
        if (next) host.change(next);
      } else if (action === "buy") buy(s, open);
      else if (action === "cancelStage" && open === "stageMove" && s.skills)
        delete s.skills.destination;
      else if (action === "toggle") toggle(s, open);
      else if (action === "use") useFlag(s, open);
      else return;
      host.save();
      select(open, action === "buy" ? open : null);
    };
    $("skillShut").onclick = () => select(null);
    const grip = element(".grip", sheet);
    let from: number | null = null;
    grip.onpointerdown = (e) => {
      from = e.clientY;
      grip.setPointerCapture(e.pointerId);
      sheet.style.transition = "none";
    };
    grip.onpointermove = (e) => {
      if (from !== null)
        sheet.style.transform = `translateY(${Math.max(0, e.clientY - from)}px)`;
    };
    grip.onpointerup = grip.onpointercancel = (e) => {
      if (from === null) return;
      const moved = e.clientY - from;
      from = null;
      sheet.style.transition = sheet.style.transform = "";
      if (moved > 60 || Math.abs(moved) < 4) select(null);
    };
    const resize = new ResizeObserver(() => {
      if (!tree.clientWidth) return;
      const ratio = tree.scrollTop / geometry.height;
      geometry = layout(tree.clientWidth);
      draw();
      tree.scrollTop = ratio * geometry.height;
    });
    resize.observe(tree);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !open) return;
      e.preventDefault();
      select(null);
    };
    panel.addEventListener("keydown", escape);
    tree.onscroll = () => {
      scroll = tree.scrollTop;
    };
    panel.addEventListener(
      "close",
      () => {
        resize.disconnect();
        panel.removeEventListener("keydown", escape);
      },
      { once: true },
    );
    draw();
    tree.scrollTop = scroll;
  };
}
