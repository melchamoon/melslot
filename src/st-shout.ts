import "./styles/st-shout.css";

function width(char: string, index: number) {
  if (char === "、") return 0.68;
  if (char === "！") return 0.52;
  return index === 0 || "込決響二人今音最".includes(char) ? 1.25 : 0.91;
}

// Fit each call to the same 960 × 540 plate, keeping the emphatic beats
// larger even for the longer duet and announced V lines.
export function shout(line: string) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 960 540");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", line);
  svg.innerHTML = `<g transform="rotate(-4 480 397)">
    <g class="shout-swipe">
      <path d="M46 465L843 432 925 442 713 464 91 481 174 468Z"/>
      <path d="M70 481L887 445 766 462 274 483Z"/>
    </g>
  </g>`;
  const group = svg.querySelector("g")!;
  const chars = Array.from(line);
  const widths = chars.map(width);
  const total = widths.reduce((a, b) => a + b, 0);
  const unit = Math.min(154, 780 / total);
  let x = (960 - unit * total) / 2;
  chars.forEach((char, i) => {
    const advance = unit * widths[i];
    const size =
      char === "！"
        ? unit * 1.22
        : char === "、"
          ? unit * 0.86
          : Math.min(178, advance * 1.07);
    // The horizontal comma occupies the left half of its full-width cell.
    const center = x + advance / 2 + (char === "、" ? size * 0.26 : 0);
    const angle = char === "！" ? 13 : i % 2 ? 3 : -7;
    const beat = document.createElementNS(svg.namespaceURI, "g");
    beat.setAttribute(
      "transform",
      `translate(${center} ${444 - (i % 2) * 6}) rotate(${angle})`,
    );
    beat.innerHTML = `<g class="shout-beat" style="animation-delay:${char === "！" ? 112 : i * 9}ms">
      <use href="#shout-${i}" y="6" aria-hidden="true"/>
      <text id="shout-${i}" font-size="${size}"></text>
    </g>`;
    beat.querySelector("text")!.textContent = char;
    group.append(beat);
    x += advance;
  });
  return svg;
}
