/**
 * Isolated VSOP87A geocentric position provider.
 *
 * The upstream VSOP87A implementation returns heliocentric XYZ vectors in
 * the dynamical ecliptic/equinox J2000 frame. Its "earth" property is the
 * Earth center for series A; "earth-moon" is a separate EMB series.
 *
 * For geocentric chart coordinates, subtract Earth center from each planet.
 * Do not subtract EMB and do not apply the Moon/EMB correction a second time.
 */
import { transformVSOP87AJ2000ToMeanEclipticDate } from "./frames-vsop87.js";

const BODY_PROPERTY=Object.freeze({
  MERC:"mercury",
  VEN:"venus",
  MARS:"mars",
  JUP:"jupiter",
  SAT:"saturn"
});

export function vsop87AGeocentricVector(vsop87a,body,jdTT) {
  if(typeof vsop87a!=="function") throw new TypeError("A VSOP87A calculation function is required");
  if(!Number.isFinite(jdTT)) throw new TypeError("jdTT must be finite");
  const property=BODY_PROPERTY[body];
  if(!property) throw new RangeError("Unsupported VSOP87A chart body: "+body);

  const state=vsop87a(jdTT);
  const earth=state?.earth;
  const planet=state?.[property];
  if(!earth || !planet ||
     ![earth.x,earth.y,earth.z,planet.x,planet.y,planet.z].every(Number.isFinite)) {
    throw new TypeError("VSOP87A returned incomplete heliocentric coordinates for "+body);
  }

  return transformVSOP87AJ2000ToMeanEclipticDate({
    x:planet.x-earth.x,
    y:planet.y-earth.y,
    z:planet.z-earth.z
  },jdTT);
}

export function vsop87AGeocentricSunVector(vsop87a,jdTT) {
  if(typeof vsop87a!=="function") throw new TypeError("A VSOP87A calculation function is required");
  if(!Number.isFinite(jdTT)) throw new TypeError("jdTT must be finite");
  const earth=vsop87a(jdTT)?.earth;
  if(!earth || ![earth.x,earth.y,earth.z].every(Number.isFinite)) {
    throw new TypeError("VSOP87A returned incomplete Earth coordinates");
  }
  return transformVSOP87AJ2000ToMeanEclipticDate({
    x:-earth.x,y:-earth.y,z:-earth.z
  },jdTT);
}
