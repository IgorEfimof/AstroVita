/**
 * Independent Horizons comparison of Earth-centered planetary vectors.
 *
 * The model combines JPL Table 1 planet/EMB vectors with the Meeus lunar
 * Earth-center offset. Horizons is queried sequentially, one request per body,
 * at four TDB epochs, relative to Earth's center (@399) in ICRF.
 */
import { jplEarthCenteredVector, jplEarthCenteredVelocity } from "../astro-engine/geocentric.js";
import { jplHeliocentricVector, subtractVectors } from "../astro-engine/jpl-kepler.js";

const API = "https://ssd.jpl.nasa.gov/api/horizons.api";
const AU_KM = 149597870.7;
const D2R = Math.PI / 180;
const EPSILON_JPL = 23.43928 * D2R;
const EPOCHS = [2378496.5, 2451545.0, 2460676.5, 2469807.5];
const BODIES = [
  { key: "MERC", id: "199", name: "Mercury" },
  { key: "VEN", id: "299", name: "Venus" },
  { key: "MARS", id: "499", name: "Mars" },
  { key: "JUP", id: "599", name: "Jupiter" },
  { key: "SAT", id: "699", name: "Saturn" }
];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function finiteNumber(value) {
  const s = value.trim();
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?$/.test(s)) return null;
  const n = Number(s.replace(/[dD]/, "E"));
  return Number.isFinite(n) ? n : null;
}

function parseHorizons(payload, body, centerId) {
  if (payload.error) throw new Error(`Horizons API error: ${payload.error}`);
  if (!payload.signature?.version || !String(payload.signature.source || "").includes("NASA/JPL")) {
    throw new Error("Unexpected Horizons API signature");
  }
  const result = payload.result || "";
  const start = result.indexOf("$$SOE");
  const end = result.indexOf("$$EOE");
  if (start < 0 || end <= start) throw new Error("Horizons response lacks ephemeris markers");
  const header = result.slice(0, start);
  const headerLines = header.split(/\r?\n/);
  if (!headerLines.some(line => /Target body name/i.test(line) && line.includes(`(${body.id})`))) {
    throw new Error(`Unexpected Horizons target for ${body.name}`);
  }
  if (!headerLines.some(line => /Center body name/i.test(line) && line.includes(`(${centerId})`))) {
    throw new Error(`Horizons did not confirm requested center (${centerId})`);
  }
  if (!headerLines.some(line => /Reference frame/i.test(line) && /ICRF/i.test(line))) {
    throw new Error("Horizons did not confirm ICRF");
  }
  const table = result.slice(start + 5, end);
  if (!headerLines.some(line => /Output units/i.test(line) && /AU-D/i.test(line))) {
    throw new Error("Horizons did not confirm AU-D units");
  }
  const rows = [];
  for (const line of table.split(/\r?\n/)) {
    const fields=line.split(",");
    const values=fields.slice(2,8).map(finiteNumber);
    if(values.length===6 && values.every(Number.isFinite)) {
      rows.push({x:values[0],y:values[1],z:values[2],vx:values[3],vy:values[4],vz:values[5]});
    }
  }
  if (rows.length !== EPOCHS.length) {
    throw new Error(`Expected ${EPOCHS.length} Horizons XYZ rows, got ${rows.length}: ${table.slice(0, 1200)}`);
  }
  return {
    rows,
    apiVersion: payload.signature.version,
    headerLines: headerLines.filter(line => /Target body name|Center body name|Reference frame|Output units/i.test(line))
  };
}

function tdbToTt(jdTDB) {
  let jdTT = jdTDB;
  for (let i = 0; i < 2; i++) {
    const g = (357.53 + 0.9856003 * (jdTT - 2451545.0)) * D2R;
    const tdbMinusTtSeconds = 0.001658 * Math.sin(g + 0.0167 * Math.sin(g));
    jdTT = jdTDB - tdbMinusTtSeconds / 86400;
  }
  return jdTT;
}

