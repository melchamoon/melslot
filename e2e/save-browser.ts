import { openRecord, sealRecord } from "../src/save-codec.ts";

declare const TEST_PRODUCTION_PORT: string;
declare global {
  interface Window {
    testSave: Pick<Storage, "getItem" | "setItem">;
  }
}

// Installed only by the test harness. The game always sees the real encrypted
// localStorage entries, including in the portable production build.
window.testSave = {
  getItem(key) {
    const raw = localStorage.getItem(key);
    return raw === null ? null : openRecord(raw, "save", true);
  },
  setItem(key, raw) {
    const local =
      location.protocol !== "file:" && location.port !== TEST_PRODUCTION_PORT;
    localStorage.setItem(key, sealRecord(raw, "save", local));
  },
};
