/**
 * Geocentric planetary vectors using JPL Table 1 plus the lunar EMB correction.
 *
 * The JPL Table 1 orbit module returns heliocentric XYZ in J2000 mean ecliptic.
 * The lunar module returns the Moon vector in mean ecliptic/equinox of date.
 * The IAU 2006 frame module converts the lunar Earth-center offset back to J2000
 * before it is subtracted. This keeps all vector operations in one frame.
 *
 * jdTDB drives JPL Table 1; jdTT drives the lunar theory and frame matrix.
 * Callers must supply both scales explicitly; this module does not guess TDB-TT.
 * This module is isolated and is not connected to the application UI.
 */
import { jplHeliocentricVector, subtractVectors, longitudeFromVector } from "./jpl-kepler.js";
import { earthRelativeToEMB } from "./lunar-vector.js";
import { transformMeanEclipticDateToJplJ2000 } from "./frames-iau2006.js";

export function jplEarthCenteredVector(key,jdTDB,jdTT) {
  if (key === "EMB") throw new RangeError("EMB is not a geocentric planet");
  if (!Number.isFinite(jdTDB) || !Number.isFinite(jdTT)) {
    throw new TypeError("Both jdTDB and jdTT must be finite Julian Dates");
  }

  const body = jplHeliocentricVector(key,jdTDB);
  const emb = jplHeliocentricVector("EMB",jdTDB);
  const planetFromEMB = subtractVectors(body,emb);

  const earthFromEMBDate = earthRelativeToEMB(jdTT);
  const earthFromEMBJ2000 = transformMeanEclipticDateToJplJ2000(earthFromEMBDate,jdTT);
  const planetFromEarth = subtractVectors(planetFromEMB,earthFromEMBJ2000);

  return {
    ...planetFromEarth,
    jdTDB,jdTT,
    frame:"J2000 mean ecliptic",
    origin:"Earth center",
    model:"JPL Table 1 + Meeus lunar EMB correction + IAU 2006 frame transform",
    caveat:"Planetary accuracy remains limited by JPL Table 1; Earth-center correction independently checked against Horizons."
  };
}

export function jplEarthCenteredPosition(key,jdTDB,jdTT) {
  const vector=jplEarthCenteredVector(key,jdTDB,jdTT);
  return {...vector,lon:longitudeFromVector(vector)};
}


/**
 * Geometric geocentric Sun vector in J2000 mean ecliptic.
 * Earth heliocentric position = EMB heliocentric position + Earth relative to EMB.
 * The Sun as seen from Earth's center is the opposite of that vector.
 */
export function jplGeocentricSunVector(jdTDB,jdTT) {
  if (!Number.isFinite(jdTDB) || !Number.isFinite(jdTT)) {
    throw new TypeError("Both jdTDB and jdTT must be finite Julian Dates");
  }
  const embHeliocentric = jplHeliocentricVector("EMB",jdTDB);
  const earthFromEMBDate = earthRelativeToEMB(jdTT);
  const earthFromEMBJ2000 = transformMeanEclipticDateToJplJ2000(earthFromEMBDate,jdTT);
  const earthHeliocentric = {
    x:embHeliocentric.x + earthFromEMBJ2000.x,
    y:embHeliocentric.y + earthFromEMBJ2000.y,
    z:embHeliocentric.z + earthFromEMBJ2000.z
  };
  return {
    x:-earthHeliocentric.x,
    y:-earthHeliocentric.y,
    z:-earthHeliocentric.z,
    jdTDB,jdTT,
    frame:"J2000 mean ecliptic",
    origin:"Earth center",
    model:"JPL Table 1 EMB + Meeus lunar EMB correction + IAU 2006 frame transform",
    caveat:"Geometric Sun vector; apparent corrections are not applied."
  };
}