function toJplEquatorial(v) {
  const c=Math.cos(EPSILON_JPL),s=Math.sin(EPSILON_JPL);
  return {x:v.x,y:v.y*c-v.z*s,z:v.y*s+v.z*c};
}
function fromJplEquatorial(v) {
  const c=Math.cos(EPSILON_JPL),s=Math.sin(EPSILON_JPL);
  return {x:v.x,y:v.y*c+v.z*s,z:-v.y*s+v.z*c};
}
function jplEmbVelocity(key,jdTDB,h=0.01) {
  const start=2378496.5,end=2469807.5;
  const beforeJD=jdTDB-h<start?jdTDB:jdTDB-h;
  const afterJD=jdTDB+h>end?jdTDB:jdTDB+h;
  const before=subtractVectors(jplHeliocentricVector(key,beforeJD),jplHeliocentricVector("EMB",beforeJD));
  const after=subtractVectors(jplHeliocentricVector(key,afterJD),jplHeliocentricVector("EMB",afterJD));
  const dt=afterJD-beforeJD;
  return {x:(after.x-before.x)/dt,y:(after.y-before.y)/dt,z:(after.z-before.z)/dt};
}
function rateDegPerDay(p,v) {
  return (p.x*v.y-p.y*v.x)/(p.x*p.x+p.y*p.y)*180/Math.PI;
}
function velocityMetrics(model,reference) {
  const dx=model.x-reference.x,dy=model.y-reference.y,dz=model.z-reference.z;
  return {
    velocityErrorKmS:Math.hypot(dx,dy,dz)*AU_KM/86400,
    modelAngularRateDegPerDay:rateDegPerDay(model.position,model),
    horizonsAngularRateDegPerDay:rateDegPerDay(reference.position,reference),
    angularRateErrorDegPerDay:rateDegPerDay(model.position,model)-rateDegPerDay(reference.position,reference)
  };
}

function metrics(model, reference) {
  const dx = model.x - reference.x, dy = model.y - reference.y, dz = model.z - reference.z;
  const modelRange = Math.hypot(model.x, model.y, model.z);
  const referenceRange = Math.hypot(reference.x, reference.y, reference.z);
  const errorAu = Math.hypot(dx, dy, dz);
  const cosine = Math.max(-1, Math.min(1,
    (model.x * reference.x + model.y * reference.y + model.z * reference.z) /
    (modelRange * referenceRange)
  ));
  return {
    errorKm: errorAu * AU_KM,
    angularErrorArcsec: Math.acos(cosine) * 180 / Math.PI * 3600,
    rangeErrorKm: (modelRange - referenceRange) * AU_KM
  };
}

async function fetchBody(body, centerId) {
  const params = new URLSearchParams({
    format: "json",
    COMMAND: `'${body.id}'`,
    OBJ_DATA: "'NO'",
    MAKE_EPHEM: "'YES'",
    EPHEM_TYPE: "'VECTORS'",
    CENTER: `'@${centerId}'`,
    TLIST: EPOCHS.map(jd => `'${jd.toFixed(1)}'`).join(" "),
    TLIST_TYPE: "'JD'",
    TIME_TYPE: "'TDB'",
    REF_PLANE: "'FRAME'",
    REF_SYSTEM: "'ICRF'",
    VEC_CORR: "'NONE'",
    OUT_UNITS: "'AU-D'",
    VEC_TABLE: "'2'",
    CSV_FORMAT: "'YES'",
    VEC_LABELS: "'NO'"
  });
  const response = await fetch(`${API}?${params.toString()}`, {
    headers: { accept: "application/json" }
  });
  if (!response.ok) throw new Error(`Horizons HTTP ${response.status} for ${body.name}`);
  return parseHorizons(await response.json(), body, centerId);
}

