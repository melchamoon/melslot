// No gameplay RNG. A short, one-shot scatter leaves both faces clear.
export function playSessionGold(award: HTMLElement) {
  const gold = document.createElement("section");
  gold.className = "session-gold";
  gold.setAttribute("aria-hidden", "true");
  for (let j = 0; j < 40; j++) {
    const dot = document.createElement("i");
    const right = j % 2 === 1;
    const t = (j * 0.61803) % 1;
    dot.style.width = 0.45 + 1.1 * t + "cqw";
    dot.style.left = (right ? 65 + t * 31 : 35 - t * 31) + "%";
    dot.style.top = 58 + ((j * 17) % 39) + "%";
    dot.style.setProperty("--drift-x", (right ? 1 : -1) * (1 + 7 * t) + "cqw");
    dot.style.setProperty("--rise-y", -(10 + (j % 6) * 4) + "cqw");
    dot.style.animationDelay = ((j * 43) % 280) + "ms";
    dot.style.animationDuration = 760 + t * 650 + "ms";
    gold.append(dot);
  }
  let falling = gold.childElementCount;
  gold.onanimationend = () => {
    if (!--falling) gold.remove();
  };
  award.append(gold);
}
