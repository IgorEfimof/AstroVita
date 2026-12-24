/**
 * Independent Horizons validation of the truncated Meeus lunar XYZ model.
 * Horizons Moon (301) is requested from Earth's center (399), in ICRF.
 * Model date-ecliptic coordinates are transformed back through J2000 to ICRF.
 */
import { lunarGeocentricVector } from "../astro-engine/lunar-vector.js";
import {
  transformMeanEclipticDateToJplJ2000,
  transformJplJ2000ToMeanEclipticDate
} from "../astro-engine/frames-iau2006.js";

const API = "https://ssd.jpl.nasa.gov/api/horizons.api";
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const AU_KM = 149597870.7;
const EPSILON_JPL = 23.43928 * D2R;
const EPOCHS = [2378496.5, 2451545.0, 2460676.5, 2469807.5];

function tdbToTt(jdTDB) {
  let jdTT = jdTDB;
  for (let i = 0; i < 2; i++) {
    const g = (357.53 + 0.9856003 * (jdTT - 2451545.0)) * D2R;
    const tdbMinusTtSeconds = 0.001658 * Math.sin(g + 0.0167 * Math.sin(g));
    jdTT = jdTDB - tdbMinusTtSeconds / 86400;
  }
  return jdTT;
}

function finiteNumber(value) {
  const s = value.trim();
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?$/.test(s)) return null;
  const n = Number(s.replace(/[dD]/, "E"));
  return Number.isFinite(n) ? n : null;
}

function parseHorizons(payload) {
  if (payload.error) throw new Error(`Horizons API error: ${payload.error}`);
  if (!payload.signature?.version || !String(payload.signature.source || "").includes("NASA/JPL")) {
    throw new Error("Unexpected Horizons API signature");
  }
  const result = payload.result || "";
  const start = result.indexOf("$$SOE"), end = result.indexOf("$$EOE");
  if (start < 0 || end <= start) throw new Error("Horizons response lacks ephemeris markers");
  const header = result.slice(0, start);
  const headerLines = header.split(/\r?\n/);
  if (!headerLines.some(line => /Target body name/i.test(line) && line.includes("(301)"))) {
    throw new Error("Horizons did not confirm Moon target (301)");
  }
  if (!headerLines.some(line => /Center body name/i.test(line) && line.includes("(399)"))) {
    throw new Error("Horizons did not confirm Earth center (399)");
  }
  if (!headerLines.some(line => /Reference frame/i.test(line) && /ICRF/i.test(line))) {
    throw new Error("Horizons did not confirm ICRF");
  }
  const table = result.slice(start + 5, end);
  const rows = [];
  for (const line of table.split(/\r?\n/)) {
    const nums = line.split(",").map(finiteNumber).filter(n => n !== null);
    if (nums.length >= 3) rows.push({ x: nums.at(-3), y: nums.at(-2), z: nums.at(-1) });
  }
  if (rows.length !== EPOCHS.length) {
    throw new Error(`Expected ${EPOCHS.length} lunar XYZ rows, got ${rows.length}: ${table.slice(0, 1200)}`);
  }
  return {
    rows,
    apiVersion: payload.signature.version,
    headerLines: headerLines.filter(line => /Target body name|Center body name|Reference frame|Output units/i.test(line))
  };
}

function toEquatorialFromJplEcliptic(v) {
  const c = Math.cos(EPSILON_JPL), s = Math.sin(EPSILON_JPL);
  return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
}

function toJplEclipticFromEquatorial(v) {
  const c = Math.cos(EPSILON_JPL), s = Math.sin(EPSILON_JPL);
  return { x: v.x, y: v.y * c + v.z * s, z: -v.y * s + v.z * c };
}

function vectorMetrics(model, reference) {
  const dx = model.x - reference.x, dy = model.y - reference.y, dz = model.z - reference.z;
  const mr = Math.hypot(model.x, model.y, model.z), rr = Math.hypot(reference.x, reference.y, reference.z);
  const errorKm = Math.hypot(dx, dy, dz) * AU_KM;
  const cosine = Math.max(-1, Math.min(1, (model.x*reference.x + model.y*reference.y + model.z*reference.z)/(mr*rr)));
  return {
    errorKm,
    angularErrorArcsec: Math.acos(cosine) * R2D * 3600,
    rangeErrorKm: (mr - rr) * AU_KM
  };
}

async function main() {
  const params = new URLSearchParams({
    format: "json",
    COMMAND: "'301'",
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'VECTORS'",
    CENTER: "'@399'",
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
  const response = await fetch(`${API}?${params.toString()}`, {
    headers: { accept: "application/json" }
  });
  if (!response.ok) throw new Error(`Horizons HTTP ${response.status} for Moon`);
  const reference = parseHorizons(await response.json());
  console.log(JSON.stringify({ kind: "HORIZONS_MOON_HEADER", apiVersion: reference.apiVersion, lines: reference.headerLines }));

  const results = [];
  for (let i = 0; i < EPOCHS.length; i++) {
    const jdTDB = EPOCHS[i], jdTT = tdbToTt(jdTDB);
    const modelDate = lunarGeocentricVector(jdTT);
    const modelJ2000 = transformMeanEclipticDateToJplJ2000(modelDate,jdTT);
    const modelIcrf = toEquatorialFromJplEcliptic(modelJ2000);
    const referenceJ2000 = toJplEclipticFromEquatorial(reference.rows[i]);
    const referenceDate = transformJplJ2000ToMeanEclipticDate(referenceJ2000,jdTT);
    const horizonsLonDeg = (Math.atan2(referenceDate.y,referenceDate.x)*R2D+360)%360;
    const lonErrorArcsec = ((((modelDate.lon - horizonsLonDeg + 540) % 360) - 180) * 3600);
    const latErrorArcsec = (modelDate.lat - Math.atan2(referenceDate.z,Math.hypot(referenceDate.x,referenceDate.y))*R2D) * 3600;
    if (!Number.isFinite(lonErrorArcsec) || !Number.isFinite(latErrorArcsec)) {
      throw new Error("Non-finite lunar longitude/latitude comparison");
    }
    const referenceDistanceKm = Math.hypot(referenceDate.x,referenceDate.y,referenceDate.z)*AU_KM;
    const result = {
      jdTDB,jdTT,
      modelLonDeg:modelDate.lon,
      horizonsLonDeg,
      longitudeErrorArcsec:lonErrorArcsec,
      latitudeErrorArcsec:latErrorArcsec,
      modelDistanceKm:modelDate.distanceKm,
      horizonsDistanceKm:referenceDistanceKm,
      ...vectorMetrics(modelIcrf,reference.rows[i])
    };
    results.push(result);
    console.log(JSON.stringify(result));
  }
  console.log(JSON.stringify({
    kind:"HORIZONS_MOON_SUMMARY",
    apiVersion:reference.apiVersion,
    target:"Moon (301)",
    center:"Earth (399)",
    frame:"ICRF",
    epochs:EPOCHS,
    maxLongitudeErrorArcsec:Math.max(...results.map(x=>Math.abs(x.longitudeErrorArcsec))),
    maxLatitudeErrorArcsec:Math.max(...results.map(x=>Math.abs(x.latitudeErrorArcsec))),
    maxPositionErrorKm:Math.max(...results.map(x=>x.errorKm)),
    maxDistanceErrorKm:Math.max(...results.map(x=>Math.abs(x.rangeErrorKm)))
  },null,2));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
