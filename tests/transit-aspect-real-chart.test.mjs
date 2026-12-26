import test from "node:test";
import assert from "node:assert/strict";
import vsop87a from "../vendor/vsop87a.min.js";
import { createVSOP87AChartAdapter } from "../astro-engine/chart-adapter-vsop87.js";
import { localDateTimeToJDUTC } from "../astro-engine/time-zone.js";
import { aspectMotion } from "../astro-engine/aspects.js";

test("real chart regression: natal speeds do not reverse transit phases", () => {
  const adapter = createVSOP87AChartAdapter(vsop87a);
  const birthJD = localDateTimeToJDUTC(
    { year: 1985, month: 11, day: 5, hour: 14, minute: 30 }, "Europe/Moscow"
  ).jdUTC;
  const transitJD = localDateTimeToJDUTC(
    { year: 2026, month: 12, day: 25, hour: 19, minute: 19 }, "Europe/Moscow"
  ).jdUTC;
  const keys = ["SUN", "MOON", "MERC", "VEN", "MARS", "JUP", "SAT"];
  const aspects = [
    { deg: 0, orb: 8 }, { deg: 60, orb: 6 }, { deg: 90, orb: 7 },
    { deg: 120, orb: 8 }, { deg: 180, orb: 9 }
  ];
  const natal = Object.fromEntries(keys.map(k => [k, adapter.chartBodyAtUTC(k, birthJD)]));
  const transit = Object.fromEntries(keys.map(k => [k, adapter.chartBodyAtUTC(k, transitJD)]));
  const matches = [];
  const changed = [];

  for (const natalKey of keys) {
    for (const transitKey of keys) {
      for (const aspect of aspects) {
        const oldState = aspectMotion(natal[natalKey], transit[transitKey], aspect.deg);
        const correctedState = aspectMotion(
          { lon: natal[natalKey].lon, spd: 0 }, transit[transitKey], aspect.deg
        );
        if (correctedState.orbDeg > aspect.orb) continue;
        const row = {
          natal: natalKey,
          transit: transitKey,
          aspect: aspect.deg,
          natalLon: natal[natalKey].lon,
          currentOrb: correctedState.orbDeg,
          orb: Number(correctedState.orbDeg.toFixed(2)),
          old: oldState.motion,
          corrected: correctedState.motion,
          natalSpeed: Number(natal[natalKey].spd.toFixed(3)),
          transitSpeed: Number(transit[transitKey].spd.toFixed(3))
        };
        matches.push(row);
        if (oldState.motion !== correctedState.motion) changed.push(row);
      }
    }
  }

  console.log("REAL_CHART_ASPECTS", JSON.stringify(matches));
  console.log("REAL_CHART_PHASE_CHANGES", JSON.stringify(changed));
  assert.equal(matches.length, 14, "the reference chart should contain 14 in-orb transit aspects");
  assert.equal(changed.length, 7, "the reference chart should expose the seven phase reversals found in the audit");
  for (const row of changed) {
    assert.ok(
      ["applying", "separating"].includes(row.old) &&
      ["applying", "separating"].includes(row.corrected),
      "phase reversal must be applying/separating: " + JSON.stringify(row)
    );
    assert.notEqual(row.old, row.corrected);

    // Independent check: recompute the transit position 0.01 day later.
    // The real future longitude must confirm the applying/separating label.
    const laterTransit = adapter.chartBodyAtUTC(row.transit, transitJD + 0.01);
    const laterState = aspectMotion(
      { lon: row.natalLon, spd: 0 }, laterTransit, row.aspect
    );
    if (row.corrected === "applying") {
      assert.ok(
        laterState.orbDeg < row.currentOrb,
        "applying orb must shrink at a later ephemeris position: " + JSON.stringify(row)
      );
    } else {
      assert.ok(
        laterState.orbDeg > row.currentOrb,
        "separating orb must grow at a later ephemeris position: " + JSON.stringify(row)
      );
    }
  }
});
