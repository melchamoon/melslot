import "./styles/award-games.css";

export function awardGames(title: HTMLElement, finish: "digit" | "face") {
  const label = document.createElement("span");
  label.className = "award-games";
  label.hidden = true;
  title.after(label);
  let previous: number | undefined;
  return (left: number | undefined, motion: boolean) => {
    if (left === previous && !(left === 0 && motion)) return;
    const animate = previous != null && motion;
    previous = left;
    label.hidden = left == null;
    label.replaceChildren();
    if (left == null) return;
    label.toggleAttribute("data-final", left === 1);
    label.toggleAttribute("data-extra", left === 0);
    const digit = document.createElement("b");
    digit.textContent = left ? String(left) : "EXTRA";
    if (left) {
      digit.dataset[finish] = String(left);
      label.append("LAST ", digit, "G");
    } else label.append(digit);
    if (animate)
      digit.animate(
        [
          { transform: "none", filter: "brightness(1)" },
          {
            transform: "translateY(-12%) scale(1.18)",
            filter: "brightness(1.6)",
          },
          { transform: "none", filter: "brightness(1)" },
        ],
        { duration: 280, easing: "ease-out" },
      );
  };
}
