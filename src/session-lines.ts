// Three loose strings flow under the players' hands. On the Japanese
// stage, a dry edge and a taper replace the electric lines.
const strings = [
  "M-28 432 C130 301 242 510 446 461 S790 258 1032 392",
  "M-28 448 C164 321 222 516 440 470 S784 294 1032 400",
  "M-28 451 C164 361 237 529 445 478 S788 317 1032 414",
];
const brush = [
  "M-18 399 Q69 374 210 376 L146 381 Q225 372 311 375 L290 378",
  "Q531 342 744 331 L700 337 L989 313 L940 324 L1030 320 L979 331",
  "L1010 331 L992 340 L1029 341 Q822 380 926 370 L1033 358 L982 377",
  "L1026 372 L973 392 L1025 380 L1008 413 Q830 417 703 455 L734 455",
  "Q461 484 250 471 L305 472 Q115 476 -16 490 L-16 467 L46 452 L-16 462Z",
  "M-20 385 Q304 357 466 356 Q242 353 -20 377Z",
  "M704 333 Q861 307 926 309 Q908 300 704 333Z",
  "M132 493 Q264 474 336 483 Q228 477 132 493Z",
];
export function sessionLines(paper: boolean) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 1000 562.5");
  svg.setAttribute("class", paper ? "session-brush" : "session-strings");
  for (const curve of paper ? [brush.join(" ")] : strings) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", curve);
    path.setAttribute("pathLength", "1");
    svg.append(path);
  }
  return svg;
}
