import test from "node:test";
import assert from "node:assert/strict";
import vsop87a from "../vendor/vsop87a.min.js";
import { createVSOP87AChartAdapter } from "../astro-engine/chart-adapter-vsop87.js";
import { findExactAspectEvents } from "../astro-engine/aspect-events.js";

test("real Sun-Moon ephemeris produces all five exact aspect families", () => {
  const adapter = createVSOP87AChartAdapter(vsop87a);
  const cache = new Map();
  const bodyAt = key => jd => {
    const cacheKey = key + ":" + jd.toFixed(12);
    if (!cache.has(cacheKey)) cache.set(cacheKey, adapter.chartBodyAtUTC(key, jd));
    return cache.get(cacheKey);
  };
  const events = findExactAspectEvents({
    positionA: bodyAt("SUN"),
    positionB: bodyAt("MOON"),
    startJD: 2461041.5,
    endJD: 2461071.5,
    stepDays: 0.5,
    timeToleranceDays: 1e-8
  });

  const supported = new Set(events.map(event => event.aspectDeg));
  for (const aspect of [0, 60, 90, 120, 180]) {
    assert.ok(supported.has(aspect), "missing real ephemeris aspect " + aspect);
  }
  assert.ok(events.length >= 8, "expected multiple lunar phase crossings");

  for (const event of events) {
    const sun = bodyAt("SUN")(event.jd);
    const moon = bodyAt("MOON")(event.jd);
    const delta = ((moon.lon - sun.lon) % 360 + 360) % 360;
    const signed = value => ((value + 540) % 360) - 180;
    const residual = event.aspectDeg === 0 || event.aspectDeg === 180
      ? Math.abs(signed(delta - event.aspectDeg))
      : Math.min(Math.abs(signed(delta - event.aspectDeg)), Math.abs(signed(delta + event.aspectDeg)));
    assert.ok(residual < 1e-5, "aspect residual " + residual + " at JD " + event.jd);
  }
});
