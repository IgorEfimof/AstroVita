/**
 * Independently validate selected exact aspect times against JPL Horizons.
 *
 * The model finds events first. Horizons then supplies independent geometric
 * geocentric ICRF vectors at dense TDB samples around each predicted event.
 * Both sources are transformed to mean ecliptic/equinox of date before the
 * relative longitude crossing is refined. No model positions are used to
 * construct the Horizons root.
 */
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { astronomicalTimesFromUTC } from "../astro-engine/time-scales.js";
import { transformICRSToMeanEclipticDate } from "../astro-engine/frames-vsop87.js";
import { createVSOP87AChartAdapter } from "../astro-engine/chart-adapter-vsop87.js";
import { findExactAspectEvents } from "../astro-engine/aspect-events.js";

const API = "https://ssd.jpl.nasa.gov/api/horizons.api";
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const WINDOW_DAYS = 0.04;
const FINE_STEP_DAYS = 0.0025;
const BATCH_SIZE = 20;
const MAX_MODEL_HORIZONS_DIFFERENCE_SECONDS = 120;
const PAIRS = [
  { a: "SUN", b: "MOON", startJD: 2461041.5, endJD: 2461071.5, stepDays: 0.5 },
  { a: "MARS", b: "JUP", startJD: 2460676.5, endJD: 2461406.5, stepDays: 1 },
  { a: "MERCURY", b: "SATURN", startJD: 2460676.5, endJD: 2461406.5, stepDays: 0.5 },
  { a: "VENUS", b: "MARS", startJD: 2460676.5, endJD: 2461406.5, stepDays: 1 },
  { a: "SATURN", b: "JUP", startJD: 2460676.5, endJD: 2461406.5, stepDays: 1 }
];
const BODY_IDS = Object.freeze({ SUN: "10", MOON: "301", MERCURY: "199", VENUS: "299", MARS: "499", JUP: "599", SATURN: "699" });
const BODY_NAMES = Object.freeze({ SUN: "Sun", MOON: "Moon", MERCURY: "Mercury", VENUS: "Venus", MARS: "Mars", JUP: "Jupiter", SATURN: "Saturn" });

const wrap = value => ((value % 360) + 360) % 360;
const signed = value => ((value + 540) % 360) - 180;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function finiteNumber(value) {
  const s = String(value ?? "").trim();
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?$/.test(s)) return null;
  const n = Number(s.replace(/[dD]/, "E"));
  return Number.isFinite(n) ? n : null;
}

function tdbToTt(jdTDB) {
  let jdTT = jdTDB;
  for (let i = 0; i < 3; i++) {
    const g = (357.53 + 0.9856003 * (jdTT - 2451545.0)) * D2R;
    jdTT = jdTDB - 0.001658 * Math.sin(g + 0.0167 * Math.sin(g)) / 86400;
  }
  return jdTT;
}

function parseHorizons(payload, key, expectedRows) {
  if (payload.error) throw new Error("Horizons API error: " + payload.error);
  const result = payload.result || "";
  const start = result.indexOf("$$SOE"), end = result.indexOf("$$EOE");
  if (start < 0 || end <= start) throw new Error("Horizons response has no ephemeris data for " + key);
  const header = result.slice(0, start).split(/\r?\n/);
  const id = BODY_IDS[key];
  if (!header.some(line => /Target body name/i.test(line) && line.includes("(" + id + ")"))) {
    throw new Error("Horizons target mismatch for " + key);
  }
  if (!header.some(line => /Center body name/i.test(line) && line.includes("(399)"))) {
    throw new Error("Horizons center is not Earth for " + key);
  }
  if (!header.some(line => /Reference frame/i.test(line) && /ICRF/i.test(line))) {
    throw new Error("Horizons reference frame is not ICRF for " + key);
  }
  if (!header.some(line => /Output units/i.test(line) && /AU-D/i.test(line))) {
    throw new Error("Horizons output units are not AU-D for " + key);
  }
  const rows = [];
  for (const line of result.slice(start + 5, end).split(/\r?\n/)) {
    const fields = line.split(",");
    const jd = finiteNumber(fields[0]);
    const xyz = fields.slice(2, 5).map(finiteNumber);
    if (Number.isFinite(jd) && xyz.length === 3 && xyz.every(Number.isFinite)) {
      rows.push({ jd, x: xyz[0], y: xyz[1], z: xyz[2] });
    }
  }
  if (rows.length !== expectedRows) {
    throw new Error("Expected " + expectedRows + " Horizons vectors for " + key + ", received " + rows.length);
  }
  return rows;
}

