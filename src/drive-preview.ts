import type { Action } from "./dom.ts";

interface Preview {
  openTrial: () => Action;
  previewSample: (key: "sirenHigh") => Action;
}

// Both the gallery and the debug player wait for the new song. Anchor the
// siren to the first playable frame, never to the click or a later resume.
export function drivePreview(audio: Preview) {
  const close = audio.openTrial();
  let cancel: Action | undefined;
  return {
    original: false,
    track: "driveBonus" as const,
    rate: 1,
    watch(player: EventTarget) {
      const start = () => {
        cancel = audio.previewSample("sirenHigh");
      };
      player.addEventListener("playing", start, { once: true });
      cancel = () => player.removeEventListener("playing", start);
    },
    dispose() {
      cancel?.();
      close();
    },
  };
}
