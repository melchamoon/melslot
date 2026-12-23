import assert from "node:assert/strict";
import { test } from "node:test";
import { cameraPath, enlargement } from "../src/daily-camera.ts";
import { pictures } from "../src/outing.ts";

const arts = Object.values(pictures).flatMap((list) => list.map(([id]) => id));

void test("日常のどの絵でも、カメラが絵の端を越えない", () => {
  const spare = (enlargement - 1) * 100;
  for (const art of arts) {
    const path = cameraPath(art);
    const x = Math.hypot(path["--sweep-x"], path["--sway-x"]);
    const y = Math.hypot(path["--sweep-y"], path["--sway-y"]);
    assert.ok(x <= spare / 2, art + " x " + x);
    const above = (spare * path["--crop"]) / 100;
    assert.ok(y <= Math.min(above, spare - above), art + " y " + y);
  }
});

void test("折り返しの向きは、進む向きに対して直角になる", () => {
  for (const art of arts) {
    const path = cameraPath(art);
    const across = 16 * 16 * path["--sweep-x"] * path["--sway-x"];
    const down = 9 * 9 * path["--sweep-y"] * path["--sway-y"];
    assert.ok(Math.abs(across + down) < 1e-9, art);
    // Every picture travels the same way first, so a change never reverses it.
    assert.ok(path["--sweep-x"] > 0, art);
  }
});
