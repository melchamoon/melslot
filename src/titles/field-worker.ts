import { glyphField } from "./field.ts";

// A glyph takes tens of milliseconds, so the cabinet keeps its own thread.
self.onmessage = ({ data }: MessageEvent<Parameters<typeof glyphField>>) => {
  const field = glyphField(...data);
  self.postMessage(field, {
    transfer: [field.near.buffer, field.far.buffer],
  });
};
