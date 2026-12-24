import test from "node:test";
import assert from "node:assert/strict";
import vsop87a from "../vendor/vsop87a.min.js";
import { createVSOP87AChartAdapter } from "../astro-engine/chart-adapter-vsop87.js";
import { findExactAspectEvents } from "../astro-engine/aspect-events.js";

test("Mars-Jupiter aspect event times are stable when the time step is halved", () => {
  const adapter = createVSOP87AChartAdapter(vsop87a);
  const run = stepDays => {
    const cache = new Map();
    const bodyAt = key => jd => {
      const cacheKey = key + ":" + jd.toFixed(12);
      if (!cache.has(cacheKey)) cache.set(cacheKey, adapter.chartBodyAtUTC(key, jd));
      return cache.get(cacheKey);
    };
    return findExactAspectEvents({
      positionA: bodyAt("MARS"),
      positionB: bodyAt("JUP"),
      startJD: 2460676.5,
      endJD: 2461406.5,
      stepDays,
      timeToleranceDays: 1e-8
    });
  };

  const daily = run(1);
  const halfDaily = run(0.5);
  assert.ok(daily.length > 0, "expected Mars-Jupiter aspect events in the two-year interval");
  assert.equal(halfDaily.length, daily.length, "event count must remain stable when step is halved");
  for (let i = 0; i < daily.length; i++) {
    assert.equal(halfDaily[i].aspectDeg, daily[i].aspectDeg);
    assert.ok(
      Math.abs(halfDaily[i].jd - daily[i].jd) < 2e-5,
      "event time changed by more than 1.7 seconds at index " + i
    );
  }
});
