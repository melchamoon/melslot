import { readFile } from "node:fs/promises";

async function dataUrl(path: string, type: string) {
  return `data:${type};base64,${(await readFile(path)).toString("base64")}`;
}

// Fixed artwork, independent of the timing and audio of the recorded take.
function waveform() {
  // [bar index, peak height, spread]. Leave the middle low near the faces.
  const peaks: [number, number, number][] = [
    [8, 38, 3],
    [17, 68, 4],
    [28, 48, 2.5],
    [36, 60, 3],
    [48, 25, 3],
    [56, 17, 2],
    [65, 38, 2.5],
    [76, 58, 4],
    [86, 39, 2],
    [99, 70, 3.5],
    [109, 32, 2],
  ];
  let seed = 796;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  return Array.from({ length: 117 }, (_, index) => {
    const envelope = Math.max(
      ...peaks.map(
        ([center, height, spread]) =>
          height * Math.exp(-0.5 * ((index - center) / spread) ** 2),
      ),
    );
    const amplitude = index % 3 === 2 ? 1 : 0.24 + 0.52 * random();
    const height = 5 + envelope * amplitude + random() * 5;
    return `<i style="height:${height.toFixed(1)}px"></i>`;
  }).join("");
}

function headline(text: string, size: number, width: number) {
  const layer = (
    fill: string,
    stroke: string,
    weight: number,
    offset: number,
  ) =>
    `<text x="252" y="${size + offset}" font-size="${size}" text-anchor="middle"
      textLength="${width}" lengthAdjust="spacingAndGlyphs" fill="${fill}"
      stroke="${stroke}" stroke-width="${weight}" stroke-linejoin="round" paint-order="stroke fill">${text}</text>`;
  return (
    layer("#331800", "#331800", 9, 6) +
    layer("#b46100", "#673000", 7, 3) +
    layer("url(#gold)", "#fff4ac", 3, 0)
  );
}

export async function posterHtml() {
  const [drums, guitar, cabinet, dela, sans, serif, styles] = await Promise.all(
    [
      dataUrl("public/assets/cut-drum.jpg", "image/jpeg"),
      dataUrl("public/assets/cut-string.jpg", "image/jpeg"),
      dataUrl("tools/introduction/cabinet.jpg", "image/jpeg"),
      dataUrl("public/fonts/dela.woff2", "font/woff2"),
      dataUrl("public/fonts/noto-sans-jp.woff2", "font/woff2"),
      dataUrl("public/fonts/noto-serif-jp.woff2", "font/woff2"),
      readFile(new URL("./poster.css", import.meta.url), "utf8"),
    ],
  );
  return `<!doctype html><html lang="ja"><meta charset="utf-8">
    <style>
      @font-face { font-family: Dela; src: url(${dela}); }
      @font-face { font-family: "Melslot Sans"; src: url(${sans}); font-weight: 100 900; }
      @font-face { font-family: "Melslot Serif"; src: url(${serif}); font-weight: 200 900; }
      ${styles}
    </style>
    <main aria-label="スロットめるちゃも 新台入荷">
      <img class="drums" src="${drums}" alt="めるちゃも">
      <div class="light"></div>
      <img class="guitar" src="${guitar}" alt="ナギ">
      <div class="divider"></div>
      <div class="wave">${waveform()}</div>
      <div class="copy">音を、重ねろ。</div>
      <div class="banner"></div>
      <img class="cabinet" src="${cabinet}" alt="スロットめるちゃもの筐体">
      <svg class="headline first" height="170">
        <defs>
          <linearGradient id="gold" x1="44%" y1="0%" x2="56%" y2="100%">
            <stop offset="4%" stop-color="#aa6300"/>
            <stop offset="18%" stop-color="#ffcc1b"/>
            <stop offset="27%" stop-color="#fffbd3"/>
            <stop offset="32%" stop-color="white"/>
            <stop offset="36%" stop-color="#ffe865"/>
            <stop offset="48%" stop-color="#f5a700"/>
            <stop offset="50%" stop-color="#874002"/>
            <stop offset="53%" stop-color="#ffd023"/>
            <stop offset="67%" stop-color="#fffcc3"/>
            <stop offset="70%" stop-color="white"/>
            <stop offset="81%" stop-color="#f9be14"/>
            <stop offset="95%" stop-color="#ad6300"/>
          </linearGradient>
        </defs>
        ${headline("新台", 124, 259)}
      </svg>
      <svg class="headline second" height="170">${headline("入荷", 128, 278)}</svg>
      <div class="slot">スロット</div>
      <svg class="logo" height="108">
        <text x="252" y="86" text-anchor="middle" textLength="438" lengthAdjust="spacingAndGlyphs" fill="white">めるちゃも</text>
      </svg>
      <div class="subtitle">～ここから、セッション！～</div>
      <div class="footer">スマホ・PCのブラウザで遊べる！</div>
      <div class="gleam" style="left:41px;top:436px"></div>
      <div class="gleam" style="left:238px;top:523px"></div>
    </main></html>`;
}
