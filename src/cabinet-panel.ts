import { $, type Action } from "./dom.ts";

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

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !panel.matches("[open][data-page]")) return;
    event.preventDefault();
    panel.close();
  });
  panel.onclose = () => {
    if (panel.open) return;
    if (panel.hasAttribute("data-page")) $("menu").focus();
    afterClose();
  };

  return (title: string, html: string, page = false) => {
    if (!beforeOpen()) return;
    if (panel.open && panel.hasAttribute("data-page") !== page) panel.close();
    panel.toggleAttribute("data-page", page);
    $("content").innerHTML = '<h2 id="panelTitle">' + title + "</h2>" + html;
    if (page) {
      panel.show();
      panel.querySelector<HTMLButtonElement>(".close-button")?.focus();
    } else panel.showModal();
    panel.scrollTop = 0;
    afterOpen();
  };
}
