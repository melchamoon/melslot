import { $, element } from "./dom.ts";

// Display policy belongs to the current device and tab. A save imported
// from another device must never enable a wake lock or fullscreen.
let enabled = false;
let token: WakeLockSentinel | null = null;
let requested = false;
let generation = 0;
let note = "";
const unavailable =
  "画面の点灯を維持できませんでした。端末の省電力設定などを確認してください。";

async function release(lock: WakeLockSentinel) {
  if (!lock.released) await lock.release().catch(() => {});
}
export function keepScreen(auto: boolean) {
  const active = auto && enabled && !!navigator.wakeLock;
  if (active === requested) return;
  requested = active;
  const version = ++generation;
  if (!active) {
    const previous = token;
    token = null;
    if (previous) void release(previous);
    return;
  }
  note = "";
  navigator.wakeLock
    .request("screen")
    .then((lock) => {
      if (!requested || version !== generation) {
        void release(lock);
        return;
      }
      if (lock.released) {
        note = unavailable;
        return;
      }
      token = lock;
      lock.addEventListener(
        "release",
        () => {
          if (token === lock) {
            token = null;
            note = unavailable;
          }
        },
        { once: true },
      );
    })
    .catch(() => {
      if (requested && version === generation) note = unavailable;
    });
}

export function displayMenu() {
  return (
    (document.fullscreenEnabled
      ? '<button id="fullscreen"></button><p class="hint" role="status" id="screenStatus" hidden></p>'
      : "") +
    (navigator.wakeLock
      ? '<label class="switch">オート中の画面消灯を防ぐ<input id="keepAwake" type="checkbox"></label><p class="hint" id="deviceInfo"></p>'
      : "")
  );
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
  if (navigator.wakeLock) {
    const checkbox = element(HTMLInputElement, "#keepAwake");
    checkbox.checked = enabled;
    const hint =
      "このタブのみ有効です。オートを止めるか画面を離れると、通常の消灯設定に戻ります。";
    $("deviceInfo").textContent = note || hint;
    checkbox.onchange = () => {
      enabled = checkbox.checked;
      note = "";
      $("deviceInfo").textContent = hint;
    };
  }
}
