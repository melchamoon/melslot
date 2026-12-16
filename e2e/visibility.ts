import type { Page } from "@playwright/test";

export function visibility(
  page: Page,
  hidden: boolean | boolean[],
  clickBefore?: string,
) {
  return page.evaluate(
    ({ states, trigger }) => {
      if (trigger) document.querySelector<HTMLButtonElement>(trigger)!.click();
      for (const value of states) {
        Object.defineProperty(document, "hidden", {
          configurable: true,
          value,
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }
    },
    { states: [hidden].flat(), trigger: clickBefore },
  );
}
