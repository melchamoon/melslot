export function sizeSkyNumber(target: HTMLElement, width: number) {
  target.style.setProperty("--sky-start-size", String(1 / width));
  target.style.setProperty("--sky-pulse-size", String(20 / width));
}

export function aimSkyNumber(
  number: HTMLElement,
  stage: HTMLElement,
  total: HTMLElement,
) {
  const from = stage.getBoundingClientRect();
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
