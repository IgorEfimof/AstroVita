/**
 * Unified chart-position adapter.
 *
 * Input: one JD UTC instant from local civil time + IANA zone.
 * Planetary positions are converted from JPL J2000 mean ecliptic into the
 * mean ecliptic/equinox of date. The Moon and mean lunar nodes already use
 * that date frame. Speeds are wrap-safe finite differences of date-frame
 * longitude, so all returned positions share one zodiac reference frame.
 *
 * This module is isolated: it does not replace the legacy UI calculations yet.
 */
import { astronomicalTimesFromUTC } from "./time-scales.js";
import { jplEarthCenteredVector, jplGeocentricSunVector } from "./geocentric.js";
import { lunarGeocentricVector } from "./lunar-vector.js";
import { meanLunarNodes } from "./lunar-nodes.js";
import {
  transformJplJ2000ToMeanEclipticDate,
  meanObliquityIAU2006
} from "./frames-iau2006.js";

const D2R=Math.PI/180;
const R2D=180/Math.PI;
const DEFAULT_KEYS=Object.freeze([
  "SUN","MOON","MERC","VEN","MARS","JUP","SAT","NORTH_NODE","SOUTH_NODE"
]);
const PLANET_KEYS=Object.freeze({
  MERC:"MERC",VEN:"VEN",MARS:"MARS",JUP:"JUP",SAT:"SAT"
});
const wrap=x=>((x%360)+360)%360;
const signedAngle=x=>((x+540)%360)-180;

function longitude(vector) {
  if(!vector || !Number.isFinite(vector.x) || !Number.isFinite(vector.y) ||
     (vector.x===0 && vector.y===0)) {
    throw new TypeError("A finite non-zero XY position vector is required");
  }
  return wrap(Math.atan2(vector.y,vector.x)*R2D);
}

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
  } else {
    let j2000;
    if(key==="SUN") {
      j2000=jplGeocentricSunVector(times.jdTDB,times.jdTT);
      source="JPL Table 1 EMB + lunar Earth-center correction";
    } else {
      const body=PLANET_KEYS[key];
      if(!body) throw new RangeError("Unknown chart body: "+key);
      j2000=jplEarthCenteredVector(body,times.jdTDB,times.jdTT);
      source="JPL Table 1 + lunar Earth-center correction";
    }
    vector=transformJplJ2000ToMeanEclipticDate(j2000,times.jdTT);
  }

  return {vector,times,source,lon:longitude(vector)};
}

/**
 * Calculate one chart body from JD UTC.
 * halfStepDays controls the finite-difference interval used for longitude speed.
 */
export function chartBodyAtUTC(key,jdUTC,halfStepDays=0.01) {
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

/** Calculate the standard AstroVita body set from one UTC instant. */
export function chartPositionsAtUTC(jdUTC,keys=DEFAULT_KEYS,halfStepDays=0.01) {
  if(!Array.isArray(keys) || keys.length===0) {
    throw new TypeError("A non-empty array of chart body keys is required");
  }
  const result={};
  for(const key of keys) result[key]=chartBodyAtUTC(key,jdUTC,halfStepDays);
  return Object.freeze(result);
}

export { DEFAULT_KEYS as DEFAULT_CHART_BODY_KEYS };
