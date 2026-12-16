export function sizeAward(target: HTMLElement, length: number) {
  target.style.setProperty("--award-length", String(length));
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
