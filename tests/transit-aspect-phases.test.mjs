import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { aspectMotion } from "../astro-engine/aspects.js";

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing ${name}`);
  const open = source.indexOf("{", start);
  let depth = 0, quote = null, escaped = false;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\\\") escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`unclosed function ${name}`);
}

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const aspectFunction = extractFunction(html, "aspectsOf");

function runAspects(A, B, selectedMode = "transit") {
  const context = {
    AstroAspects: { aspectMotion },
    mode: selectedMode,
    nodeAspectsEnabled: true,
    DEF_ASPECTS: [{ deg: 90, sym: "□" }],
    orbFor: () => 10
  };
  vm.runInNewContext(aspectFunction, context);
  return context.aspectsOf(A, B);
}

test("transit phase treats the natal point as stationary, regardless of birth speed", () => {
  const natal = { pos: [{ k: "MARS", lon: 0, spd: 13 }] };
  const transit = { pos: [{ k: "SUN", lon: 87, spd: 1 }] };
  const [actual] = runAspects(natal, transit);
  const expected = aspectMotion({ lon: 0, spd: 0 }, { lon: 87, spd: 1 }, 90);
  assert.equal(actual.motion, "applying");
  assert.equal(actual.motion, expected.motion);
  assert.equal(actual.applying, true);
});

test("near-peak flag does not overwrite the applying phase or claim exactness", () => {
  const natal = { pos: [{ k: "MARS", lon: 0, spd: -9 }] };
  const transit = { pos: [{ k: "SUN", lon: 89.2, spd: 1 }] };
  const [actual] = runAspects(natal, transit);
  assert.equal(actual.motion, "applying");
  assert.equal(actual.nearExact, true);
});

test("separating phase remains separating when the peak is close behind", () => {
  const natal = { pos: [{ k: "MARS", lon: 0, spd: 20 }] };
  const transit = { pos: [{ k: "SUN", lon: 90.8, spd: 1 }] };
  const [actual] = runAspects(natal, transit);
  assert.equal(actual.motion, "separating");
  assert.equal(actual.nearExact, true);
});

test("natal chart still uses both natal planetary speeds", () => {
  const natal = { pos: [{ k: "MARS", lon: 0, spd: 13 }] };
  const second = { pos: [{ k: "SUN", lon: 87, spd: 1 }] };
  const [actual] = runAspects(natal, second, "natal");
  assert.equal(actual.motion, aspectMotion(natal.pos[0], second.pos[0], 90).motion);
  assert.equal(actual.nearExact, false);
});
