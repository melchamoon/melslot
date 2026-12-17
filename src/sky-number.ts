import { awardAmountTier } from "./engine/award-amount.ts";

const awardWidths = { small: "60cqw", medium: "70cqw", large: "80cqw" };

export function sizeAward(target: HTMLElement, amount: number) {
  const length = String(amount).length;
  target.style.setProperty("--award-length", String(length));
  target.style.setProperty(
    "--award-width",
    awardWidths[awardAmountTier(amount)],
  );
}

export function aimSkyNumber(number: HTMLElement, total: Element) {
  const from = number.getBoundingClientRect();
  const to = total.getBoundingClientRect();
  number.style.setProperty("--flight-from", getComputedStyle(number).transform);
  number.style.setProperty(
    "--flight-x",
    to.x + (to.width - from.width) / 2 - from.x + "px",
  );
  number.style.setProperty(
    "--flight-y",
    to.y + (to.height - from.height) / 2 - from.y + "px",
  );
}
