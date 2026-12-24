/**
 * Independent JPL Horizons reference comparison for the JPL Table 1 Kepler model.
 *
 * Fetches one sequential Horizons request per planet, with four TDB epochs.
 * Horizons vectors are requested relative to the Earth-Moon barycenter (@3)
 * in the ICRF frame. JPL Table 1 vectors are rotated from its documented
 * J2000 ecliptic convention into the corresponding equatorial frame.
 *
 * This script measures discrepancies; it deliberately does not impose
 * pass/fail accuracy thresholds until the geocentric error budget is reviewed.
 */
import {
  jplHeliocentricVector,
  subtractVectors
} from "../astro-engine/jpl-kepler.js";

const API = "https://ssd.jpl.nasa.gov/api/horizons.api";
const AU_KM = 149597870.7;
const EPSILON_JPL = 23.43928 * Math.PI / 180;
const EPOCHS = [2378496.5, 2451545.0, 2460676.5, 2469807.5];
const BODIES = [
  { key: "MERC", id: "199", name: "Mercury" },
  { key: "VEN", id: "299", name: "Venus" },
  { key: "MARS", id: "499", name: "Mars" },
  { key: "JUP", id: "599", name: "Jupiter" },
  { key: "SAT", id: "699", name: "Saturn" }
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const finiteNumber = value => {
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?$/.test(value.trim())) return null;
  const n = Number(value.trim().replace(/[dD]/, "E"));
  return Number.isFinite(n) ? n : null;
};

function parseHorizonsCsv(payload, expectedCount, body) {
  if (payload.error) throw new Error(`Horizons API error: ${payload.error}`);
  if (!payload.signature?.version || !String(payload.signature.source || "").includes("NASA/JPL")) {
    throw new Error("Horizons response has an unexpected or missing API signature");
  }
  const result = payload.result || "";
  const start = result.indexOf("$$SOE");
  const end = result.indexOf("$$EOE");
  if (start < 0 || end <= start) {
    throw new Error("Horizons response is missing $$SOE/$$EOE markers");
  }
  const header = result.slice(0, start);
  if (!header.split(/\r?\n/).some(line => /Target body name/i.test(line) && line.includes(`(${body.id})`))) {
    throw new Error(`Horizons target header does not confirm ${body.name} (${body.id})`);
  }
  if (!header.split(/\r?\n/).some(line => /Center body name/i.test(line) && line.includes("(3)"))) {
    throw new Error("Horizons center header does not confirm Earth-Moon barycenter (3)");
  }
  const table = result.slice(start + 5, end);
  const rows = [];
  for (const line of table.split(/\r?\n/)) {
    const cells = line.split(",");
    const nums = cells.map(cell => finiteNumber(cell)).filter(n => n !== null);
    if (nums.length >= 3) rows.push({ x: nums.at(-3), y: nums.at(-2), z: nums.at(-1) });
  }
  if (rows.length !== expectedCount) {
    throw new Error(`Expected ${expectedCount} XYZ rows, parsed ${rows.length}. Raw Horizons table: ${table.slice(0, 1800)}`);
  }
  const headerLines = header.split(/\r?\n/).filter(line => /Target body name|Center body name|Reference frame|Output units|Time scale/i.test(line));
  return { rows, apiVersion: payload.signature.version, headerLines };
}

function toJplEquatorial(vector) {
  const c = Math.cos(EPSILON_JPL);
  const s = Math.sin(EPSILON_JPL);
  return { x: vector.x, y: vector.y * c - vector.z * s, z: vector.y * s + vector.z * c };
}

function metrics(model, reference) {
  const dx = model.x - reference.x;
  const dy = model.y - reference.y;
  const dz = model.z - reference.z;
  const modelRange = Math.hypot(model.x, model.y, model.z);
  const referenceRange = Math.hypot(reference.x, reference.y, reference.z);
  const errorAu = Math.hypot(dx, dy, dz);
  const dot = model.x * reference.x + model.y * reference.y + model.z * reference.z;
  const cosine = Math.max(-1, Math.min(1, dot / (modelRange * referenceRange)));
  return {
    errorKm: errorAu * AU_KM,
    angularErrorArcsec: Math.acos(cosine) * 180 / Math.PI * 3600,
    rangeErrorKm: (modelRange - referenceRange) * AU_KM
  };
}

async function fetchBody(body) {
  const params = new URLSearchParams({
    format: "json",
    COMMAND: `'${body.id}'`,
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'VECTORS'",
    CENTER: "'@3'",
    TLIST: EPOCHS.map(jd => `'${jd.toFixed(1)}'`).join(" "),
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
  const url = `${API}?${params.toString()}`;
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Horizons HTTP ${response.status} for ${body.name}`);
  const payload = await response.json();
  const parsed = parseHorizonsCsv(payload, EPOCHS.length, body);
  return { ...parsed, rows: parsed.rows };
}

async function main() {
  const all = [];
  let apiVersion = null;
  for (let i = 0; i < BODIES.length; i++) {
    const body = BODIES[i];
    const reference = await fetchBody(body);
    apiVersion ??= reference.apiVersion;
    console.log(JSON.stringify({ kind: "HORIZONS_HEADER", body: body.name, lines: reference.headerLines }));
    for (let j = 0; j < EPOCHS.length; j++) {
      const jdTDB = EPOCHS[j];
      const target = jplHeliocentricVector(body.key, jdTDB);
      const emb = jplHeliocentricVector("EMB", jdTDB);
      const relativeEcliptic = subtractVectors(target, emb);
      const modelEquatorial = toJplEquatorial(relativeEcliptic);
      const result = {
        body: body.name,
        jdTDB,
        modelXYZ_AU: modelEquatorial,
        horizonsXYZ_AU: reference.rows[j],
        ...metrics(modelEquatorial, reference.rows[j])
      };
      all.push(result);
      console.log(JSON.stringify(result));
    }
    if (i < BODIES.length - 1) await sleep(1200);
  }
  const summary = BODIES.map(body => {
    const rows = all.filter(item => item.body === body.name);
    return {
      body: body.name,
      maxAngularErrorArcsec: Math.max(...rows.map(item => item.angularErrorArcsec)),
      maxPositionErrorKm: Math.max(...rows.map(item => item.errorKm)),
      maxRangeErrorKm: Math.max(...rows.map(item => Math.abs(item.rangeErrorKm)))
    };
  });
  console.log(JSON.stringify({ kind: "HORIZONS_REFERENCE_SUMMARY", apiVersion, center: "@3 (Earth-Moon barycenter)", frame: "ICRF", epochs: EPOCHS, summary }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