async function main() {
  const all = [];
  let apiVersion = null;
  for (let i = 0; i < BODIES.length; i++) {
    const body = BODIES[i];
    const embReference = await fetchBody(body, "3");
    apiVersion ??= embReference.apiVersion;
    console.log(JSON.stringify({ kind: "HORIZONS_EMB_HEADER", body: body.name, lines: embReference.headerLines }));
    await sleep(1200);
    const earthReference = await fetchBody(body, "399");
    console.log(JSON.stringify({ kind: "HORIZONS_EARTH_CENTER_HEADER", body: body.name, lines: earthReference.headerLines }));

    for (let j = 0; j < EPOCHS.length; j++) {
      const jdTDB = EPOCHS[j];
      const jdTT = tdbToTt(jdTDB);
      const planetHelio = jplHeliocentricVector(body.key, jdTDB);
      const embHelio = jplHeliocentricVector("EMB", jdTDB);
      const modelEmb=toJplEquatorial(subtractVectors(planetHelio,embHelio));
      const modelEarthPosition=jplEarthCenteredVector(body.key,jdTDB,jdTT);
      const modelEarthVelocity=jplEarthCenteredVelocity(body.key,jdTDB,jdTT);
      const modelEarth=toJplEquatorial(modelEarthPosition);
      const modelEarthV=toJplEquatorial(modelEarthVelocity);
      const modelEmbV=toJplEquatorial(jplEmbVelocity(body.key,jdTDB));
      const horizonsEmb=embReference.rows[j];
      const horizonsEarth=earthReference.rows[j];
      const horizonsEmbV={x:horizonsEmb.vx,y:horizonsEmb.vy,z:horizonsEmb.vz};
      const horizonsEarthV={x:horizonsEarth.vx,y:horizonsEarth.vy,z:horizonsEarth.vz};
      const modelEarthOffset={x:modelEmb.x-modelEarth.x,y:modelEmb.y-modelEarth.y,z:modelEmb.z-modelEarth.z};
      const horizonsEarthOffset={x:horizonsEmb.x-horizonsEarth.x,y:horizonsEmb.y-horizonsEarth.y,z:horizonsEmb.z-horizonsEarth.z};
      const modelEarthOffsetV={x:modelEmbV.x-modelEarthV.x,y:modelEmbV.y-modelEarthV.y,z:modelEmbV.z-modelEarthV.z};
      const horizonsEarthOffsetV={x:horizonsEmbV.x-horizonsEarthV.x,y:horizonsEmbV.y-horizonsEarthV.y,z:horizonsEmbV.z-horizonsEarthV.z};
      const modelEarthVEC={...modelEarthVelocity,position:modelEarthPosition};
      const horizonsEarthVEC={...fromJplEquatorial(horizonsEarthV),position:fromJplEquatorial(horizonsEarth)};
      const modelEarthOffsetVEC={...fromJplEquatorial(modelEarthOffsetV),position:fromJplEquatorial(modelEarthOffset)};
      const horizonsEarthOffsetVEC={...fromJplEquatorial(horizonsEarthOffsetV),position:fromJplEquatorial(horizonsEarthOffset)};
      const result = {
        body: body.name,
        jdTDB,
        jdTT,
        emb: {
          modelXYZ_AU: modelEmb,
          horizonsXYZ_AU: horizonsEmb,
          ...metrics(modelEmb, horizonsEmb)
        },
        earthCenter:{
          modelXYZ_AU:modelEarth,horizonsXYZ_AU:horizonsEarth,
          ...metrics(modelEarth,horizonsEarth),
          modelVelocity_AU_day:modelEarthV,horizonsVelocity_AU_day:horizonsEarthV,
          ...velocityMetrics(modelEarthVEC,horizonsEarthVEC)
        },
        earthOffset:{
          modelXYZ_AU:modelEarthOffset,horizonsXYZ_AU:horizonsEarthOffset,
          ...metrics(modelEarthOffset,horizonsEarthOffset),
          modelVelocity_AU_day:modelEarthOffsetV,horizonsVelocity_AU_day:horizonsEarthOffsetV,
          ...velocityMetrics(modelEarthOffsetVEC,horizonsEarthOffsetVEC)
        }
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
      maxEmbAngularErrorArcsec: Math.max(...rows.map(item => item.emb.angularErrorArcsec)),
      maxEarthAngularErrorArcsec: Math.max(...rows.map(item => item.earthCenter.angularErrorArcsec)),
      maxEarthOffsetErrorKm: Math.max(...rows.map(item => item.earthOffset.errorKm)),
      maxEarthOffsetAngularErrorArcsec:Math.max(...rows.map(item=>item.earthOffset.angularErrorArcsec)),
      maxEarthCenterVelocityErrorKmS:Math.max(...rows.map(item=>item.earthCenter.velocityErrorKmS)),
      maxEarthOffsetVelocityErrorKmS:Math.max(...rows.map(item=>item.earthOffset.velocityErrorKmS)),
      maxAngularRateErrorDegPerDay:Math.max(...rows.map(item=>Math.abs(item.earthCenter.angularRateErrorDegPerDay)))
    };
  });
  console.log(JSON.stringify({
    kind: "HORIZONS_EMB_AND_EARTH_CENTER_SUMMARY",
    apiVersion,
    centers:["@3 (Earth-Moon barycenter)","@399 (Earth center)"],
    stateVector:"VEC_TABLE=2; XYZ and VXYZ; AU and AU/day",
    frame: "ICRF",
    timeInput: "TDB; lunar model input TT estimated with the standard periodic approximation",
    epochs: EPOCHS,
    summary
  }, null, 2));
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
