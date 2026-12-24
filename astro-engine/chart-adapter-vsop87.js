/**
 * Isolated full chart adapter backed by VSOP87A planetary positions.
 *
 * This adapter mirrors the public contract of chart-adapter.js but is not
 * connected to index.html yet. It uses geometric Earth-centered positions:
 * VSOP87A for Sun and five planets, Meeus lunar theory for the Moon, and
 * Meeus mean lunar nodes. All returned vectors share mean ecliptic/equinox
 * of date.
 */
import { astronomicalTimesFromUTC } from "./time-scales.js";
import { lunarGeocentricVector } from "./lunar-vector.js";
import { meanLunarNodes } from "./lunar-nodes.js";
import { meanObliquityIAU2006 } from "./frames-iau2006.js";
import {
  vsop87AGeocentricVector,
  vsop87AGeocentricSunVector
} from "./vsop87a-candidate.js";

const D2R=Math.PI/180;
const R2D=180/Math.PI;
const DEFAULT_KEYS=Object.freeze([
  "SUN","MOON","MERC","VEN","MARS","JUP","SAT","NORTH_NODE","SOUTH_NODE"
]);
const wrap=x=>((x%360)+360)%360;
const signedAngle=x=>((x+540)%360)-180;

function longitude(vector) {
  if(!vector || !Number.isFinite(vector.x) || !Number.isFinite(vector.y) ||
     (vector.x===0 && vector.y===0)) {
    throw new TypeError("A finite non-zero XY position vector is required");
  }
  return wrap(Math.atan2(vector.y,vector.x)*R2D);
}

export function createVSOP87AChartAdapter(vsop87a) {
  if(typeof vsop87a!=="function") throw new TypeError("A VSOP87A calculation function is required");

  function vectorAtUTC(key,jdUTC) {
    const times=astronomicalTimesFromUTC(jdUTC);
    let vector,source;

    if(key==="MOON") {
      vector=lunarGeocentricVector(times.jdTT);
      source="Meeus lunar theory";
    } else if(key==="NORTH_NODE" || key==="SOUTH_NODE") {
      const nodes=meanLunarNodes(times.jdTT);
      const lon=key==="NORTH_NODE"?nodes.north:nodes.south;
      vector={x:Math.cos(lon*D2R),y:Math.sin(lon*D2R),z:0,lon,frame:nodes.frame};
      source="Meeus mean lunar node";
    } else if(key==="SUN") {
      vector=vsop87AGeocentricSunVector(vsop87a,times.jdTT);
      source="VSOP87A Earth-center vector (geocentric Sun)";
    } else {
      vector=vsop87AGeocentricVector(vsop87a,key,times.jdTT);
      source="VSOP87A heliocentric XYZ minus Earth-center XYZ";
    }

    return {vector,times,source,lon:longitude(vector)};
  }

  function chartBodyAtUTC(key,jdUTC,halfStepDays=0.01) {
    if(typeof key!=="string" || !key) throw new TypeError("A chart body key is required");
    if(!Number.isFinite(jdUTC)) throw new TypeError("jdUTC must be finite");
    if(!Number.isFinite(halfStepDays) || halfStepDays<=0 || halfStepDays>0.5) {
      throw new RangeError("halfStepDays must be in (0, 0.5]");
    }

    const center=vectorAtUTC(key,jdUTC);
    let before=null,after=null;
    try { before=vectorAtUTC(key,jdUTC-halfStepDays); }
    catch(error) { if(!(error instanceof RangeError)) throw error; }
    try { after=vectorAtUTC(key,jdUTC+halfStepDays); }
    catch(error) { if(!(error instanceof RangeError)) throw error; }

    if(!before && !after) throw new RangeError("No valid time interval for speed calculation");
    const a=before?before.lon:center.lon;
    const b=after?after.lon:center.lon;
    const elapsed=(before?halfStepDays:0)+(after?halfStepDays:0);
    const speed=signedAngle(b-a)/elapsed;

    return Object.freeze({
      key,
      lon:center.lon,
      spd:speed,
      retrograde:speed<0,
      rx:speed<0,
      vector:center.vector,
      jdUTC,
      jdUT1:center.times.jdUT1,
      jdTT:center.times.jdTT,
      jdTDB:center.times.jdTDB,
      obliquityDeg:meanObliquityIAU2006(center.times.jdTT)*R2D,
      frame:"mean ecliptic and equinox of date",
      positionKind:"geometric",
      apparent:false,
      lightTimeCorrection:false,
      aberrationCorrection:false,
      solarDeflectionCorrection:false,
      nutationCorrection:false,
      origin:"Earth center",
      source:center.source,
      speedUnit:"degrees/day"
    });
  }

  function chartPositionsAtUTC(jdUTC,keys=DEFAULT_KEYS,halfStepDays=0.01) {
    if(!Array.isArray(keys) || keys.length===0) {
      throw new TypeError("A non-empty array of chart body keys is required");
    }
    const result={};
    for(const key of keys) result[key]=chartBodyAtUTC(key,jdUTC,halfStepDays);
    return Object.freeze(result);
  }

  return Object.freeze({
    chartBodyAtUTC,
    chartPositionsAtUTC,
    DEFAULT_CHART_BODY_KEYS:DEFAULT_KEYS
  });
}
