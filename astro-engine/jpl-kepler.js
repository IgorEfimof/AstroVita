/**
 * JPL Table 1 Keplerian approximation (1800–2050), J2000 mean ecliptic.
 * Source: https://ssd.jpl.nasa.gov/planets/approx_pos.html
 *
 * This module is deliberately NOT wired into the chart yet. It provides a
 * separately testable geometric foundation. Earth is represented by the
 * Earth-Moon barycenter (EMB), not Earth's center; see README below.
 */
export const JPL_TABLE1 = Object.freeze({
  MERC: { a:.38709927, e:.20563593, I:7.00497902, L:252.25032350, varpi:77.45779628, Omega:48.33076593,
    da:.00000037, de:.00001906, dI:-.00594749, dL:149472.67411175, dvarpi:.16047689, dOmega:-.12534081 },
  VEN: { a:.72333566, e:.00677672, I:3.39467605, L:181.97909950, varpi:131.60246718, Omega:76.67984255,
    da:.00000390, de:-.00004107, dI:-.00078890, dL:58517.81538729, dvarpi:.00268329, dOmega:-.27769418 },
  EMB: { a:1.00000261, e:.01671123, I:-.00001531, L:100.46457166, varpi:102.93768193, Omega:0,
    da:.00000562, de:-.00004392, dI:-.01294668, dL:35999.37244981, dvarpi:.32327364, dOmega:0 },
  MARS: { a:1.52371034, e:.09339410, I:1.84969142, L:-4.55343205, varpi:-23.94362959, Omega:49.55953891,
    da:.00001847, de:.00007882, dI:-.00813131, dL:19140.30268499, dvarpi:.44441088, dOmega:-.29257343 },
  JUP: { a:5.20288700, e:.04838624, I:1.30439695, L:34.39644051, varpi:14.72847983, Omega:100.47390909,
    da:-.00011607, de:-.00013253, dI:-.00183714, dL:3034.74612775, dvarpi:.21252668, dOmega:.20469106 },
  SAT: { a:9.53667594, e:.05386179, I:2.48599187, L:49.95424423, varpi:92.59887831, Omega:113.66242448,
    da:-.00125060, de:-.00050991, dI:.00193609, dL:1222.49362201, dvarpi:-.41897216, dOmega:-.28867794 }
});

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const J2000 = 2451545.0;
const norm = x => ((x % 360) + 360) % 360;
const signedRadians = x => ((x + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

export function jplHeliocentricVector(key, jdTDB) {
  const q = JPL_TABLE1[key];
  if (!q) throw new RangeError(`Unknown JPL Table 1 body: ${key}`);
  if (!Number.isFinite(jdTDB)) throw new TypeError("jdTDB must be finite");
  if (jdTDB < 2378496.5 || jdTDB > 2469807.5) {
    throw new RangeError("JPL Table 1 is intended for 1800–2050");
  }

  const T = (jdTDB - J2000) / 36525;
  const a = q.a + q.da * T;
  const e = q.e + q.de * T;
  const I = (q.I + q.dI * T) * D2R;
  const varpi = q.varpi + q.dvarpi * T;
  const OmegaDeg = q.Omega + q.dOmega * T;
  const omega = (varpi - OmegaDeg) * D2R;
  const Omega = OmegaDeg * D2R;
  const M = signedRadians((q.L + q.dL * T - varpi) * D2R);

  let E = M;
  for (let i = 0; i < 12; i++) {
    const delta = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= delta;
    if (Math.abs(delta) < 1e-13) break;
  }

  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(omega), sw = Math.sin(omega);
  const cO = Math.cos(Omega), sO = Math.sin(Omega);
  const cI = Math.cos(I);

  // JPL's full rotation into the mean ecliptic/equinox of J2000.
  const x = (cw*cO - sw*sO*cI)*xp + (-sw*cO - cw*sO*cI)*yp;
  const y = (cw*sO + sw*cO*cI)*xp + (-sw*sO + cw*cO*cI)*yp;
  const z = (sw*Math.sin(I))*xp + (cw*Math.sin(I))*yp;

  return { x, y, z, a, e, jdTDB, frame:"J2000 mean ecliptic", origin:"Sun" };
}

export function subtractVectors(target, origin) {
  return { x:target.x-origin.x, y:target.y-origin.y, z:target.z-origin.z };
}

export function longitudeFromVector(v) {
  if (![v.x,v.y].every(Number.isFinite) || (v.x === 0 && v.y === 0)) {
    throw new TypeError("A finite non-zero XY vector is required");
  }
  return norm(Math.atan2(v.y, v.x) * R2D);
}

export function jplGeocentricLongitude(key, jdTDB) {
  if (key === "EMB") throw new RangeError("EMB is the origin proxy, not a planet");
  const body = jplHeliocentricVector(key, jdTDB);
  const emb = jplHeliocentricVector("EMB", jdTDB);
  return longitudeFromVector(subtractVectors(body, emb));
}

export function angularRateDegPerDay(longitudeAt, jdTDB, halfStepDays = 0.01) {
  if (typeof longitudeAt !== "function" || !(halfStepDays > 0)) {
    throw new TypeError("A longitude function and positive half-step are required");
  }
  const before = longitudeAt(jdTDB - halfStepDays);
  const after = longitudeAt(jdTDB + halfStepDays);
  const delta = ((after - before + 540) % 360) - 180;
  return delta / (2 * halfStepDays);
}

export function jplGeocentricPosition(key, jdTDB) {
  const startJD = 2378496.5;
  const endJD = 2469807.5;
  const h = 0.01;
  const longitudeAt = t => jplGeocentricLongitude(key, t);
  const lon = longitudeAt(jdTDB);
  let spd;

  if (jdTDB - h < startJD) {
    const next = longitudeAt(jdTDB + h);
    spd = (((next - lon + 540) % 360) - 180) / h;
  } else if (jdTDB + h > endJD) {
    const previous = longitudeAt(jdTDB - h);
    spd = (((lon - previous + 540) % 360) - 180) / h;
  } else {
    spd = angularRateDegPerDay(longitudeAt, jdTDB, h);
  }

  return { lon, spd, rx:spd < 0, origin:"EMB approximation", frame:"J2000 mean ecliptic" };
}
