import { $ } from "./dom.ts";
import type { Dialog } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
import { asset } from "./files.ts";
import { cues } from "./dialogue.ts";
import { levels, unlock, speak, stopVoice } from "./audio.ts";
export function cast(s: GameState, sound: boolean, open: Dialog) {
  let speaker = "M";
  const enabled = sound && levels.voice > 0 && window.AudioContext;
  const buttons = [
    ["M", "めるちゃも", "story1"],
    ["N", "ナギ", "nagi1"],
  ]
    .map(
      ([id, name, image]) =>
        '<button data-artist="' +
        id +
        '"><img alt="" src="' +
        asset("assets/" + image + ".jpg") +
        '">' +
        name +
        "</button>",
    )
    .join("");
  open(
    "ボイスコレクション",
    '<div class="cast">' +
      buttons +
      '</div><p class="hint">' +
      (enabled
        ? "再生中のセリフをもう一度押すと停止します。"
        : "試聴するにはサウンドとボイスをオンにしてください。") +
      '</p><div id="voiceList"></div><p class="credits">音声合成　VOICEVOX Nemo</p>',
  );
  const list = $("voiceList");
  const tabs = [...document.querySelectorAll<HTMLElement>("[data-artist]")];
  let playing: HTMLButtonElement | null = null;
  function reset() {
    if (playing) playing.setAttribute("aria-pressed", "false");
    playing = null;
    stopVoice();
  }
  function toggle(btn: HTMLButtonElement, key: string) {
    const wasPlaying = playing === btn;
    reset();
    if (wasPlaying) return;
    unlock(sound, s);
    btn.setAttribute("aria-pressed", "true");
    playing = btn;
    const done = () => {
      if (playing === btn) {
        btn.setAttribute("aria-pressed", "false");
        playing = null;
      }
    };
    Promise.resolve(speak(key, done)).then((ok) => {
      if (!ok) done();
    });
  }
  function render() {
    reset();
    list.replaceChildren();
    for (const tab of tabs)
      tab.setAttribute("aria-pressed", String(tab.dataset.artist === speaker));
    for (const [key, [, , artist, text]] of Object.entries(cues)) {
      if (artist !== speaker || key.startsWith("chapter")) continue;
      const btn = document.createElement("button");
      btn.textContent = text;
      btn.dataset.voice = key;
      btn.setAttribute("aria-pressed", "false");
      btn.disabled = !enabled;
      btn.onclick = () => toggle(btn, key);
      list.append(btn);
    }
  }
  for (const tab of tabs)
    tab.onclick = () => {
      speaker = tab.dataset.artist ?? "M";
      render();
    };
  render();
}
