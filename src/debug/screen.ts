import { $, element } from "../dom.ts";
import { remembered } from "./selection.ts";
// Display policy belongs to the current device and tab. A save imported
// from another device must never enable a wake lock.
let enabled = false;
let token: WakeLockSentinel | null = null;
let requested = false;
let generation = 0;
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
  showNote("");
  navigator.wakeLock
    .request("screen")
    .then((lock) => {
      if (!requested || version !== generation) {
        void release(lock);
        return;
      }
      if (lock.released) {
        showNote(unavailable);
        return;
      }
      token = lock;
      lock.addEventListener(
        "release",
        () => {
          if (token === lock) {
            token = null;
            showNote(unavailable);
          }
        },
        { once: true },
      );
    })
    .catch(() => {
      if (requested && version === generation) showNote(unavailable);
    });
}

const hint = "このタブのみ有効です。オートを止めると通常の消灯設定に戻ります。";
function showNote(text: string) {
  $("deviceInfo").textContent = text || hint;
}
export function setupScreen(active: () => boolean) {
  if (!navigator.wakeLock) return;
  $("wakeOption").hidden = false;
  const checkbox = element(HTMLInputElement, "#keepAwake");
  const last = remembered("screen", () => ({ awake: String(enabled) }));
  enabled = checkbox.checked = last.awake === "true";
  showNote("");
  checkbox.onchange = () => {
    enabled = checkbox.checked;
    showNote("");
    keepScreen(active());
  };
}
