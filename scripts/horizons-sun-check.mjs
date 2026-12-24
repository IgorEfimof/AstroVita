/**
 * Independent Horizons validation of the geometric geocentric Sun vector.
 * Horizons Sun (10) is requested from Earth's center (399), in ICRF.
 */
import { jplGeocentricSunVector } from "../astro-engine/geocentric.js";
import { transformJplJ2000ToMeanEclipticDate } from "../astro-engine/frames-iau2006.js";

const API = "https://ssd.jpl.nasa.gov/api/horizons.api";
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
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
  if (!headerLines.some(line => /Target body name/i.test(line) && line.includes("(10)"))) {
    throw new Error("Horizons did not confirm Sun target (10)");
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
    throw new Error(`Expected ${EPOCHS.length} solar XYZ rows, got ${rows.length}: ${table.slice(0,1200)}`);
  }
  return { rows, apiVersion: payload.signature.version, headerLines: headerLines.filter(line => /Target body name|Center body name|Reference frame|Output units/i.test(line)) };
}

function toEquatorial(v) {
  const c=Math.cos(EPSILON_JPL),s=Math.sin(EPSILON_JPL);
  return {x:v.x,y:v.y*c-v.z*s,z:v.y*s+v.z*c};
}

function vectorMetrics(model,reference) {
  const dx=model.x-reference.x,dy=model.y-reference.y,dz=model.z-reference.z;
  const mr=Math.hypot(model.x,model.y,model.z),rr=Math.hypot(reference.x,reference.y,reference.z);
  const cosine=Math.max(-1,Math.min(1,(model.x*reference.x+model.y*reference.y+model.z*reference.z)/(mr*rr)));
  return {
    errorKm:Math.hypot(dx,dy,dz)*AU_KM,
    angularErrorArcsec:Math.acos(cosine)*R2D*3600,
    rangeErrorKm:(mr-rr)*AU_KM
  };
}

async function main() {
  const params=new URLSearchParams({
    format:"json",COMMAND:"'10'",OBJ_DATA:"'NO'",MAKE_EPHEM:"'YES'",
    EPHEM_TYPE:"'VECTORS'",CENTER:"'@399'",
    TLIST:EPOCHS.map(jd=>`'${jd.toFixed(1)}'`).join(" "),
    TLIST_TYPE:"'JD'",TIME_TYPE:"'TDB'",REF_PLANE:"'FRAME'",
    REF_SYSTEM:"'ICRF'",VEC_CORR:"'NONE'",OUT_UNITS:"'AU-D'",
    VEC_TABLE:"'1'",CSV_FORMAT:"'YES'",VEC_LABELS:"'NO'"
  });
  const response=await fetch(`${API}?${params.toString()}`,{headers:{accept:"application/json"}});
  if(!response.ok) throw new Error(`Horizons HTTP ${response.status} for Sun`);
  const reference=parseHorizons(await response.json());
  console.log(JSON.stringify({kind:"HORIZONS_SUN_HEADER",apiVersion:reference.apiVersion,lines:reference.headerLines}));

  const results=[];
  for(let i=0;i<EPOCHS.length;i++){
    const jdTDB=EPOCHS[i],jdTT=tdbToTt(jdTDB);
    const modelJ2000=jplGeocentricSunVector(jdTDB,jdTT);
    const modelIcrf=toEquatorial(modelJ2000);
    const refJ2000={
      x:reference.rows[i].x,
      y:reference.rows[i].y*Math.cos(EPSILON_JPL)+reference.rows[i].z*Math.sin(EPSILON_JPL),
      z:-reference.rows[i].y*Math.sin(EPSILON_JPL)+reference.rows[i].z*Math.cos(EPSILON_JPL)
    };
    const refDate=transformJplJ2000ToMeanEclipticDate(refJ2000,jdTT);
    const modelDate=transformJplJ2000ToMeanEclipticDate(modelJ2000,jdTT);
    const modelLon=(Math.atan2(modelDate.y,modelDate.x)*R2D+360)%360;
    const refLon=(Math.atan2(refDate.y,refDate.x)*R2D+360)%360;
    const lonErrorArcsec=((((modelLon-refLon+540)%360)-180)*3600);
    const modelLat=Math.atan2(modelDate.z,Math.hypot(modelDate.x,modelDate.y))*R2D;
    const refLat=Math.atan2(refDate.z,Math.hypot(refDate.x,refDate.y))*R2D;
    const result={
      jdTDB,jdTT,modelLonDeg:modelLon,horizonsLonDeg:refLon,
      longitudeErrorArcsec:lonErrorArcsec,
      latitudeErrorArcsec:(modelLat-refLat)*3600,
      ...vectorMetrics(modelIcrf,reference.rows[i])
    };
    results.push(result);
    console.log(JSON.stringify(result));
  }
  console.log(JSON.stringify({
    kind:"HORIZONS_SUN_SUMMARY",apiVersion:reference.apiVersion,
    target:"Sun (10)",center:"Earth (399)",frame:"ICRF",epochs:EPOCHS,
    maxLongitudeErrorArcsec:Math.max(...results.map(x=>Math.abs(x.longitudeErrorArcsec))),
    maxLatitudeErrorArcsec:Math.max(...results.map(x=>Math.abs(x.latitudeErrorArcsec))),
    maxPositionErrorKm:Math.max(...results.map(x=>x.errorKm)),
    maxAngularErrorArcsec:Math.max(...results.map(x=>x.angularErrorArcsec))
  },null,2));
}

main().catch(error=>{console.error(error);process.exitCode=1;});
