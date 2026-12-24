import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";

// The navigation shows the very symbols on the reels, with a white rim that
// keeps them readable over the bonus pictures.
const size = { width: 560, height: 315, symbol: 528, rim: 9 };
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  for (const seven of ["red", "blue"]) {
    const reel = "public/assets/reels/7-" + seven + ".png";
    const url = await page.evaluate(
      async ({ src, width, height, symbol, rim }) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const tall = (symbol * image.height) / image.width;
        function layer() {
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          return { canvas, pen: canvas.getContext("2d")! };
        }
        const left = (width - symbol) / 2;
        const top = (height - tall) / 2;
        const white = layer();
        white.pen.drawImage(image, left, top, symbol, tall);
        white.pen.globalCompositeOperation = "source-in";
        white.pen.fillStyle = "#fff";
        white.pen.fillRect(0, 0, width, height);
        const { canvas, pen } = layer();
        for (let i = 0; i < 48; i++) {
          const turn = (i / 48) * 2 * Math.PI;
          pen.drawImage(
            white.canvas,
            Math.cos(turn) * rim,
            Math.sin(turn) * rim,
          );
        }
        pen.drawImage(image, left, top, symbol, tall);
        return canvas.toDataURL("image/webp", 0.86);
      },
      {
        ...size,
        src: "data:image/png;base64," + readFileSync(reel).toString("base64"),
      },
    );
    writeFileSync(
      "public/assets/aim-" + seven + ".webp",
      Buffer.from(url.slice(url.indexOf(",") + 1), "base64"),
    );
  }
} finally {
  await browser.close();
}
