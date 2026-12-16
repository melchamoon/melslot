import { graphInterval, medalDifference } from "./engine/medals.ts";
import { $ } from "./dom.ts";
import type { GameState } from "./engine/types.ts";
const show = (n: number) => n.toLocaleString("ja-JP");
const amount = (v: number) => (v > 0 ? "+" : "") + show(v) + " 枚";
// A point every ten games, plus a live point for a partial interval or
// wagered game. Gathering a loan doesn't move the line.
export function pointsAt(s: GameState) {
  const base = Math.floor(s.games / graphInterval) * graphInterval;
  const current = medalDifference(s);
  const series: { value: number; games: number; pending?: boolean }[] =
    s.graph.map((value, index) => ({
      value,
      games: Math.max(0, base - graphInterval * (s.graph.length - 1 - index)),
    }));
  if (
    s.games % graphInterval ||
    s.spin ||
    s.bet ||
    series.at(-1)?.value !== current
  )
    series.push({
      value: current,
      games: s.games,
      pending: !!(s.spin || s.bet),
    });
  return series;
}
export function trend(s: GameState) {
  const series = pointsAt(s);
  const max = Math.max(10, ...series.map((v) => v.value)),
    min = Math.min(-10, ...series.map((v) => v.value));
  const end = series.length - 1;
  const x = (i: number) => 10 + (300 * i) / Math.max(1, end);
  const y = (v: number) => 10 + (96 * (max - v)) / (max - min);
  const line = series.map(({ value }, i) => x(i) + "," + y(value)).join(" ");
  const html =
    '<section class="chart"><div><span id="plotTime"></span><b id="plotAmount"></b></div>' +
    '<svg id="trend" viewBox="0 0 320 116" aria-label="差枚の推移" ' +
    (end
      ? 'role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="' +
        end +
        '"'
      : 'role="img"') +
    ">" +
    '<defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#39fae5" stop-opacity=".4"/>' +
    '<stop offset="1" stop-color="#39fae5" stop-opacity="0"/></linearGradient></defs>' +
    '<path d="M10 ' +
    y(0) +
    ' H310" stroke="#ada5c7" stroke-dasharray="4 5" stroke-width="1"/>' +
    '<polygon points="10,115 ' +
    line +
    " " +
    x(end) +
    ',115" fill="url(#fill)" stroke="none"/>' +
    '<polyline points="' +
    line +
    '" stroke="#48ffdb"/>' +
    '<path id="hair" d="M0 3 V113" stroke="#fff7" stroke-width="1"/><circle id="dot" r="4" fill="#fff" stroke="#00cba5" stroke-width="1.5"/></svg>' +
    "<div><small>" +
    show(series[0].games) +
    " G</small><small>" +
    (end ? "なぞって差枚を確認" : "10Gごとに記録") +
    "</small><small>" +
    show(s.games) +
    " G</small></div></section>";
  function wire() {
    const svg = $("trend");
    let cursor = 0;
    function select(index: number) {
      cursor = Math.max(0, Math.min(index, end));
      const { value, games, pending } = series[cursor];
      const when = show(games) + " G" + (pending ? " 投入中" : "");
      $("plotTime").textContent = when + "　差枚";
      $("plotAmount").textContent = amount(value);
      $("hair").setAttribute("transform", "translate(" + x(cursor) + " 0)");
      $("dot").setAttribute("cx", String(x(cursor)));
      $("dot").setAttribute("cy", String(y(value)));
      if (!end) return;
      svg.setAttribute("aria-valuenow", String(cursor));
      svg.setAttribute("aria-valuetext", when + " 差枚 " + amount(value));
    }
    select(end);
    if (!end) return;
    const drag = (e: PointerEvent) => {
      const rect = svg.getBoundingClientRect();
      select(
        Math.round(
          ((((e.clientX - rect.left) / rect.width) * 320 - 10) * end) / 300,
        ),
      );
    };
    svg.onpointerdown = (e) => {
      if (!e.isPrimary) return;
      svg.setPointerCapture(e.pointerId);
      drag(e);
    };
    svg.onpointermove = (e) => {
      if (svg.hasPointerCapture(e.pointerId)) drag(e);
    };
    svg.onkeydown = (e) => {
      const positions: Record<string, number> = {
        ArrowLeft: cursor - 1,
        ArrowDown: cursor - 1,
        ArrowRight: cursor + 1,
        ArrowUp: cursor + 1,
        Home: 0,
        End: end,
      };
      if (Object.hasOwn(positions, e.key)) {
        e.preventDefault();
        select(positions[e.key]);
      }
    };
  }
  return { html, wire };
}
