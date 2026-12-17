import "./styles/wagakki-award.css";

// Thirteen specks drift up each edge of the festival card, beside the
// players and well away from the moon, faces and joined hands.
function wagakkiGlow() {
  const glow = document.createElement("section");
  glow.className = "wagakki-glow";
  glow.setAttribute("aria-hidden", "true");
  for (let j = 0; j < 26; j++) {
    const speck = document.createElement("i");
    speck.style.left = (j % 2 ? 84 : 1) + ((j * 7) % 15) + "%";
    speck.style.top = 25 + ((j * 23) % 73) + "%";
    speck.style.width = speck.style.height = 0.52 + (j % 4) * 0.19 + "cqw";
    speck.style.animationDelay = -((j * 0.73) % 4) + "s";
    glow.append(speck);
  }
  return glow;
}

export const isWagakkiAward = (kind: string) =>
  kind === "extra" || kind === "upper";

// Entry and success share one line: the session name, then the result.
// The pseudo-element copies of each word are hidden from assistive tech.
export function playWagakkiAward(
  award: HTMLElement,
  band: HTMLElement,
  name: HTMLElement,
  result: HTMLElement,
) {
  band.append(name, result);
  name.dataset.role = "name";
  result.dataset.role = "result";
  for (const word of [name, result]) word.dataset.text = word.textContent;
  const glow = wagakkiGlow();
  award.insertBefore(glow, band);
  return () => {
    glow.remove();
    for (const word of [name, result]) {
      delete word.dataset.role;
      delete word.dataset.text;
    }
  };
}
