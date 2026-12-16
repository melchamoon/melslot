import type { Page } from "@playwright/test";

declare global {
  interface Window {
    introductionAudio?: MediaStreamAudioDestinationNode;
    introductionRecorder: { recorder: MediaRecorder; data: Promise<Blob> };
  }
}

export function tapAudio() {
  // Capture the game's post-mix sound in this page only. Keep the browser
  // silent by routing its final connection to a MediaStream destination.
  const connect: typeof AudioNode.prototype.connect = Reflect.get(
    AudioNode.prototype,
    "connect",
  );
  AudioNode.prototype.connect = new Proxy(connect, {
    apply(target, node: AudioNode, args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode) {
        const context = node.context;
        if (context instanceof AudioContext) {
          window.introductionAudio ??= context.createMediaStreamDestination();
          args[0] = window.introductionAudio;
        }
      }
      return Reflect.apply(target, node, args);
    },
  });
}

export function startAudio(page: Page) {
  return page.evaluate(() => {
    const destination = window.introductionAudio;
    if (!destination || destination.context.state !== "running")
      throw Error("Game audio did not start");
    const recorder = new MediaRecorder(destination.stream, {
      mimeType: "audio/webm;codecs=opus",
      audioBitsPerSecond: 192000,
    });
    const data = new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = () => resolve(new Blob(chunks));
      recorder.onerror = () => reject(Error("Audio recording failed"));
    });
    window.introductionRecorder = { recorder, data };
    recorder.start();
    return performance.timeOrigin + performance.now();
  });
}

export async function readAudio(page: Page) {
  const bytes = await page.evaluate(async () => {
    const { recorder, data } = window.introductionRecorder;
    recorder.stop();
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string")
          resolve(reader.result.split(",")[1]);
        else reject(Error("Could not read recorded audio"));
      };
      reader.onerror = () => reject(reader.error);
      void data.then((blob) => reader.readAsDataURL(blob), reject);
    });
  });
  return Buffer.from(bytes, "base64");
}