async function fetchHorizonsBody(key, times) {
  const rows = [];
  for (let offset = 0; offset < times.length; offset += BATCH_SIZE) {
    const chunk = times.slice(offset, offset + BATCH_SIZE);
    const params = new URLSearchParams({
      format: "json",
      COMMAND: "'" + BODY_IDS[key] + "'",
      OBJ_DATA: "'NO'",
      MAKE_EPHEM: "'YES'",
      EPHEM_TYPE: "'VECTORS'",
      CENTER: "'@399'",
      TLIST: chunk.map(jd => "'" + jd.toFixed(8) + "'").join(" "),
      TLIST_TYPE: "'JD'",
      TIME_TYPE: "'TDB'",
      REF_PLANE: "'FRAME'",
      REF_SYSTEM: "'ICRF'",
      VEC_CORR: "'NONE'",
      OUT_UNITS: "'AU-D'",
      VEC_TABLE: "'1'",
      CSV_FORMAT: "'YES'",
      VEC_LABELS: "'NO'"
    });
    let payload = null;
    let lastError = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const response = await fetch(API + "?" + params.toString(), {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(60000)
        });
        if (!response.ok) {
          const responseDetail = (await response.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 400);
          const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
          const detail = "Horizons HTTP " + response.status + " for " + key + (responseDetail ? ": " + responseDetail : "");
          if (!retryable || attempt === 4) throw new Error(detail);
          const retryAfter = Number(response.headers.get("retry-after"));
          const delay = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 30000)
            : Math.min(1500 * (2 ** attempt), 12000);
          console.warn(detail + "; retry " + (attempt + 1) + "/4 in " + delay + " ms");
          await sleep(delay);
          continue;
        }
        payload = await response.json();
        break;
      } catch (error) {
        lastError = error;
        if (attempt === 4) throw error;
        const delay = Math.min(1500 * (2 ** attempt), 12000);
        console.warn("Horizons request failed for " + key + ": " +
          (error?.message || String(error)) + "; retry " + (attempt + 1) + "/4 in " + delay + " ms");
        await sleep(delay);
      }
    }
    if (!payload) throw lastError || new Error("Horizons returned no payload for " + key);
    rows.push(...parseHorizons(payload, key, chunk.length));
    if (offset + BATCH_SIZE < times.length) await sleep(1800);
  }
  return rows;
}

function longitude(vector) {
  return wrap(Math.atan2(vector.y, vector.x) * R2D);
}

function refineReferenceRoot(event, samples, stride = 1) {
  const target = wrap(event.targetPhaseDeg);
  const selected = samples.filter((_, index) => index % stride === 0);
  let best = null;
  for (let i = 0; i < selected.length - 1; i++) {
    const left = selected[i], right = selected[i + 1];
    const e0 = signed(left.relativeLon - target);
    const e1 = signed(right.relativeLon - target);
    if (e0 === 0) return left.jd;
    if (e0 * e1 > 0) continue;
    const fraction = -e0 / (e1 - e0);
    const candidate = left.jd + fraction * (right.jd - left.jd);
    const score = Math.abs(e0) + Math.abs(e1);
    if (!best || score < best.score) best = { jd: candidate, score };
  }
  return best?.jd ?? null;
}

