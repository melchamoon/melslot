import { $, element } from "../dom.ts";
import { remembered } from "./selection.ts";
import { closeSheet, setupSheets } from "./sheet.ts";
import { markup, type TabId, tabs, toggle } from "./view.ts";

export function drawer(change: (from: TabId, to: TabId) => void) {
  const main = element("main");
  const panel = document.createElement("aside");
  panel.id = "debugPanel";
  panel.setAttribute("aria-labelledby", "debugTitle");
  panel.innerHTML = markup();
  const shade = document.createElement("div");
  shade.id = "debugShade";
  shade.hidden = true;
  $("cabinet").after(shade, panel);
  $("data").insertAdjacentHTML("afterend", toggle);
  $("stamp").insertAdjacentHTML("afterend", '<div id="queued"></div>');
  const opener = $("debugToggle");
  // Allow a panel and its gutters on the right without moving the cabinet.
  const inDrawer = () => {
    const edge = parseFloat(getComputedStyle(document.body).paddingRight);
    const right = document.documentElement.clientWidth - edge;
    return right - main.getBoundingClientRect().right < 288;
  };
  let compact = inDrawer();
  document.body.classList.add("local-cabinet");
  setupSheets(panel);
  const buttons = tabs.map(([id]) => $("tab-" + id));
  const last = remembered("tab", () => ({ id: tabs[active][0] }));
  let active = Math.max(
    0,
    tabs.findIndex(([id]) => id === last.id),
  );
  function select(index: number) {
    // The focus belongs to the pressed tab, not to a tile about to be hidden.
    closeSheet({ refocus: false });
    const from = tabs[active][0];
    active = index;
    for (const [i, button] of buttons.entries()) {
      button.setAttribute("aria-selected", String(i === active));
      button.tabIndex = i === active ? 0 : -1;
      $("debug-" + tabs[i][0]).hidden = i !== active;
    }
    change(from, tabs[active][0]);
  }
  for (const [index, button] of buttons.entries()) {
    button.onclick = () => select(index);
    button.onkeydown = (event) => {
      const size = buttons.length;
      const next: Record<string, number> = {
        ArrowUp: (index + size - 1) % size,
        ArrowDown: (index + 1) % size,
        Home: 0,
        End: size - 1,
      };
      if (!Object.hasOwn(next, event.key)) return;
      event.preventDefault();
      select(next[event.key]);
      buttons[active].focus();
    };
  }
  for (const [i, button] of buttons.entries()) {
    button.setAttribute("aria-selected", String(i === active));
    button.tabIndex = i === active ? 0 : -1;
    $("debug-" + tabs[i][0]).hidden = i !== active;
  }

  function show(open: boolean) {
    const small = compact;
    document.body.classList.toggle("compact-debug", small);
    const modal = small && open;
    const wasOpen = main.inert;
    main.inert = modal;
    panel.hidden = small && !open;
    shade.hidden = !modal;
    opener.setAttribute("aria-expanded", String(modal));
    if (modal) {
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      buttons[active].focus({ preventScroll: true });
    } else {
      panel.removeAttribute("role");
      panel.removeAttribute("aria-modal");
      if (small && (wasOpen || panel.contains(document.activeElement)))
        $("lowerPanel").focus({ preventScroll: true });
    }
  }
  const close = () => show(false);
  opener.onclick = () => show(true);
  $("debugClose").onclick = shade.onclick = close;
  const layout = new ResizeObserver(() => {
    const next = inDrawer();
    if (compact === next) return;
    compact = next;
    close();
  });
  layout.observe(main);
  layout.observe(document.body);
  close();
  function handlesKeys(event: KeyboardEvent) {
    if (main.inert && event.key === "Escape") {
      event.preventDefault();
      close();
      return true;
    }
    return (
      main.inert ||
      (event.target instanceof Node &&
        (panel.contains(event.target) || event.target === opener))
    );
  }
  return { close, handlesKeys };
}
