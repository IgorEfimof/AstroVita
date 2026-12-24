import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { aspectMotion } from "../astro-engine/aspects.js";

test("offline browser bundle exposes the same aspect classifier as the source module", () => {
  const context = {};
  vm.runInNewContext(
    fs.readFileSync(new URL("../astro-engine/aspects-browser.js", import.meta.url), "utf8"),
    context
  );
  assert.equal(typeof context.AstroAspects.aspectMotion, "function");
  const cases = [
    [{ lon: 0, spd: 0 }, { lon: 55, spd: 1 }, 60],
    [{ lon: 0, spd: -1 }, { lon: 87, spd: 0 }, 90],
    [{ lon: 0, spd: 0 }, { lon: 123, spd: -1 }, 120],
    [{ lon: 0, spd: 0 }, { lon: 179, spd: 2 }, 180],
    [{ lon: 359, spd: 0 }, { lon: 1, spd: -1 }, 0]
  ];
  for (const [a, b, degree] of cases) {
    const expected = aspectMotion(a, b, degree);
    const actual = context.AstroAspects.aspectMotion(a, b, degree);
    assert.deepEqual(
      { motion: actual.motion, orbDeg: actual.orbDeg, applying: actual.applying },
      { motion: expected.motion, orbDeg: expected.orbDeg, applying: expected.applying }
    );
  }
});
