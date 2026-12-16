export function rewardDigits(
  parts: readonly string[],
  attribute: "digit" | "figure",
) {
  return parts.map((part, i) => {
    const digit = document.createElement("span");
    digit.dataset[attribute] = digit.textContent = part;
    digit.setAttribute("aria-hidden", "true");
    digit.style.setProperty("--step", String(i));
    return digit;
  });
}
