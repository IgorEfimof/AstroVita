import test from "node:test";
import assert from "node:assert/strict";
import {
  JPL_TABLE1, jplHeliocentricVector, subtractVectors,
  longitudeFromVector, angularRateDegPerDay, jplGeocentricPosition
} from "../astro-engine/jpl-kepler.js";

test("JPL Table 1 includes the five planets and Earth-Moon barycenter", () => {
  for (const key of ["MERC","VEN","EMB","MARS","JUP","SAT"]) assert.ok(JPL_TABLE1[key]);
  // Regression guard: exact EMB rates from the JPL Table 1 1800–2050 row.
  assert.deepEqual(
    [JPL_TABLE1.EMB.da,JPL_TABLE1.EMB.de,JPL_TABLE1.EMB.dI,JPL_TABLE1.EMB.dL,JPL_TABLE1.EMB.dvarpi,JPL_TABLE1.EMB.dOmega],
    [.00026291,.00005105,.00035372,218.45945325,-.32241464,-.00508664]
  );
});

test("Kepler solver returns finite 3D vectors in the declared frame", () => {
  for (const key of ["MERC","VEN","EMB","MARS","JUP","SAT"]) {
    const v = jplHeliocentricVector(key, 2451545.0);
    for (const axis of ["x","y","z"]) assert.ok(Number.isFinite(v[axis]));
    assert.equal(v.frame, "J2000 mean ecliptic");
    assert.ok(Math.hypot(v.x,v.y,v.z) > 0);
  }
});

test("orbital radius remains within the ellipse bounds", () => {
  for (const key of ["MERC","VEN","EMB","MARS","JUP","SAT"]) {
    const v = jplHeliocentricVector(key, 2451545.0);
    const r = Math.hypot(v.x,v.y,v.z);
    assert.ok(r >= v.a*(1-v.e)-1e-10);
    assert.ok(r <= v.a*(1+v.e)+1e-10);
  }
});

test("vector subtraction and longitude use the expected axes", () => {
  assert.deepEqual(subtractVectors({x:4,y:3,z:2},{x:1,y:1,z:1}),{x:3,y:2,z:1});
  assert.equal(longitudeFromVector({x:1,y:0,z:0}),0);
  assert.equal(longitudeFromVector({x:0,y:1,z:0}),90);
  assert.equal(longitudeFromVector({x:-1,y:0,z:0}),180);
  assert.equal(longitudeFromVector({x:0,y:-1,z:0}),270);
});

test("angular rate handles wrap across 0 degrees", () => {
  const rate = angularRateDegPerDay(t => (359 + t + 360) % 360, 0, 1);
  assert.equal(rate, 1);
});

test("geocentric positions expose retrograde state from signed angular rate", () => {
  const direct = jplGeocentricPosition("MERC", 2451545.0);
  assert.ok(Number.isFinite(direct.lon));
  assert.ok(Number.isFinite(direct.spd));
  assert.equal(direct.rx, direct.spd < 0);
  assert.equal(direct.origin, "EMB approximation");
});
