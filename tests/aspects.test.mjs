import test from "node:test";
import assert from "node:assert/strict";
import { aspectMotion, supportedAspectDegrees } from "../astro-engine/aspects.js";

const body = (lon, spd) => ({ lon, spd });

test("AstroVita exposes only the five supported aspects", () => {
  assert.deepEqual(supportedAspectDegrees(), [0, 60, 90, 120, 180]);
});

test("sextile is applying when its angular error is shrinking", () => {
  const state = aspectMotion(body(0, -1), body(55, 0), 60);
  assert.equal(state.motion, "applying");
  assert.equal(state.applying, true);
  assert.equal(state.orbDeg, 5);
});

test("sextile is separating when its angular error is growing", () => {
  const state = aspectMotion(body(0, 0), body(55, -1), 60);
  assert.equal(state.motion, "separating");
  assert.equal(state.applying, false);
});

test("square and trine both use the nearest angular branch", () => {
  const square = aspectMotion(body(0, 0), body(87, 1), 90);
  const trine = aspectMotion(body(0, 0), body(123, -1), 120);
  assert.equal(square.motion, "applying");
  assert.equal(trine.motion, "applying");
  assert.equal(square.orbDeg, 3);
  assert.equal(trine.orbDeg, 3);
});

test("conjunction classification is wrap-safe across 0 degrees", () => {
  const applying = aspectMotion(body(0, 0), body(359, 2), 0);
  const separating = aspectMotion(body(0, 0), body(359, -2), 0);
  assert.equal(applying.motion, "applying");
  assert.equal(separating.motion, "separating");
});

test("opposition uses the nearest signed branch", () => {
  const applying = aspectMotion(body(0, 0), body(179, 2), 180);
  const separating = aspectMotion(body(0, 0), body(179, -2), 180);
  assert.equal(applying.motion, "applying");
  assert.equal(separating.motion, "separating");
});

test("retrograde relative motion is classified from relative speed", () => {
  const state = aspectMotion(body(10, -1), body(74, -3), 60);
  assert.equal(state.relativeSpeedDegPerDay, -2);
  assert.equal(state.motion, "applying");
});

test("exact aspects and stationary relative motion are distinguished", () => {
  assert.equal(aspectMotion(body(20, 1), body(80, 1), 60).motion, "exact");
  assert.equal(aspectMotion(body(20, 1), body(75, 1), 60).motion, "stationary");
});

test("equidistant aspect branches are marked ambiguous", () => {
  const state = aspectMotion(body(0, 0), body(180, 1), 60);
  assert.equal(state.branchAmbiguous, true);
  assert.equal(state.motion, "ambiguous");
  assert.equal(state.applying, false);
});

test("applying classification agrees with a forward finite difference", () => {
  const cases = [
    { aspect: 0, delta: 359, relativeSpeed: 2 },
    { aspect: 60, delta: 55, relativeSpeed: 1 },
    { aspect: 90, delta: 87, relativeSpeed: 1 },
    { aspect: 120, delta: 123, relativeSpeed: -1 },
    { aspect: 180, delta: 179, relativeSpeed: 2 }
  ];
  const dt = 1e-4;
  const circularAspectOrb = (delta, aspect) =>
    Math.min(
      Math.abs(((delta - aspect + 540) % 360) - 180),
      Math.abs(((delta + aspect + 540) % 360) - 180)
    );

  for (const item of cases) {
    const state = aspectMotion(body(0, 0), body(item.delta, item.relativeSpeed), item.aspect);
    const nextOrb = circularAspectOrb(item.delta + item.relativeSpeed * dt, item.aspect);
    assert.equal(state.motion, "applying");
    assert.ok(nextOrb < state.orbDeg, item.aspect + " degree aspect should move closer");
  }
});

test("aspect classifier rejects unsupported angles and invalid states", () => {
  assert.throws(() => aspectMotion(body(0, 1), body(45, 1), 45), RangeError);
  assert.throws(() => aspectMotion(body(NaN, 1), body(60, 1), 60), TypeError);
  assert.throws(() => aspectMotion(body(0, 1), body(60, 1), 60, -1), RangeError);
});
