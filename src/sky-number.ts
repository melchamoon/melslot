const skyPulseHz = 15;
export const skyPulsePeriodMs = 1000 / skyPulseHz;
export const skyPulseDurationMs = 500;
export const skyPulsePixels = 20;

export function sizeSkyNumber(target: HTMLElement, width: number) {
  target.style.setProperty("--sky-pulse-period", skyPulsePeriodMs + "ms");
  target.style.setProperty(
    "--sky-pulse-cycles",
    String((skyPulseDurationMs / 1000) * skyPulseHz),
  );
  target.style.setProperty("--sky-start-size", String(1 / width));
  target.style.setProperty("--sky-pulse-size", String(skyPulsePixels / width));
}

export function aimSkyNumber(number: HTMLElement, total: HTMLElement) {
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
