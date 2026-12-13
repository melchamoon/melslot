import { $, element } from "./dom.ts";

export function displayMenu() {
  return document.fullscreenEnabled
    ? '<button id="fullscreen"></button><p class="hint" role="status" id="screenStatus" hidden></p>'
    : "";
}
function labelFullscreen() {
  const button = document.getElementById("fullscreen");
  if (button)
    button.textContent = document.fullscreenElement
      ? "全画面表示を終了"
      : "全画面で遊ぶ";
}
document.addEventListener("fullscreenchange", labelFullscreen);

export function bindDisplayMenu() {
  if (document.fullscreenEnabled) {
    const button = element(HTMLButtonElement, "#fullscreen");
    labelFullscreen();
    button.onclick = () => {
      button.disabled = true;
      const pending = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen();
      pending
        .then(() => {
          if (button.isConnected) $("panel").close();
        })
        .catch(() => {
          if (!button.isConnected) return;
          $("screenStatus").hidden = false;
          $("screenStatus").textContent = "全画面に切り替えられませんでした。";
        })
        .finally(() => {
          button.disabled = false;
        });
    };
  }
}
