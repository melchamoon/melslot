import { distanceField } from "./field.ts";

// A glyph takes tens of milliseconds, so the cabinet keeps its own thread.
self.onmessage = ({ data }: MessageEvent<Parameters<typeof distanceField>>) => {
  const field = distanceField(...data);
  self.postMessage(field, {
    transfer: [field.near.buffer, field.far.buffer],
  });
};
