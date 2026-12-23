import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";

// The names are assembled at run time, so searching for a file name finds no
// caller. A missing file shows only as a badly cropped face during play.
await test("目元のカットインに使う3枚を配信に含める", () => {
  for (const face of ["drum", "string", "duo"])
    assert(existsSync("public/assets/cut-" + face + ".jpg"), face);
});
