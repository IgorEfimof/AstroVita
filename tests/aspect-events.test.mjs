import test from "node:test";
import assert from "node:assert/strict";
import { findExactAspectEvents } from "../astro-engine/aspect-events.js";

const fixed = lon => () => ({ lon, spd: 0 });

test("finds a conjunction crossing through the 360/0 wrap", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({ lon: 350 + 5 * jd, spd: 5 }),
    startJD: 0, endJD: 4, stepDays: 1, aspectDeg: 0
  });
  assert.equal(events.length, 1);
  assert.ok(Math.abs(events[0].jd - 2) < 1e-8);
});

test("finds a direct sextile crossing", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({ lon: 50 + 5 * jd, spd: 5 }),
    startJD: 0, endJD: 4, stepDays: 1, aspectDeg: 60
  });
  assert.equal(events.length, 1);
  assert.ok(Math.abs(events[0].jd - 2) < 1e-8);
  assert.equal(events[0].direction, "increasing");
});

test("finds a reverse crossing on the mirrored aspect branch", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({ lon: 70 - 5 * jd, spd: -5 }),
    startJD: 0, endJD: 4, stepDays: 1, aspectDeg: 60
  });
  assert.equal(events.length, 1);
  assert.ok(Math.abs(events[0].jd - 2) < 1e-8);
  assert.equal(events[0].direction, "decreasing");
});

test("finds two crossings caused by a retrograde-like reversal", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({ lon: 60 + (jd - 5) ** 2 - 4, spd: 2 * (jd - 5) }),
    startJD: 0, endJD: 10, stepDays: 1, aspectDeg: 60
  });
  assert.equal(events.length, 2);
  assert.ok(Math.abs(events[0].jd - 3) < 1e-8);
  assert.ok(Math.abs(events[1].jd - 7) < 1e-8);
});

test("finds two crossings hidden inside a coarse interval around a station", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({
      lon: 60 + (jd - 5.2) ** 2 - 0.01,
      spd: 2 * (jd - 5.2)
    }),
    startJD: 5, endJD: 6, stepDays: 1, aspectDeg: 60
  });
  assert.equal(events.length, 2);
  assert.ok(Math.abs(events[0].jd - 5.1) < 1e-7);
  assert.ok(Math.abs(events[1].jd - 5.3) < 1e-7);
});

test("does not report an aspect that is never crossed", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({ lon: 10 + jd, spd: 1 }),
    startJD: 0, endJD: 5, stepDays: 1, aspectDeg: 60
  });
  assert.deepEqual(events, []);
});

test("finds an opposition crossing", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({ lon: 170 + 5 * jd, spd: 5 }),
    startJD: 0, endJD: 4, stepDays: 1, aspectDeg: 180
  });
  assert.equal(events.length, 1);
  assert.ok(Math.abs(events[0].jd - 2) < 1e-8);
});

test("rejects invalid intervals, callbacks and unsupported aspects", () => {
  assert.throws(() => findExactAspectEvents({ positionA: fixed(0), positionB: fixed(0), startJD: 2, endJD: 1 }), RangeError);
  assert.throws(() => findExactAspectEvents({ positionA: fixed(0), startJD: 0, endJD: 1 }), TypeError);
  assert.throws(() => findExactAspectEvents({ positionA: fixed(0), positionB: fixed(0), startJD: 0, endJD: 1, aspectDeg: 45 }), RangeError);
  assert.throws(() => findExactAspectEvents({ positionA: () => ({ lon: NaN, spd: 0 }), positionB: fixed(0), startJD: 0, endJD: 1 }), TypeError);
});


test("reports a tangential aspect touch at a station inside a coarse interval once", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({
      lon: 60 + (jd - 5) ** 2,
      spd: 2 * (jd - 5)
    }),
    startJD: 4.5, endJD: 5.5, stepDays: 1, aspectDeg: 60
  });
  assert.equal(events.length, 1);
  assert.ok(Math.abs(events[0].jd - 5) < 1e-8);
  assert.equal(events[0].direction, "stationary");
});

test("reports a tangential aspect touch when the station is already a grid sample", () => {
  const events = findExactAspectEvents({
    positionA: fixed(0),
    positionB: jd => ({
      lon: 60 + (jd - 5) ** 2,
      spd: 2 * (jd - 5)
    }),
    startJD: 4, endJD: 6, stepDays: 1, aspectDeg: 60
  });
  assert.equal(events.length, 1);
  assert.ok(Math.abs(events[0].jd - 5) < 1e-8);
  assert.equal(events[0].direction, "stationary");
});