async function main() {
  const vendorSource = await readFile(new URL("../vendor/vsop87a.min.js", import.meta.url), "utf8");
  const vendorContext = {};
  vm.runInNewContext(vendorSource, vendorContext);
  if (typeof vendorContext.vsop87a !== "function") {
    throw new Error("VSOP87A vendor bundle did not expose its calculator");
  }

  const adapter = createVSOP87AChartAdapter(vendorContext.vsop87a);
  const modelCache = new Map();
  const modelPosition = key => jdUTC => {
    const cacheKey = key + ":" + jdUTC.toFixed(12);
    if (!modelCache.has(cacheKey)) {
      modelCache.set(cacheKey, adapter.chartBodyAtUTC(key, jdUTC));
    }
    return modelCache.get(cacheKey);
  };

  const eventGroups = PAIRS.map(pair => {
    const events = findExactAspectEvents({
      positionA: modelPosition(pair.a),
      positionB: modelPosition(pair.b),
      startJD: pair.startJD,
      endJD: pair.endJD,
      stepDays: pair.stepDays,
      timeToleranceDays: 1e-8
    });
    if (!events.length) throw new Error("No model aspect events found for " + pair.a + "-" + pair.b);
    return { ...pair, events };
  });

  const requestedTimes = new Map();
  for (const group of eventGroups) {
    const aTdb = [], bTdb = [];
    for (const event of group.events) {
      const centerTdb = astronomicalTimesFromUTC(event.jd).jdTDB;
      for (let i = -Math.round(WINDOW_DAYS / FINE_STEP_DAYS); i <= Math.round(WINDOW_DAYS / FINE_STEP_DAYS); i++) {
        const jd = Number((centerTdb + i * FINE_STEP_DAYS).toFixed(8));
        aTdb.push(jd);
        bTdb.push(jd);
      }
    }
    for (const [key, values] of [[group.a, aTdb], [group.b, bTdb]]) {
      if (!requestedTimes.has(key)) requestedTimes.set(key, new Set());
      for (const jd of values) requestedTimes.get(key).add(jd);
    }
  }

  const reference = new Map();
  for (const [key, timeSet] of requestedTimes) {
    const times = [...timeSet].sort((a, b) => a - b);
    const vectors = await fetchHorizonsBody(key, times);
    const positions = vectors.map(row => {
      const vector = transformICRSToMeanEclipticDate(row, tdbToTt(row.jd));
      return { jd: row.jd, lon: longitude(vector) };
    });
    reference.set(key, positions);
  }

  const results = [];
  for (const group of eventGroups) {
    const aRows = reference.get(group.a), bRows = reference.get(group.b);
    for (const event of group.events) {
      const centerTdb = astronomicalTimesFromUTC(event.jd).jdTDB;
      const lo = centerTdb - WINDOW_DAYS - 1e-7;
      const hi = centerTdb + WINDOW_DAYS + 1e-7;
      const aWindow = aRows.filter(row => row.jd >= lo && row.jd <= hi);
      const bWindow = bRows.filter(row => row.jd >= lo && row.jd <= hi);
      if (aWindow.length !== bWindow.length || !aWindow.length) {
        throw new Error("Incomplete Horizons samples around " + group.a + "-" + group.b);
      }
      const samples = aWindow.map((row, index) => ({
        jd: row.jd,
        relativeLon: wrap(bWindow[index].lon - row.lon)
      }));
      const referenceFine = refineReferenceRoot(event, samples, 1);
      const referenceCoarse = refineReferenceRoot(event, samples, 2);
      if (referenceFine === null || referenceCoarse === null) {
        throw new Error("Horizons did not bracket predicted " + event.aspectDeg + " degree event for " + group.a + "-" + group.b);
      }
      const modelTdb = centerTdb;
      const differenceSeconds = (modelTdb - referenceFine) * 86400;
      const interpolationStabilitySeconds = Math.abs(referenceFine - referenceCoarse) * 86400;
      const result = {
        pair: group.a + "-" + group.b,
        bodies: BODY_NAMES[group.a] + " / " + BODY_NAMES[group.b],
        aspectDeg: event.aspectDeg,
        targetPhaseDeg: event.targetPhaseDeg,
        modelJDUTC: event.jd,
        modelJDTDB: modelTdb,
        horizonsJDTDB: referenceFine,
        modelMinusHorizonsSeconds: differenceSeconds,
        horizonsInterpolationStabilitySeconds: interpolationStabilitySeconds,
        relativeSpeedDegPerDay: event.relativeSpeedDegPerDay
      };
      results.push(result);
      console.log(JSON.stringify({ kind: "ASPECT_HORIZONS_EVENT", ...result }));
    }
  }

  const maxDifference = Math.max(...results.map(row => Math.abs(row.modelMinusHorizonsSeconds)));
  const maxInterpolation = Math.max(...results.map(row => row.horizonsInterpolationStabilitySeconds));
  const summary = {
    kind: "ASPECT_HORIZONS_SUMMARY",
    reference: "JPL Horizons geometric geocentric vectors; Earth center; ICRF; no light-time or aberration",
    commonFrame: "mean ecliptic/equinox of date",
    timeScale: "event comparison in TDB; model UTC event converted with AstroVita time-scale module",
    sampleWindowDays: WINDOW_DAYS,
    fineSampleStepDays: FINE_STEP_DAYS,
    eventCount: results.length,
    maxAbsoluteModelVsHorizonsSeconds: maxDifference,
    maxHorizonsInterpolationStepSensitivitySeconds: maxInterpolation,
    events: results
  };
  console.log(JSON.stringify(summary, null, 2));
  if (!Number.isFinite(maxDifference) || maxDifference > MAX_MODEL_HORIZONS_DIFFERENCE_SECONDS || maxInterpolation > 0.5) {
    throw new Error("Aspect/Horizons comparison failed: max event difference must be <= " +
      MAX_MODEL_HORIZONS_DIFFERENCE_SECONDS + " seconds and interpolation sensitivity <= 0.5 seconds");
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
