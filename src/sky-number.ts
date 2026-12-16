export function sizeAward(target: HTMLElement, amount: number, length: number) {
  const width = amount < 100 ? 220 : amount < 300 ? 260 : 300;
  target.style.setProperty("--award-width", width + "px");
  target.style.setProperty("--award-width-ratio", String(width / 300));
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
