import { $, element, type Action, type PageBack } from "./dom.ts";

export function installCabinetPanel({
  beforeOpen,
  afterOpen,
  afterClose,
}: {
  beforeOpen: () => boolean;
  afterOpen: Action;
  afterClose: Action;
}) {
  const panel = $("panel");
  // The scenes behind stand still. Asking for an open dialog with :has() would
  // check the whole cabinet again after every change to it.
  // The close event comes a task late, so watch the attribute itself.
  new MutationObserver(() =>
    element("main").toggleAttribute("data-covered", panel.open),
  ).observe(panel, { attributeFilter: ["open"] });

  document.addEventListener("keydown", (event) => {
    if (
      event.defaultPrevented ||
      event.key !== "Escape" ||
      !panel.matches("[open][data-page]")
    )
      return;
    event.preventDefault();
    panel.close();
  });
  panel.onclose = () => {
    if (panel.open) return;
    if (panel.dataset.page === "menu") $("menu").focus();
    if (panel.dataset.page === "skills") $("skills").focus();
    if (panel.dataset.page === "data") $("data").focus();
    afterClose();
  };

  return (
    title: string,
    html: string,
    page?: "menu" | "data" | "skills",
    back?: PageBack,
  ) => {
    if (!beforeOpen()) return;
    if (panel.open && panel.hasAttribute("data-page") !== !!page) panel.close();
    if (page) panel.dataset.page = page;
    else panel.removeAttribute("data-page");
    $("content").innerHTML =
      (back
        ? '<button type="button" class="page-back" id="' +
          back.id +
          '" aria-label="遊技データに戻る">‹ 戻る</button>'
        : "") +
      '<h2 id="panelTitle">' +
      title +
      "</h2>" +
      (page === "data" ? '<div class="page-body">' + html + "</div>" : html);
    if (back) $(back.id).onclick = back.action;
    if (page) {
      panel.show();
      $(back?.id ?? "ok").focus();
    } else panel.showModal();
    panel.scrollTop = 0;
    afterOpen();
  };
}
