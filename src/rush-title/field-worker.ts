import { distanceField } from "./field.ts";

// A glyph takes tens of milliseconds, so the cabinet keeps its own thread.
self.onmessage = ({ data }: MessageEvent<Uint8Array>) => {
  const field = distanceField(data);
  self.postMessage(field, { transfer: [field.buffer] });
};
