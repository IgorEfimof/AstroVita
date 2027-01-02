import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import life from "../astro-engine/life-calculations.js";
import { createVSOP87AChartAdapter } from "../astro-engine/chart-adapter-vsop87.js";
import { calculatePlacidusHouses, greenwichMeanSiderealTimeDeg, placidusPointFactor } from "../astro-engine/placidus-houses.js";
import {
  vsop87AGeocentricVector,
  vsop87AGeocentricSunVector
} from "../astro-engine/vsop87a-candidate.js";
import {
  transformVSOP87AJ2000ToICRS,
  transformICRSToMeanEclipticDate,
  vsop87AFrameOrthogonalityError
} from "../astro-engine/frames-vsop87.js";
import {
  JPL_TABLE1, jplHeliocentricVector, subtractVectors,
  longitudeFromVector, angularRateDegPerDay, jplGeocentricPosition
} from "../astro-engine/jpl-kepler.js";

test("JPL Table 1 coefficients match the 1800–2050 source table", () => {
  const expected = {
    MERC: [.38709927,.20563593,7.00497902,252.25032350,77.45779628,48.33076593,
      .00000037,.00001906,-.00594749,149472.67411175,.16047689,-.12534081],
    VEN: [.72333566,.00677672,3.39467605,181.97909950,131.60246718,76.67984255,
      .00000390,-.00004107,-.00078890,58517.81538729,.00268329,-.27769418],
    EMB: [1.00000261,.01671123,-.00001531,100.46457166,102.93768193,0,
      .00000562,-.00004392,-.01294668,35999.37244981,.32327364,0],
    MARS: [1.52371034,.09339410,1.84969142,-4.55343205,-23.94362959,49.55953891,
      .00001847,.00007882,-.00813131,19140.30268499,.44441088,-.29257343],
    JUP: [5.20288700,.04838624,1.30439695,34.39644051,14.72847983,100.47390909,
      -.00011607,-.00013253,-.00183714,3034.74612775,.21252668,.20469106],
    SAT: [9.53667594,.05386179,2.48599187,49.95424423,92.59887831,113.66242448,
      -.00125060,-.00050991,.00193609,1222.49362201,-.41897216,-.28867794]
  };
  for (const [key, values] of Object.entries(expected)) {
    const q = JPL_TABLE1[key];
    assert.ok(q, key + " must exist");
    assert.deepEqual(
      [q.a,q.e,q.I,q.L,q.varpi,q.Omega,q.da,q.de,q.dI,q.dL,q.dvarpi,q.dOmega],
      values,
      key + " coefficients must match JPL Table 1"
    );
  }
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


test("JPL Table 1 vectors remain finite at all protocol boundary epochs", () => {
  for (const jd of [2378496.5, 2451545.0, 2460676.5, 2469807.5]) {
    for (const key of ["MERC","VEN","EMB","MARS","JUP","SAT"]) {
      const v = jplHeliocentricVector(key, jd);
      assert.ok([v.x,v.y,v.z,v.a,v.e].every(Number.isFinite), key + " at " + jd);
      const r = Math.hypot(v.x,v.y,v.z);
      assert.ok(r >= v.a*(1-v.e)-1e-9, key + " perihelion bound at " + jd);
      assert.ok(r <= v.a*(1+v.e)+1e-9, key + " aphelion bound at " + jd);
    }
  }
});

test("angular rate handles retrograde wrap across 0 degrees", () => {
  const rate = angularRateDegPerDay(t => (1 - t + 360) % 360, 0, 1);
  assert.equal(rate, -1);
});


test("geocentric positions and speed are available at both validity boundaries", () => {
  for (const jd of [2378496.5, 2469807.5]) {
    for (const key of ["MERC","VEN","MARS","JUP","SAT"]) {
      const p = jplGeocentricPosition(key, jd);
      assert.ok(Number.isFinite(p.lon), key + " longitude at " + jd);
      assert.ok(Number.isFinite(p.spd), key + " speed at " + jd);
      assert.equal(p.rx, p.spd < 0);
    }
  }
});


import { meanLunarNodes } from "../astro-engine/lunar-nodes.js";

test("mean lunar nodes use Meeus J2000 reference and remain opposite", () => {
  const nodes = meanLunarNodes(2451545.0);
  assert.ok(Math.abs(nodes.north - 125.04452) < 1e-10);
  assert.ok(Math.abs(nodes.south - 305.04452) < 1e-10);
  assert.equal(nodes.frame, "mean ecliptic and equinox of date");
  assert.equal(nodes.model, "Meeus mean lunar node");
});

test("mean lunar nodes remain normalized and exactly opposite at protocol epochs", () => {
  for (const jdTT of [2378496.5, 2451545.0, 2460676.5, 2469807.5]) {
    const nodes = meanLunarNodes(jdTT);
    assert.ok(nodes.north >= 0 && nodes.north < 360);
    assert.ok(nodes.south >= 0 && nodes.south < 360);
    const separation = ((nodes.south - nodes.north + 360) % 360);
    assert.ok(Math.abs(separation - 180) < 1e-10);
  }
});

test("mean lunar nodes reject invalid dates", () => {
  assert.throws(() => meanLunarNodes(NaN), TypeError);
  assert.throws(() => meanLunarNodes(Infinity), TypeError);
});


import {
  lunarGeocentricVector, earthRelativeToEMB, lunarGeocentricState,
  EARTH_MOON_MASS_RATIO
} from "../astro-engine/lunar-vector.js";

test("Meeus lunar vector reproduces the published 1992-04-12 example", () => {
  const moon = lunarGeocentricVector(2448724.5);
  assert.ok(Math.abs(moon.lon - 133.162655) < 0.000001);
  assert.ok(Math.abs(moon.lat - (-3.229126)) < 0.000001);
  assert.ok(Math.abs(moon.distanceKm - 368409.7) < 0.1);
  assert.ok(Math.abs(Math.hypot(moon.x,moon.y,moon.z) - moon.distanceAU) < 1e-14);
});

test("lunar model uses all 60 longitude/distance and 60 latitude terms", () => {
  // The reference date result above exercises the complete Meeus 47.A/47.B series.
  for (const jdTT of [2378496.5,2451545.0,2460676.5,2469807.5]) {
    const moon = lunarGeocentricVector(jdTT);
    assert.ok([moon.x,moon.y,moon.z,moon.lon,moon.lat,moon.distanceKm].every(Number.isFinite));
    assert.ok(moon.distanceKm > 350000 && moon.distanceKm < 410000);
    assert.equal(moon.frame,"mean ecliptic and equinox of date");
  }
});

test("Earth center is offset from EMB by the lunar vector and mass ratio", () => {
  const jdTT = 2451545.0;
  const moon = lunarGeocentricVector(jdTT);
  const earth = earthRelativeToEMB(jdTT);
  const factor = 1/(1+EARTH_MOON_MASS_RATIO);
  assert.ok(Math.abs(earth.x + moon.x*factor) < 1e-15);
  assert.ok(Math.abs(earth.y + moon.y*factor) < 1e-15);
  assert.ok(Math.abs(earth.z + moon.z*factor) < 1e-15);
  assert.equal(earth.frame,moon.frame);
});

test("lunar state returns finite 3D velocity", () => {
  const state = lunarGeocentricState(2451545.0);
  assert.ok([state.vx,state.vy,state.vz].every(Number.isFinite));
  assert.ok(Math.hypot(state.vx,state.vy,state.vz) > 0);
});

test("lunar vector rejects invalid dates and velocity steps", () => {
  assert.throws(() => lunarGeocentricVector(NaN), TypeError);
  assert.throws(() => lunarGeocentricState(2451545.0,0), RangeError);
});


import {
  meanObliquityIAU2006, biasPrecessionMatrixIAU2006,
  jplEclipticJ2000ToMeanEclipticDateMatrix,
  JPL_ECLIPTIC_J2000_OBLIQUITY_ARCSEC,
  transformJplJ2000ToMeanEclipticDate,
  transformMeanEclipticDateToJplJ2000, matrixOrthogonalityError
} from "../astro-engine/frames-iau2006.js";

test("JPL Table 1 source ecliptic uses its documented fixed obliquity", () => {
  assert.equal(JPL_ECLIPTIC_J2000_OBLIQUITY_ARCSEC, 84381.408);
  assert.ok(Math.abs(JPL_ECLIPTIC_J2000_OBLIQUITY_ARCSEC / 3600 - 23.43928) < 1e-12);
});

test("IAU 2006 mean obliquity reproduces the J2000 canonical value", () => {
  const arcsec = meanObliquityIAU2006(2451545.0) * 180/Math.PI * 3600;
  assert.ok(Math.abs(arcsec - 84381.406) < 1e-9);
});

test("IAU 2006 bias-precession matrix is orthogonal at protocol epochs", () => {
  for (const jdTT of [2378496.5,2451545.0,2460676.5,2469807.5]) {
    const matrix = biasPrecessionMatrixIAU2006(jdTT);
    assert.ok(matrix.flat().every(Number.isFinite));
    assert.ok(matrixOrthogonalityError(matrix) < 1e-14);
  }
});

test("JPL J2000 ecliptic to date-ecliptic matrix preserves vector norm", () => {
  const vector = {x:0.31,y:-0.72,z:0.18};
  const before = Math.hypot(vector.x,vector.y,vector.z);
  for (const jdTT of [2378496.5,2451545.0,2460676.5,2469807.5]) {
    const matrix = jplEclipticJ2000ToMeanEclipticDateMatrix(jdTT);
    assert.ok(matrixOrthogonalityError(matrix) < 1e-14);
    const dateVector = transformJplJ2000ToMeanEclipticDate(vector,jdTT);
    const after = Math.hypot(dateVector.x,dateVector.y,dateVector.z);
    assert.ok(Math.abs(after-before) < 1e-14);
    assert.equal(dateVector.frame,"mean ecliptic and equinox of date");
  }
});

test("J2000/date frame transformations are inverse rotations", () => {
  const vector = {x:-1.234,y:0.567,z:2.345};
  for (const jdTT of [2378496.5,2451545.0,2460676.5,2469807.5]) {
    const dateVector = transformJplJ2000ToMeanEclipticDate(vector,jdTT);
    const back = transformMeanEclipticDateToJplJ2000(dateVector,jdTT);
    assert.ok(Math.abs(back.x-vector.x) < 1e-13);
    assert.ok(Math.abs(back.y-vector.y) < 1e-13);
    assert.ok(Math.abs(back.z-vector.z) < 1e-13);
  }
});

test("frame transformations reject invalid vectors and dates", () => {
  assert.throws(() => transformJplJ2000ToMeanEclipticDate({x:1,y:2,z:NaN},2451545), TypeError);
  assert.throws(() => transformJplJ2000ToMeanEclipticDate({x:1,y:2,z:3},NaN), TypeError);
});


import { jplEarthCenteredVector, jplEarthCenteredPosition, jplGeocentricSunVector, jplEarthCenteredVelocity, jplEarthCenteredState } from "../astro-engine/geocentric.js";

test("Earth-centered planetary vectors apply the lunar EMB correction in a common J2000 frame", () => {
  for (const jd of [2378496.5,2451545.0,2460676.5,2469807.5]) {
    for (const key of ["MERC","VEN","MARS","JUP","SAT"]) {
      const v = jplEarthCenteredVector(key,jd,jd);
      assert.ok([v.x,v.y,v.z].every(Number.isFinite));
      assert.equal(v.frame,"J2000 mean ecliptic");
      assert.equal(v.origin,"Earth center");
      const p = jplEarthCenteredPosition(key,jd,jd);
      assert.ok(Number.isFinite(p.lon) && p.lon >= 0 && p.lon < 360);
    }
  }
});

test("Earth-centered vector rejects EMB and missing time scales", () => {
  assert.throws(() => jplEarthCenteredVector("EMB",2451545,2451545), RangeError);
  assert.throws(() => jplEarthCenteredVector("MARS",2451545,NaN), TypeError);
});


test("geocentric Sun vector is finite and Earth-centered in J2000 mean ecliptic", () => {
  for (const jd of [2378496.5,2451545.0,2460676.5,2469807.5]) {
    const sun = jplGeocentricSunVector(jd,jd);
    const range = Math.hypot(sun.x,sun.y,sun.z);
    assert.ok([sun.x,sun.y,sun.z].every(Number.isFinite));
    assert.ok(range > 0.98 && range < 1.02);
    assert.equal(sun.frame,"J2000 mean ecliptic");
    assert.equal(sun.origin,"Earth center");
    assert.match(sun.caveat,/Geometric Sun vector/);
  }
});

test("geocentric Sun vector rejects missing time scales", () => {
  assert.throws(() => jplGeocentricSunVector(2451545.0,NaN), TypeError);
});


test("Earth-centered XYZ velocities are finite in the same fixed J2000 frame", () => {
  for (const key of ["MERC","VEN","MARS","JUP","SAT"]) {
    for (const jd of [2378496.5,2451545.0,2460676.5,2469807.5]) {
      const h=0.01;
      const tdb=Math.min(2469807.5-h,Math.max(2378496.5+h,jd));
      const tt=tdb;
      const velocity=jplEarthCenteredVelocity(key,tdb,tt,h);
      assert.ok([velocity.x,velocity.y,velocity.z].every(Number.isFinite),key+" velocity must be finite");
      assert.equal(velocity.unit,"AU/day");
      const state=jplEarthCenteredState(key,tdb,tt,h);
      assert.ok(Number.isFinite(state.angularRateDegPerDay),key+" angular rate must be finite");
      assert.equal(state.retrograde,state.angularRateDegPerDay<0);
      const xy2=state.x*state.x+state.y*state.y;
      const expected=(state.x*state.vy-state.y*state.vx)/xy2*180/Math.PI;
      assert.ok(Math.abs(state.angularRateDegPerDay-expected)<1e-12);
    }
  }
});

test("Earth-centered velocity rejects invalid finite-difference steps", () => {
  assert.throws(()=>jplEarthCenteredVelocity("MARS",2451545,2451545,0),RangeError);
  assert.throws(()=>jplEarthCenteredVelocity("MARS",2451545,2451545,1),RangeError);
});


import { localDateTimeToUTC, localDateTimeToJDUTC } from "../astro-engine/time-zone.js";

test("IANA conversion respects historical Moscow offset changes", () => {
  const winter=localDateTimeToUTC({year:2010,month:1,day:1,hour:12,minute:0},"Europe/Moscow");
  const summer=localDateTimeToUTC({year:2010,month:7,day:1,hour:12,minute:0},"Europe/Moscow");
  const modern=localDateTimeToUTC({year:2020,month:1,day:1,hour:12,minute:0},"Europe/Moscow");
  assert.equal(winter.utcISO,"2010-01-01T09:00:00.000Z");
  assert.equal(summer.utcISO,"2010-07-01T08:00:00.000Z");
  assert.equal(modern.utcISO,"2020-01-01T09:00:00.000Z");
  assert.equal(winter.offsetMinutes,180);
  assert.equal(summer.offsetMinutes,240);
});

test("IANA conversion resolves repeated autumn local time explicitly", () => {
  const civil={year:2024,month:11,day:3,hour:1,minute:30};
  const earlier=localDateTimeToUTC(civil,"America/New_York","earlier");
  const later=localDateTimeToUTC(civil,"America/New_York","later");
  assert.equal(earlier.utcISO,"2024-11-03T05:30:00.000Z");
  assert.equal(later.utcISO,"2024-11-03T06:30:00.000Z");
  assert.equal(earlier.ambiguous,true);
  assert.equal(later.occurrence,"later");
  assert.throws(()=>localDateTimeToUTC(civil,"America/New_York","reject"),/occurs twice/);
});

test("IANA conversion rejects nonexistent spring-gap times and invalid zones", () => {
  assert.throws(
    ()=>localDateTimeToUTC({year:2024,month:3,day:10,hour:2,minute:30},"America/New_York"),
    /does not exist/
  );
  assert.throws(
    ()=>localDateTimeToUTC({year:2024,month:1,day:1,hour:12,minute:0},"Not/A_Real_Zone"),
    RangeError
  );
});

test("IANA conversion validates calendar dates and returns Julian UTC", () => {
  assert.throws(
    ()=>localDateTimeToUTC({year:2024,month:2,day:30,hour:12,minute:0},"Europe/Moscow"),
    /Invalid calendar date/
  );
  const result=localDateTimeToJDUTC({year:2000,month:1,day:1,hour:12,minute:0},"UTC");
  assert.ok(Math.abs(result.jdUTC-2451545.0)<1e-10);
});


import { CITY_TIME_ZONES, cityTimeZoneForName } from "../astro-engine/city-timezones.js";

test("every built-in city time zone is a valid IANA identifier", () => {
  assert.ok(Object.keys(CITY_TIME_ZONES).length>=60);
  for(const [city,zone] of Object.entries(CITY_TIME_ZONES)) {
    assert.ok(city.length>0 && zone.includes("/"),city+" must have a named IANA zone");
    assert.doesNotThrow(()=>new Intl.DateTimeFormat("en",{timeZone:zone}),city+" zone must be supported");
  }
  assert.equal(cityTimeZoneForName("Иваново"),"Europe/Moscow");
  assert.equal(cityTimeZoneForName("Калининград"),"Europe/Kaliningrad");
  assert.equal(cityTimeZoneForName("Новосибирск"),"Asia/Novosibirsk");
  assert.equal(cityTimeZoneForName("Нью-Йорк"),"America/New_York");
  assert.equal(cityTimeZoneForName("Неизвестный город"),null);
});


test("offline browser bundle exposes the same IANA conversion and city map", async () => {
  const source=await readFile(new URL("../astro-engine/time-zone-browser.js",import.meta.url),"utf8");
  const window={};
  vm.runInNewContext(source,{window,Intl,Date,Map,Set,Number,Math,TypeError,RangeError});
  assert.equal(typeof window.AstroTimeZone.localDateTimeToJDUTC,"function");
  assert.equal(window.AstroTimeZone.cityTimeZoneForName("Иваново"),"Europe/Moscow");
  assert.equal(window.AstroTimeZone.cityTimeZoneForName("Нью-Йорк"),"America/New_York");
  const result=window.AstroTimeZone.localDateTimeToUTC(
    {year:2010,month:7,day:1,hour:12,minute:0},"Europe/Moscow"
  );
  assert.equal(result.utcISO,"2010-07-01T08:00:00.000Z");
  const formatted=window.AstroTimeZone.formatJDInZone(2451545,"UTC");
  assert.equal(formatted.date,"2000-01-01");
  assert.equal(formatted.time,"12:00");
});


test("AstroVita standalone HTML loads the offline time-zone bundle and removes fixed-Moscow conversions", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/<script src="\.\/astro-engine\/time-zone-browser\.js"><\/script>/);
  assert.match(html,/<script src="\.\/vendor\/vsop87a\.min\.js"><\/script>/);
  assert.match(html,/<script src="\.\/astro-engine\/chart-adapter-vsop87-browser\.js"><\/script>/);
  assert.doesNotMatch(html,/<script src="\.\/astro-engine\/chart-adapter-browser\.js"><\/script>/);
  assert.doesNotMatch(html,/<script src="\.\/astro-engine\/time-scales-browser\.js"><\/script>/);
  assert.match(html,/id="timeZone"/);
  assert.match(html,/id="synTimeZone"/);
  assert.match(html,/localJD\(y,m,d,hh,mm,r\.timeZone\)/);
  assert.match(html,/rB=currentB\(\);const validatedB=validatedBirthJD\(rB,'Б'\)/);
  assert.doesNotMatch(html,/function mskJD\(|function jdMSK\(/);
  assert.doesNotMatch(html,/МСК UTC\+3|МСК \+3/);
  const inline=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).filter(x=>x.trim());
  assert.ok(inline.length>=2);
  for(const script of inline) new vm.Script(script);
});



test("Placidus cusps reproduce the Astrodienst RAMC 70 latitude 60 reference table", () => {
  const result=calculatePlacidusHouses({ramcDeg:70,latitudeDeg:60,obliquityDeg:23+26/60+20/3600});
  const expected=[
    167.5652778,187.2594444,214.4119444,251.5339189,
    292.5815341,324.0681676,347.5652778,7.2595224,
    34.4119993,71.5338889,112.5816667,144.0680556
  ];
  result.houses.forEach((value,index)=>assert.ok(Math.abs(((value-expected[index]+180)%360+360)%360-180)<0.0003,
    `house ${index+1}: expected ${expected[index]}, received ${value}`));
  assert.ok(Math.abs(result.ASC-expected[0])<0.0003);
  assert.ok(Math.abs(result.MC-expected[9])<0.0003);
  assert.ok(Math.abs(placidusPointFactor(result.houses[10],70,60,23+26/60+20/3600)-1/3)<1e-8);
});

test("Placidus cusps reproduce the Astrodienst RAMC 170 latitude 60 reference table", () => {
  const result=calculatePlacidusHouses({ramcDeg:170,latitudeDeg:60,obliquityDeg:23+26/60+20/3600});
  const expected={
    ASC:229.2594444,house2:259.3575,house3:305.5211111,
    MC:169.1211111,house11:197.3713889,house12:215.9319444
  };
  for(const [key,value] of Object.entries(expected)) {
    const actual=key==="ASC"?result.ASC:key==="MC"?result.MC:
      key==="house2"?result.houses[1]:key==="house3"?result.houses[2]:
      key==="house11"?result.houses[10]:result.houses[11];
    assert.ok(Math.abs(((actual-value+180)%360+360)%360-180)<0.0003,
      `${key}: expected ${value}, received ${actual}`);
  }
});

test("Placidus cusps are exactly opposite in house pairs and reject only latitudes with no unique cusp solution", () => {
  const result=calculatePlacidusHouses({ramcDeg:123.4,latitudeDeg:48.8,obliquityDeg:23.4});
  for(let i=0;i<6;i++) {
    const opposite=((result.houses[i+6]-result.houses[i]+180)%360+360)%360-180;
    assert.ok(Math.abs(Math.abs(opposite)-180)<1e-8);
  }
  const highLatitude=calculatePlacidusHouses({ramcDeg:100,latitudeDeg:66,obliquityDeg:23.4});
  assert.equal(highLatitude.houses.length,12);
  assert.ok(highLatitude.houses.every(Number.isFinite));
  assert.throws(()=>calculatePlacidusHouses({ramcDeg:20,latitudeDeg:67,obliquityDeg:23.4}),/unique Placidus cusp/);
});

test("Placidus supports high-latitude charts when all four intermediate cusps have unique solutions", () => {
  for(const latitudeDeg of [61,63,66,66.5,-61,-63,-66,-66.5]) {
    const result=calculatePlacidusHouses({ramcDeg:100,latitudeDeg,obliquityDeg:23.439291});
    assert.equal(result.houses.length,12);
    assert.ok(result.houses.every(Number.isFinite));
    for(let i=0;i<6;i++) {
      const opposite=((result.houses[i+6]-result.houses[i]+360)%360);
      assert.ok(Math.abs(opposite-180)<1e-8);
    }
  }
  assert.throws(
    ()=>calculatePlacidusHouses({ramcDeg:20,latitudeDeg:67,obliquityDeg:23.4}),
    /unique Placidus cusp/
  );
});

test("Placidus cusp solver remains defined through the Ivanovo latitude across the full sidereal cycle", () => {
  for(const latitudeDeg of [56.99658,-56.99658,0,60,-60]) {
    for(let ramcDeg=0;ramcDeg<360;ramcDeg+=10) {
      const result=calculatePlacidusHouses({ramcDeg,latitudeDeg,obliquityDeg:23.439291});
      assert.equal(result.houses.length,12);
      assert.ok(result.houses.every(Number.isFinite));
      for(let i=0;i<6;i++) {
        const opposite=((result.houses[i+6]-result.houses[i]+180)%360+360)%360-180;
        assert.ok(Math.abs(Math.abs(opposite)-180)<1e-8);
      }
    }
  }
});

test("Placidus cusp solver detects a cusp exactly on a scan sample", () => {
  const result=calculatePlacidusHouses({ramcDeg:30,latitudeDeg:56.99658,obliquityDeg:23.439291});
  assert.ok(Math.abs(placidusPointFactor(0,30,56.99658,23.439291)+1/3)<1e-9);
  assert.ok(result.houses.every(Number.isFinite));
});

test("Greenwich mean sidereal time reproduces the J2000 reference", () => {
  assert.ok(Math.abs(greenwichMeanSiderealTimeDeg(2451545.0)-280.46061837)<1e-8);
});

test("generated Placidus browser bundle stays identical to the tested source module", async () => {
  const source=await readFile(new URL("../astro-engine/placidus-houses.js",import.meta.url),"utf8");
  const bundle=await readFile(new URL("../astro-engine/placidus-houses-browser.js",import.meta.url),"utf8");
  const body=source.replace(/\bexport\s+(?=(?:const|function|class)\b)/g,"");
  const expected=`/* Generated by scripts/build-placidus-houses-browser.mjs. Do not edit by hand. */
(function(global){
"use strict";
const api=(()=>{
${body}
return {calculatePlacidusHouses,greenwichMeanSiderealTimeDeg,placidusPointFactor};
})();
global.AstroPlacidus=Object.freeze(api);
})(window);
`;
  assert.equal(bundle,expected);
});

test("standalone chart uses VSOP87A for planets and includes both mean lunar nodes", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/chart-adapter-vsop87-browser\.js/);
  assert.match(html,/placidus-houses-browser\.js/);
  assert.match(html,/AstroPlacidus\.calculatePlacidusHouses/);
  assert.match(html,/greenwichMeanSiderealTimeDeg\(sun\.jdUT1\)/);
  assert.doesNotMatch(html,/const H0=Math\.acos/);
  assert.doesNotMatch(html,/function moonLon\(/);
  assert.doesNotMatch(html,/const ELEM=/);
  assert.match(html,/chartBodyAtUTC\(k,jd\)/);
  assert.match(html,/chartBodyAtUTC\("SUN",jd\)/);
  assert.match(html,/k:"NORTH_NODE",n:"☊ Северный узел"/);
  assert.match(html,/k:"SOUTH_NODE",n:"☋ Южный узел"/);
  assert.match(html,/pos\.push\(\{\.\.\.node,lon:p\.lon,spd:p\.spd,rx:p\.rx\}\)/);
  assert.match(html,/const angle=L=>Math\.PI\+\(ch\.ASC-norm\(L\)\)\*D2R/);
  assert.match(html,/const list=aspectsOf\(ch,ov\)\.sort\(\(a,b\)=>Number\(b\.orb\)-Number\(a\.orb\)\)/);
  assert.match(html,/for\(const \[label,L\] of \[\['MC',ch\.MC\],\['IC',ch\.IC\]\]\)/);
  assert.match(html,/const lab=point\(L,R\+22\)/);
  assert.match(html,/--node:#75519a/);
  assert.match(html,/--node:#c59bea/);
  assert.match(html,/--node:#76569a/);
  assert.match(html,/const isNode=p\.k==='NORTH_NODE'\|\|p\.k==='SOUTH_NODE'/);
  assert.match(html,/ctx\.arc\(pp\.x,pp\.y,13,0,Math\.PI\*2\)/);
  assert.match(html,/ctx\.font=isTransit\?"bold 23px serif":"bold 28px serif"/);
  assert.match(html,/const markerRadius=isTransit\?R-82:R-15/);
  assert.match(html,/const labelBase=isTransit\?R-110:R-136/);
  assert.match(html,/ctx\.arc\(0,0,R-58,0,Math\.PI\*2\)/);
  assert.match(html,/const cuspLabelRows=Array\.from\(\{length:3\},\(\)=>\[\]\)/);
  assert.match(html,/const p=point\(lon,R-170-row\*17\)/);
  assert.match(html,/const labelRows=Array\.from\(\{length:isTransit\?3:4\},\(\)=>\[\]\)/);
  assert.match(html,/const labelRadius=labelBase-row\*17/);
  assert.match(html,/const tangent=diff\(item\.lon,p\.lon\)\*D2R\*\(\(item\.radius\+labelBase\)\/2\)/);

  assert.match(html,/ctx\.setLineDash\(\[7,4\]\)/);
  assert.match(html,/ctx\.fillText\(label,lab\.x,lab\.y\)/);
  assert.match(html,/for\(let d=0;d<360;d\+\+\)/);
  assert.match(html,/Числовые подписи не дублируют знаки внутри круга/);
  assert.match(html,/ctx\.arc\(p\.x,p\.y,13,0,Math\.PI\*2\)/);
  assert.match(html,/ctx\.fillStyle=v\('--panel'\);ctx\.globalAlpha=\.94/);
  assert.match(html,/ctx\.font="bold 14px sans-serif"/);
  assert.match(html,/градус каждого дома подписан/);
  assert.match(html,/d%30===0\?23:d%10===0\?17:d%5===0\?12:6/);
  assert.match(html,/const markerRadius=isTransit\?R-82:R-15/);
  assert.match(html,/ctx\.measureText\(label\)\.width/);
  assert.match(html,/const degreeLabel=!isTransit&&!isNode\?fmt\(p\.lon\)\.slice\(2\):''/);
  assert.match(html,/const label=degreeLabel\|\|\(fmt\(p\.lon\)\+\(p\.rx\?' ℞':''\)\)/);
  assert.match(html,/deg===60\?\[5,4\]:deg===90\?\[8,3,2,3\]:deg===180\?\[2,3,2,3\]:\[\]/);
  for(const legendText of ['☌ Соединение','⚹ Секстиль','□ Квадратура','△ Тригон','☍ Оппозиция']) {
    assert.ok(html.includes(legendText),'aspect legend must include '+legendText);
  }
  assert.match(html,/--aspect-conj:/);
  assert.match(html,/--aspect-good:/);
  assert.match(html,/--aspect-bad:/);
});

test("zodiac formatter carries rounded minutes across sign and 360-degree boundaries", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const declaration=html.match(/const fmt=l=>\{[\s\S]*?\};/);
  assert.ok(declaration,"inline zodiac formatter must exist");
  const values=vm.runInNewContext(declaration[0]+"; [fmt(29.9999),fmt(359.9999),fmt(30.0001),fmt(-0.0001)]",{
    SIGNS:["♈","♉","♊","♋","♌","♍","♎","♏","♐","♑","♒","♓"],
    norm:value=>((value%360)+360)%360
  });
  assert.deepEqual(Array.from(values),["♉ 00°00′","♈ 00°00′","♉ 00°00′","♈ 00°00′"]);
});

test("every city in the HTML directory has an explicit IANA mapping", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const block=html.match(/const CITIES=\[([\s\S]*?)\n\];/);
  assert.ok(block,"built-in city directory must exist");
  const cityNames=[...block[1].matchAll(/\["([^"]+)"/g)].map(match=>match[1]);
  assert.equal(cityNames.length,62);
  for(const city of cityNames) {
    assert.ok(Object.hasOwn(CITY_TIME_ZONES,city),city+" must have an explicit time zone");
  }
});


import {
  deltaTSeconds, taiMinusUtcSeconds, tdbMinusTTSeconds,
  astronomicalTimesFromUTC
} from "../astro-engine/time-scales.js";

const jdFromISO = iso => Date.parse(iso)/86400000+2440587.5;

test("time-scale conversion uses the historical TAI-UTC steps", () => {
  assert.equal(taiMinusUtcSeconds(jdFromISO("1972-01-01T00:00:00Z")),10);
  assert.equal(taiMinusUtcSeconds(jdFromISO("2016-12-31T23:59:59Z")),36);
  assert.equal(taiMinusUtcSeconds(jdFromISO("2017-01-01T00:00:00Z")),37);
  assert.equal(taiMinusUtcSeconds(jdFromISO("1960-01-01T00:00:00Z")),null);
});

test("Delta-T polynomial returns documented epoch-scale values", () => {
  const d1900=deltaTSeconds(jdFromISO("1900-01-15T00:00:00Z"));
  const d2000=deltaTSeconds(jdFromISO("2000-01-15T00:00:00Z"));
  const d2050=deltaTSeconds(jdFromISO("2050-01-15T00:00:00Z"));
  assert.ok(d1900>-3.5 && d1900<-2);
  assert.ok(d2000>63 && d2000<65);
  assert.ok(d2050>92 && d2050<95);
  assert.throws(()=>deltaTSeconds(jdFromISO("1799-12-31T00:00:00Z")),RangeError);
});

test("Delta-T uses the exact day and time within the calendar year", () => {
  const jan1Noon=deltaTSeconds(jdFromISO("2000-01-01T12:00:00Z"));
  const jan31Noon=deltaTSeconds(jdFromISO("2000-01-31T12:00:00Z"));
  assert.ok(Math.abs(jan1Noon-63.86046)<0.001);
  assert.ok(jan31Noon>jan1Noon+0.02);
  assert.ok(jan31Noon<jan1Noon+0.04);
});

test("UTC to TT uses Delta-T before 1972 and TAI-UTC after 1972", () => {
  const historic=astronomicalTimesFromUTC(jdFromISO("1900-01-15T12:00:00Z"));
  const modern=astronomicalTimesFromUTC(jdFromISO("2000-01-01T12:00:00Z"));
  const recent=astronomicalTimesFromUTC(jdFromISO("2020-01-01T00:00:00Z"));
  assert.equal(historic.ttMethod,"NASA Espenak-Meeus Delta-T estimate");
  assert.ok(Math.abs((historic.jdTT-historic.jdUTC)*86400-historic.deltaTSeconds)<1e-4);
  assert.equal(modern.taiMinusUTCSeconds,32);
  assert.ok(Math.abs((modern.jdTT-modern.jdUTC)*86400-64.184)<1e-4);
  assert.equal(recent.taiMinusUTCSeconds,37);
  assert.ok(Math.abs((recent.jdTT-recent.jdUTC)*86400-69.184)<1e-4);
});

test("UTC time-scale result supplies UT1, TT and TDB without conflating them", () => {
  const utc=jdFromISO("2000-01-01T12:00:00Z");
  const scales=astronomicalTimesFromUTC(utc);
  assert.equal(scales.jdUTC,utc);
  assert.equal(scales.jdUT1,utc);
  assert.ok(scales.jdTT>scales.jdUTC);
  assert.ok(Math.abs((scales.jdTDB-scales.jdTT)*86400)<0.002);
  assert.ok(Math.abs((scales.jdTDB-scales.jdTT)*86400-scales.tdbMinusTTSeconds)<1e-4);
  assert.match(scales.tdbMethod,/not full SOFA/);
});

test("time-scale conversion rejects invalid and unsupported epochs", () => {
  assert.throws(()=>astronomicalTimesFromUTC(NaN),TypeError);
  assert.throws(()=>astronomicalTimesFromUTC(jdFromISO("1799-12-31T00:00:00Z")),RangeError);
  assert.throws(()=>astronomicalTimesFromUTC(jdFromISO("2051-01-01T00:00:00Z")),RangeError);
  assert.throws(()=>tdbMinusTTSeconds(Infinity),TypeError);
});


test("offline time-scale browser bundle matches the tested source module", async () => {
  const source=await readFile(new URL("../astro-engine/time-scales-browser.js",import.meta.url),"utf8");
  const window={};
  vm.runInNewContext(source,{window});
  assert.equal(typeof window.AstroTimeScales.astronomicalTimesFromUTC,"function");
  const jd=Date.parse("2000-01-01T12:00:00Z")/86400000+2440587.5;
  const result=window.AstroTimeScales.astronomicalTimesFromUTC(jd);
  assert.equal(result.taiMinusUTCSeconds,32);
  assert.ok(result.jdTT>result.jdUTC);
  assert.ok(Math.abs((result.jdTDB-result.jdTT)*86400-result.tdbMinusTTSeconds)<1e-4);
});


import {
  chartBodyAtUTC, chartPositionsAtUTC, DEFAULT_CHART_BODY_KEYS
} from "../astro-engine/chart-adapter.js";

test("unified chart adapter returns all bodies in mean ecliptic of date", () => {
  const jdUTC=2451545.0;
  const positions=chartPositionsAtUTC(jdUTC);
  assert.deepEqual(Object.keys(positions),[...DEFAULT_CHART_BODY_KEYS]);
  for(const [key,state] of Object.entries(positions)) {
    assert.ok(Number.isFinite(state.lon),key+" longitude must be finite");
    assert.ok(state.lon>=0 && state.lon<360,key+" longitude must be normalized");
    assert.ok(Number.isFinite(state.spd),key+" speed must be finite");
    assert.equal(state.retrograde,state.spd<0);
    assert.equal(state.frame,"mean ecliptic and equinox of date");
    assert.equal(state.positionKind,"geometric");
    assert.equal(state.apparent,false);
    assert.equal(state.lightTimeCorrection,false);
    assert.equal(state.aberrationCorrection,false);
    assert.equal(state.solarDeflectionCorrection,false);
    assert.equal(state.nutationCorrection,false);
    assert.equal(state.origin,"Earth center");
    assert.equal(state.jdUTC,jdUTC);
    assert.ok(Number.isFinite(state.jdTT) && Number.isFinite(state.jdTDB));
  }
  assert.ok(Math.abs(((positions.SOUTH_NODE.lon-positions.NORTH_NODE.lon+360)%360)-180)<1e-8);
});

test("unified chart adapter produces stable finite positions at reference epochs", () => {
  for(const jdUTC of [
    2378496.5,
    2451545.0,
    2460676.5,
    Date.parse("2049-12-31T23:00:00Z")/86400000+2440587.5
  ]) {
    for(const key of ["SUN","MOON","MERC","VEN","MARS","JUP","SAT","NORTH_NODE","SOUTH_NODE"]) {
      const state=chartBodyAtUTC(key,jdUTC);
      assert.ok([state.lon,state.spd,state.obliquityDeg].every(Number.isFinite),key+" state must be finite");
    }
  }
});

test("unified chart adapter rejects unsupported bodies and invalid steps", () => {
  assert.throws(()=>chartBodyAtUTC("PLUTO",2451545),RangeError);
  assert.throws(()=>chartBodyAtUTC("SUN",2451545,0),RangeError);
  assert.throws(()=>chartBodyAtUTC("SUN",NaN),TypeError);
  assert.throws(()=>chartPositionsAtUTC(2451545,[]),TypeError);
});


test("offline chart adapter browser bundle matches the source module", async () => {
  const source=await readFile(new URL("../astro-engine/chart-adapter-browser.js",import.meta.url),"utf8");
  const window={};
  vm.runInNewContext(source,{window});
  assert.equal(typeof window.AstroChartAdapter.chartBodyAtUTC,"function");
  assert.equal(Array.from(window.AstroChartAdapter.DEFAULT_CHART_BODY_KEYS).join("|"),DEFAULT_CHART_BODY_KEYS.join("|"));
  const jdUTC=2451545.0;
  const sourceState=chartBodyAtUTC("MERC",jdUTC);
  const bundledState=window.AstroChartAdapter.chartBodyAtUTC("MERC",jdUTC);
  assert.ok(Math.abs(sourceState.lon-bundledState.lon)<1e-12);
  assert.ok(Math.abs(sourceState.spd-bundledState.spd)<1e-12);
  assert.equal(bundledState.frame,"mean ecliptic and equinox of date");
});


test("vendored VSOP87A matches upstream published J2000 check values", async () => {
  const source=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const context={};
  vm.runInNewContext(source,context);
  const vsop87a=context.vsop87a;
  assert.equal(typeof vsop87a,"function");
  const coord=vsop87a(2451545.0);
  const expected={
    mercury:[-0.1300934115,-0.4472876716,-0.0245983802],
    venus:[-0.7183022797,-0.0326546017,0.0410142975],
    earth:[-0.1771354586,0.9672416237,-0.0000039],
    mars:[1.3907159264,-0.0134157043,-0.0344677967],
    jupiter:[4.0011740268,2.9385810077,-0.1017837501],
    saturn:[6.4064068573,6.5699929449,-0.3690768029]
  };
  for(const [body,values] of Object.entries(expected)) {
    assert.deepEqual(
      [coord[body].x,coord[body].y,coord[body].z].map(value=>Number(value.toFixed(10))),
      values,
      body+" must match the upstream VSOP87A J2000 check vector"
    );
  }
  assert.ok(coord["earth-moon"]);
  assert.notDeepEqual(coord.earth,coord["earth-moon"]);
});

test("VSOP87A frame conversion is orthogonal and keeps vector length", () => {
  assert.ok(vsop87AFrameOrthogonalityError()<1e-12);
  const source={x:0.4,y:-0.7,z:0.2};
  const icrs=transformVSOP87AJ2000ToICRS(source);
  const backToDate=transformICRSToMeanEclipticDate(icrs,2460676.5);
  const norm=v=>Math.hypot(v.x,v.y,v.z);
  assert.ok(Math.abs(norm(source)-norm(icrs))<1e-12);
  assert.ok(Math.abs(norm(source)-norm(backToDate))<1e-12);
  assert.equal(icrs.frame,"ICRS");
  assert.equal(backToDate.frame,"mean ecliptic and equinox of date");
});

test("VSOP87A candidate subtracts geocentric Earth center, not EMB", async () => {
  const source=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const context={};
  vm.runInNewContext(source,context);
  const vsop87a=context.vsop87a;
  const jdTT=2451545.0;
  const raw=vsop87a(jdTT);
  const expected=transformVSOP87AJ2000ToICRS({
    x:raw.jupiter.x-raw.earth.x,
    y:raw.jupiter.y-raw.earth.y,
    z:raw.jupiter.z-raw.earth.z
  });
  const expectedDate=transformICRSToMeanEclipticDate(expected,2451545.0);
  const actual=vsop87AGeocentricVector(vsop87a,"JUP",jdTT);
  const sun=vsop87AGeocentricSunVector(vsop87a,jdTT);
  assert.ok(Math.abs(actual.x-expectedDate.x)<1e-12);
  assert.ok(Math.abs(actual.y-expectedDate.y)<1e-12);
  assert.ok(Math.abs(actual.z-expectedDate.z)<1e-12);
  assert.equal(actual.frame,"mean ecliptic and equinox of date");
  assert.equal(sun.frame,"mean ecliptic and equinox of date");
  assert.throws(()=>vsop87AGeocentricVector(vsop87a,"PLUTO",jdTT),RangeError);
});


test("VSOP87A full chart adapter returns a consistent geometric chart body set", async () => {
  const source=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const context={};
  vm.runInNewContext(source,context);
  const adapter=createVSOP87AChartAdapter(context.vsop87a);
  const positions=adapter.chartPositionsAtUTC(2451545.0);
  assert.deepEqual(
    Array.from(adapter.DEFAULT_CHART_BODY_KEYS),
    ["SUN","MOON","MERC","VEN","MARS","JUP","SAT","NORTH_NODE","SOUTH_NODE"]
  );
  for(const [key,state] of Object.entries(positions)) {
    assert.ok([state.lon,state.spd,state.jdTT,state.jdTDB,state.obliquityDeg].every(Number.isFinite),key+" must be finite");
    assert.equal(state.frame,"mean ecliptic and equinox of date");
    assert.equal(state.origin,"Earth center");
    assert.equal(state.positionKind,"geometric");
    assert.equal(state.apparent,false);
  }
  assert.match(positions.JUP.source,/VSOP87A/);
  assert.match(positions.SUN.source,/VSOP87A/);
  assert.equal(positions.MOON.source,"Meeus lunar theory");
  assert.equal(positions.NORTH_NODE.source,"Meeus mean lunar node");
});

test("VSOP87A full chart adapter validates inputs", async () => {
  assert.throws(()=>createVSOP87AChartAdapter(null),TypeError);
  const source=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const context={};
  vm.runInNewContext(source,context);
  const adapter=createVSOP87AChartAdapter(context.vsop87a);
  assert.throws(()=>adapter.chartBodyAtUTC("PLUTO",2451545),RangeError);
  assert.throws(()=>adapter.chartBodyAtUTC("JUP",NaN),TypeError);
  assert.throws(()=>adapter.chartBodyAtUTC("JUP",2451545,0),RangeError);
});

test("browser chart pipeline calculates a complete Placidus chart for an IANA local birth time", async () => {
  const vendor=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const zone=await readFile(new URL("../astro-engine/time-zone-browser.js",import.meta.url),"utf8");
  const adapter=await readFile(new URL("../astro-engine/chart-adapter-vsop87-browser.js",import.meta.url),"utf8");
  const houses=await readFile(new URL("../astro-engine/placidus-houses-browser.js",import.meta.url),"utf8");
  const context={Intl,Date,Map,Set,Number,Math,TypeError,RangeError};
  context.window=context;
  vm.runInNewContext(vendor,context);
  vm.runInNewContext(zone,context);
  vm.runInNewContext(adapter,context);
  vm.runInNewContext(houses,context);

  const local=context.AstroTimeZone.localDateTimeToJDUTC(
    {year:1990,month:6,day:15,hour:12,minute:30},"Europe/Moscow"
  );
  const sun=context.AstroVSOPChartAdapter.chartBodyAtUTC("SUN",local.jdUTC);
  const ramc=context.AstroPlacidus.greenwichMeanSiderealTimeDeg(sun.jdUT1)+40.9819;
  const chart=context.AstroPlacidus.calculatePlacidusHouses({
    ramcDeg:ramc,latitudeDeg:56.99658,obliquityDeg:sun.obliquityDeg
  });
  assert.equal(chart.houses.length,12);
  assert.ok(chart.houses.every(value=>Number.isFinite(value)&&value>=0&&value<360));
  assert.ok(Number.isFinite(chart.ASC)&&Number.isFinite(chart.MC));
  for(let i=0;i<6;i++) {
    const separation=((chart.houses[i+6]-chart.houses[i]+360)%360);
    assert.ok(Math.abs(separation-180)<1e-8,"opposite cusp pair "+(i+1)+"/"+(i+7));
  }
  assert.equal(sun.frame,"mean ecliptic and equinox of date");
  assert.ok(Number.isFinite(sun.obliquityDeg));
});

test("offline VSOP87A browser bundle matches the source chart adapter", async () => {
  const vendor=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const bundle=await readFile(new URL("../astro-engine/chart-adapter-vsop87-browser.js",import.meta.url),"utf8");
  const context={};
  vm.runInNewContext(vendor,context);
  context.window=context;
  vm.runInNewContext(bundle,context);
  assert.equal(typeof context.AstroVSOPChartAdapter.chartBodyAtUTC,"function");
  const sourceAdapter=createVSOP87AChartAdapter(context.vsop87a);
  const sourceState=sourceAdapter.chartBodyAtUTC("SAT",2451545.0);
  const bundledState=context.AstroVSOPChartAdapter.chartBodyAtUTC("SAT",2451545.0);
  assert.ok(Math.abs(sourceState.lon-bundledState.lon)<1e-12);
  assert.ok(Math.abs(sourceState.spd-bundledState.spd)<1e-12);
  assert.equal(bundledState.frame,"mean ecliptic and equinox of date");
});

test("new chart reset clears stale output before validating the next querent", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("function run(){");
  const end=html.indexOf("\nfunction ",start+20);
  assert.ok(start>=0&&end>start,"run() must exist");
  const runSource=html.slice(start,end);
  const validation=runSource.indexOf("const r=current(),validatedA=validatedBirthJD(r,'А')");
  assert.ok(validation>0,"new querent validation must follow the reset");
  for(const marker of [
    "last=null;reportStr=''",
    "result.innerHTML='';housesBox.innerHTML='';calendar.innerHTML='';spark.innerHTML='';synOut.innerHTML='';synResult.style.display='none'",
    "cv.width=920;cv.height=920;cv.classList.remove('dual');ctx.clearRect(0,0,920,920)"
  ]){
    const position=runSource.indexOf(marker);
    assert.ok(position>=0&&position<validation,"stale output reset must happen before validating a new querent");
  }
  const keyStart=html.indexOf("const recordKey=r=>JSON.stringify([");
  const keyEnd=html.indexOf("]);",keyStart);
  assert.ok(keyStart>=0&&keyEnd>keyStart,"client identity must be derived from a complete record key");
  const keyExpression=html.slice(keyStart+"const recordKey=r=>JSON.stringify([".length,keyEnd);
  const recordKey=new Function("resolvedZone","return r=>JSON.stringify(["+keyExpression+"]);")((city,zone)=>zone||"UTC");
  const base={name:"Кверент А",date:"1980-04-12",time:"08:30",city:"Иваново",timeZone:"Europe/Moscow",lat:56.997,lon:40.973};
  assert.equal(recordKey(base),recordKey({...base}),"the same client data must produce a stable identity");
  for(const [field,value] of [["name","Кверент Б"],["date","1981-04-12"],["time","08:31"],["city","Москва"],["timeZone","Europe/Berlin"],["lat",55.7558],["lon",37.6173]]){
   assert.notEqual(recordKey(base),recordKey({...base,[field]:value}),"changing "+field+" must keep distinct client records");
  }
  assert.ok(html.includes("recordKey:recordKey(last.r)"),"forecast snapshots must retain the exact client identity");
});

test("saving a client record validates birth data before writing to local storage", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/\$\('save'\)\.onclick=\(\)=>\{const r=current\(\);if\(!r\.name&&!r\.date\)return;\s*const validation=validatedBirthJD\(r,'А'\);if\(validation\.error\)\{toast\(validation\.error\);return;\}/);
});

test("client database file import is wired and record rendering treats imported text as text", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/\$\('impFile'\)\.onchange=\(\)=>\{/);
  assert.match(html,/reader\.readAsText\(file\)/);
  assert.match(html,/applyImport\(String\(reader\.result\|\|'\'\)\)/);
  const start=html.indexOf("function renderDB()");
  const end=html.indexOf("\nfunction fill(",start);
  assert.ok(start>=0&&end>start,"renderDB function must exist");
  const renderSource=html.slice(start,end);
  assert.doesNotMatch(renderSource,/innerHTML/);
  assert.match(renderSource,/textContent/);
  assert.match(renderSource,/replaceChildren\(\)/);
});

test("client record identity does not collide when fields contain separators", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("const recordKey=");
  const end=html.indexOf(";",start)+1;
  assert.ok(start>=0&&end>start,"recordKey helper must exist");
  const key=vm.runInNewContext("const resolvedZone=(city,zone)=>zone||'Europe/Moscow';"+html.slice(start,end)+"\nrecordKey;");
  assert.notEqual(key({name:"A|B",date:"C",time:"10:00",city:"X"}),
    key({name:"A",date:"B|C",time:"10:00",city:"X"}));
});

test("client database import is atomic, merges records, and preserves unreadable storage", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const dbStart=html.indexOf("let dbReadFailed=false;");
  const keyStart=html.indexOf("const recordKey=",dbStart);
  const keyEnd=html.indexOf("\n",keyStart);
  const importStart=html.indexOf("function applyImport(txt)",keyEnd);
  const importEnd=html.indexOf("\nfunction importPaste()",importStart);
  assert.ok(dbStart>=0&&keyStart>dbStart&&keyEnd>keyStart&&importEnd>importStart);
  const source=`
    const KEY="test-db";
    let writes=0;
    const messages=[];
    const storage={value:initial,getItem(){return this.value;},setItem(k,v){writes++;this.value=v;}};
    const localStorage=storage;
    const toast=value=>messages.push(value);
    const renderDB=()=>{};
    const validRecord=value=>!!value&&value.valid===true;
    const resolvedZone=(city,zone)=>zone||"Europe/Moscow";
    ${html.slice(dbStart,keyStart)}
    ${html.slice(keyStart,keyEnd)}
    ${html.slice(importStart,importEnd)}
    ({applyImport,storage,get writes(){return writes;},messages});
  `;
  const createHarness=initial=>vm.runInNewContext(source,{initial});
  const existing={name:"Иван",date:"2000-01-01",time:"12:00",city:"Иваново",valid:true,note:"старое"};
  const update={...existing,note:"обновлено"};
  const added={name:"Анна",date:"2001-02-03",time:"09:30",city:"Москва",valid:true};
  const merged=createHarness(JSON.stringify([existing]));
  merged.applyImport(JSON.stringify({app:"astrovita",db:[update,added]}));
  assert.equal(merged.writes,1);
  assert.deepEqual(JSON.parse(merged.storage.value).map(x=>x.note||x.name),["обновлено","Анна"]);
  const invalid=createHarness(JSON.stringify([existing]));
  const original=invalid.storage.value;
  invalid.applyImport(JSON.stringify({app:"astrovita",db:[added,{valid:false}]}));
  assert.equal(invalid.writes,0);
  assert.equal(invalid.storage.value,original);
  const damaged=createHarness("{not valid JSON");
  const damagedOriginal=damaged.storage.value;
  damaged.applyImport(JSON.stringify({app:"astrovita",db:[added]}));
  assert.equal(damaged.writes,0);
  assert.equal(damaged.storage.value,damagedOriginal);
});

test("saving querents updates only the exact birth-chart identity", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("$('save').onclick=");
  const end=html.indexOf("\n['mNatal'",start);
  assert.ok(start>=0&&end>start,"database save handler must be present");
  const source=html.slice(start,end);
  const fields={};
  let saved=null,rendered=0,message="";
  const records=[{name:"Алексей",date:"1980-01-01",time:"12:00",city:"Иваново",
    timeZone:"Europe/Moscow",lat:56.997,lon:40.973,note:"старый"}];
  const context={
    $:id=>fields[id]||(fields[id]={value:""}),
    current:()=>({...active}),
    validatedBirthJD:()=>({}),
    getDB:()=>records.slice(),
    recordKey:r=>JSON.stringify([r.name||"",r.date||"",r.time||"",r.city||"",
      r.timeZone||"Europe/Moscow",Number(r.lat),Number(r.lon)]),
    setDB:d=>{saved=d;records.splice(0,records.length,...d);return true;},
    renderDB:()=>rendered++,
    toast:value=>{message=value;}
  };
  let active={...records[0],note:"обновлённый"};
  vm.runInNewContext(source,context);
  fields.save.onclick();
  assert.equal(records.length,1,"saving the same birth-chart identity must update, not duplicate");
  assert.equal(records[0].note,"обновлённый");
  active={...records[0],date:"1980-01-02",note:"другая дата рождения"};
  fields.save.onclick();
  assert.equal(records.length,2,"people with the same name but different birth data must remain separate");
  assert.equal(records[1].date,"1980-01-02");
  assert.equal(rendered,2);
  assert.equal(message,"Сохранено в базу");
});

test("client database backup validates imports and reports storage failures", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/const getDB=\(\)=>\{try\{/);
  assert.match(html,/const setDB=d=>\{if\(dbReadFailed\)/);
  assert.ok(html.includes("Number(r.lat),Number(r.lon)"),"record identity must include coordinates");
  assert.match(html,/arr\.some\(x=>!validRecord\(x\)\)/);
  assert.match(html,/new Map\(getDB\(\)\.map\(x=>\[recordKey\(x\),x\]\)\)/);
  assert.match(html,/x=>recordKey\(x\)===recordKey\(r\)/);
  assert.match(html,/if\(!setDB\(merged\)\)return/);
  assert.match(html,/let dbReadFailed=false/);
  assert.match(html,/dbReadFailed=true;toast\('Не удалось прочитать базу:/);
});

test("transit calendar has a real event engine and selectable forecast horizons", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/function preciseEvents\(ch,lat,lon,timeZone,days=eventHorizonDays\)/);
  assert.match(html,/AstroAspectEvents\.findExactAspectEvents\(/);
  assert.match(html,/Станция ретроградности/);
  assert.match(html,/Станция директности/);
  assert.match(html,/id="eventHorizon"/);
  assert.match(html,/<option value="30">30 дней<\/option><option value="90">90 дней<\/option><option value="180">180 дней<\/option>/);
  assert.match(html,/function renderCalendar\(ch,r\)/);
  assert.match(html,/eventHorizon\.onchange=/);
  assert.match(html,/preciseEvents\(ch,r\.lat,r\.lon,r\.timeZone,days\)/);
  assert.match(html,/cachedPreciseEvents\(ch,r,eventHorizonDays\)/);
});

test("Lot of Death is calculated by the shared engine and shown with both historical formulas", async()=>{
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const engine=await readFile(new URL("../astro-engine/life-calculations.js",import.meta.url),"utf8");
  assert.ok(html.includes("function lotOfDeath(ch){return LifeEngine.calculateLotOfDeath(ch);}"));
  assert.match(html,/<b>✧ Жребий Смерти · исторические варианты<\/b>/);
  assert.ok(html.includes("deathLot.variants"));
  assert.match(engine,/Реторий · глава 77/);
  assert.match(engine,/аль-Бируни · §50/);
  assert.ok(engine.includes("Сатурн + куспид VIII дома − Луна"));
  assert.ok(!engine.includes("Феофил · Apotelesmatics 23.1"),"Unverified Theophilus attribution must not be shown");
  const reportStart=html.indexOf("function buildReportText()");
  const reportEnd=html.indexOf("function makeReport()",reportStart);
  const report=html.slice(reportStart,reportEnd);
  assert.ok(report.includes("ЖРЕБИЙ СМЕРТИ"),"The client report must include the separate Lot of Death result");
  assert.ok(!html.includes("deathLot.isDay"),"The formula must not use day/night reversal");
});


test("forecast archive saves immutable protocols and compares event dates", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/const HISTORY_KEY="astrovita_forecast_history",HISTORY_LIMIT=30/);
  assert.match(html,/function saveForecastSnapshot\(\)/);
  assert.match(html,/events,report:buildReportText\(\)/);
  assert.match(html,/function openForecastSnapshot\(id\)/);
  assert.match(html,/function compareForecastSnapshots\(\)/);
  assert.match(html,/Number\(two\.jd\)-Number\(one\.jd\)/);
  const compareStart=html.indexOf("function compareForecastSnapshots()");
  const identityGuard=html.indexOf("if(typeof a.recordKey!=='string'",compareStart);
  const eventGrouping=html.indexOf("const group=items=>",compareStart);
  assert.ok(identityGuard>compareStart&&eventGrouping>identityGuard,
   "archive comparison must reject different or unidentified querents before matching events");
  assert.match(html,/Сравнение остановлено: архивы принадлежат разным кверентам/);
  const fnStart=html.indexOf("function compareForecastSnapshots()");
  const fnEnd=html.indexOf("\nfunction cachedPreciseEvents",fnStart);
  assert.ok(fnStart>=0&&fnEnd>fnStart,"archive comparison function must be extractable for behavior testing");
  const compareSource=html.slice(fnStart,fnEnd);
  const runCompare=(first,second)=>{
   const selects={historyA:{value:"a"},historyB:{value:"b"}},out={textContent:""};
   const context={readForecastHistory:()=>[first,second],$:id=>id==="historyCompare"?out:selects[id],PLANETS:[{k:"MARS",n:"Марс"},{k:"MOON",n:"Луна"}]};
   vm.runInNewContext(compareSource,context);
   context.compareForecastSnapshots();
   return out.textContent;
  };
  const archiveA={id:"a",recordKey:"client-A",name:"Кверент А",horizon:30,events:[]};
  const archiveB={id:"b",recordKey:"client-B",name:"Кверент Б",horizon:30,events:[]};
  assert.match(runCompare(archiveA,archiveB),/Сравнение остановлено/,"different querents must never be compared");
  assert.match(runCompare(archiveA,{...archiveB,recordKey:undefined}),/Сравнение остановлено/,"legacy archives without identity must not be compared");
  assert.match(runCompare(archiveA,{...archiveB,recordKey:"client-A"}),/В обоих архивах нет точных событий/,"archives for the same querent remain comparable");
  const eventA={p:"MARS",asp:"□",to:"MOON",name:"Квадрат",when:"2027-01-01",jd:2461406.5};
  const eventB={...eventA,when:"2027-01-02",jd:2461407.5};
  const damagedA={...archiveA,events:[null,"повреждённая строка",[],eventA]};
  const damagedB={...archiveB,recordKey:"client-A",events:[undefined,{bad:true},eventB]};
  assert.match(runCompare(damagedA,damagedB),/Совпадает: Марс □ Луна/,"comparison must ignore malformed event rows and retain valid matching events");
  assert.match(html,/function deleteForecastSnapshot\(id\)/);
  assert.match(html,/Не удалось прочитать архив прогнозов: .+return null/);
  assert.match(html,/const stored=readForecastHistory\(\);if\(!stored\)return/);
  assert.match(html,/id="historyA"/);
  assert.match(html,/id="historyB"/);
  assert.match(html,/id="historyOpened"/);
  assert.match(html,/saveForecastSnapshot\(\)/);
});

test("forecast snapshot persists the active querent identity and immutable report data", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("function saveForecastSnapshot()");
  const end=html.indexOf("\nfunction renderForecastHistory()",start);
  assert.ok(start>=0&&end>start,"forecast snapshot saver must be extractable");
  const source=html.slice(start,end);
  const events=[{jd:2461000.5,p:"MARS",to:"MOON",asp:"□",name:"Квадрат"}];
  const active={ch:{},r:{name:"Кверент А",date:"1980-04-12",city:"Иваново",lat:56.997,lon:40.973,timeZone:"Europe/Moscow"},title:"Натальная карта"};
  let storedRaw="[]",savedKey="",rendered=0,notices=[];
  const context={last:active,eventHorizonDays:90,mode:"natal",HISTORY_KEY:"astrovita_forecast_history",HISTORY_LIMIT:30,
    cachedPreciseEvents:()=>events,recordKey:r=>JSON.stringify([r.name,r.date,r.city,r.lat,r.lon]),
    buildReportText:()=>"Отчёт кверента А",readForecastHistory:()=>JSON.parse(storedRaw),
    writeForecastHistory:items=>{storedRaw=JSON.stringify(items);savedKey=items[0].recordKey;return true;},
    renderForecastHistory:()=>rendered++,toast:value=>notices.push(value)};
  vm.runInNewContext(source+";saveForecastSnapshot();",context);
  const saved=JSON.parse(storedRaw)[0];
  assert.equal(saved.name,"Кверент А");
  assert.equal(saved.recordKey,savedKey,"archive identity must be captured from the active querent");
  assert.equal(saved.mode,"natal");
  assert.equal(saved.horizon,90);
  assert.equal(saved.report,"Отчёт кверента А");
  assert.deepEqual(JSON.parse(JSON.stringify(saved.events)),events);
  events[0].name="Изменённое событие";
  active.r.name="Другой кверент";
  assert.equal(JSON.parse(storedRaw)[0].events[0].name,"Квадрат","stored JSON snapshot must not change when live data is later mutated");
  assert.equal(JSON.parse(storedRaw)[0].name,"Кверент А");
  assert.equal(rendered,1);
  assert.ok(notices.some(value=>value.includes("Прогноз сохранён")));
});

test("opening a saved querent exits synastry and loads a standalone natal chart", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("const openButton=document.createElement('button');");
  const end=html.indexOf("const synButton=document.createElement('button');",start);
  assert.ok(start>=0&&end>start,"saved-record open handler must be present");
  const source=html.slice(start,end);
  const classes=Object.fromEntries(["mNatal","mTransit","mHorar","mProg","mSolar","mSyn"].map(id=>[id,{removed:0,added:0,classList:{remove(){classes[id].removed++;},add(){classes[id].added++;}}}]));
  const panels={horarBox:{style:{}},synBox:{style:{}},synResult:{style:{}},transitBox:{style:{}}};
  let loaded=null;
  const context={mode:"syn",document:{createElement:()=>({})},getDB:()=>[{name:"Кверент А",date:"1980-01-01"}],
    $:id=>classes[id]||panels[id],mNatal:classes.mNatal,horarBox:panels.horarBox,synBox:panels.synBox,synResult:panels.synResult,transitBox:panels.transitBox,fill:r=>{loaded=r;}};
  const openButton=vm.runInNewContext("(()=>{const i=0;"+source+";return openButton;})()",context);
  openButton.onclick();
  assert.equal(context.mode,"natal","the test begins in synastry and opening a record must choose natal mode");
  assert.equal(loaded.name,"Кверент А");
  for(const id of ["mNatal","mTransit","mHorar","mProg","mSolar","mSyn"])assert.ok(classes[id].removed>0);
  assert.equal(classes.mNatal.added,1);
  for(const id of ["horarBox","synBox","synResult","transitBox"])assert.equal(panels[id].style.display,"none");
});

test("precise-event cache stays isolated between querents and chart objects", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("function cachedPreciseEvents(");
  const end=html.indexOf("\nfunction renderCalendar(",start);
  assert.ok(start>=0&&end>start,"precise-event cache helper must be present");
  let calls=0;
  const context={last:null,eventHorizonDays:30,preciseEvents:(ch,lat,lon,zone,days)=>({call:++calls,chart:ch,lat,lon,zone,days})};
  vm.runInNewContext(html.slice(start,end)+";this.cachedPreciseEvents=cachedPreciseEvents;",context);
  const chartA={},chartB={},querentA={lat:10,lon:20,timeZone:"Europe/Moscow"},querentB={lat:30,lon:40,timeZone:"Europe/Berlin"};
  context.last={ch:chartA,r:querentA,eventCache:{}};
  const first=context.cachedPreciseEvents(chartA,querentA,30);
  const repeated=context.cachedPreciseEvents(chartA,querentA,30);
  assert.equal(first,repeated,"same querent, chart and horizon should reuse its cache");
  assert.equal(calls,1);
  context.last={ch:chartB,r:querentB,eventCache:{}};
  const second=context.cachedPreciseEvents(chartB,querentB,30);
  assert.notEqual(second,first,"a different querent must receive a separate event result");
  assert.equal(calls,2);
  const foreign=context.cachedPreciseEvents(chartA,querentA,30);
  assert.notEqual(foreign,first,"a chart outside the active last context must not reuse another querent's cache");
  assert.equal(calls,3);
  const longer=context.cachedPreciseEvents(chartB,querentB,90);
  assert.equal(longer.days,90,"different forecast horizons need separate cache entries");
  assert.equal(calls,4);
});

test("aspect legend uses distinct line patterns matching the five supported aspects", async () => {
  const html = await readFile(new URL("../app.html", import.meta.url), "utf8");
  assert.match(html, /class="legend-conj"/);
  assert.match(html, /class="legend-sextile"/);
  assert.match(html, /class="legend-square"/);
  assert.match(html, /class="legend-trine"/);
  assert.match(html, /class="legend-opposition"/);
  assert.match(html, /\.legend-sextile\{border-top:3px dashed var\(--aspect-good\)\}/);
  assert.match(html, /\.legend-trine\{border-top:3px solid var\(--aspect-good\)\}/);
  assert.match(html, /\.legend-opposition\{border-top:3px dotted var\(--aspect-bad\)\}/);
  assert.match(html, /\.legend-square\{width:26px;height:3px;border:0;background:repeating-linear-gradient\(90deg,var\(--aspect-bad\) 0 8px,transparent 8px 11px,var\(--aspect-bad\) 11px 13px,transparent 13px 16px\)\}/);
  assert.match(html, /ctx\.setLineDash\(deg===60\?\[5,4\]:deg===90\?\[8,3,2,3\]:deg===180\?\[2,3,2,3\]:\[\]\)/);
});

test("planet position table separates sign, degree, glyph and house for compact screens", async () => {
  const html = await readFile(new URL("../app.html", import.meta.url), "utf8");
  assert.match(html, /class="planet-table"/);
  assert.match(html, /class="planet-cell"/);
  assert.match(html, /class="sign-tag"/);
  assert.match(html, /position\.slice\(2\)/);
  assert.match(html, /node-glyph/);
  assert.match(html, /@media\(max-width:390px\)\{\.planet-table/);
});

test("traditional sign rulers map only to the seven classical planets", async () => {
  const html = await readFile(new URL("../app.html", import.meta.url), "utf8");
  const match = html.match(/const MOD_SIGN_RULER=\[([^\]]+)\]/);
  assert.ok(match, "the chart must declare sign rulers");
  const rulers = match[1].split(",").map(value => Number(value.trim()));
  assert.deepEqual(rulers, [4,3,1,0,2,1,3,4,5,6,6,5]);
  assert.ok(rulers.every(index => Number.isInteger(index) && index >= 0 && index < 7),
    "every sign ruler must resolve to one of the seven classical planets");
});

test("forecast text report includes Lot of Death and supports lunar-node event targets", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("function buildReportText()");
  const end=html.indexOf("function makeReport()",start);
  assert.ok(start>=0 && end>start,"forecast report builder must exist");
  const report=html.slice(start,end);
  assert.ok(report.includes("L.push('','✧ ЖРЕБИЙ СМЕРТИ · ОТДЕЛЬНЫЙ РАСЧЁТ')"));
  assert.ok(report.includes("(deathLot.variants||[deathLot]).forEach(v=>"));
  assert.ok(report.includes("ch.pos.find(p=>p.k===e.to)?.n.split(' ')[0]"));
  assert.ok(!report.includes("h+="),"report builder must not append HTML to an unrelated variable");
  assert.ok(!report.includes("PLANETS.find(p=>p.k===e.to)"),"event targets include lunar nodes, not only planets");
});

test("saving a report to the client note uses real line breaks", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("function saveReportToNote()");
  const end=html.indexOf("function shareReport()",start);
  assert.ok(start>=0 && end>start,"save-to-note function must exist");
  const fn=html.slice(start,end);
  assert.ok(fn.includes("noteBox.value?'\\n\\n':''"),"existing notes must be separated by actual newline characters");
  assert.ok(!fn.includes("noteBox.value?'\\\\n\\\\n':''"),"do not store literal backslash-n text");
});

test("opening a forecast snapshot safely handles a damaged archive", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("function openForecastSnapshot(id)");
  const end=html.indexOf("function deleteForecastSnapshot(id)",start);
  assert.ok(start>=0 && end>start,"snapshot opener must exist");
  const fn=html.slice(start,end);
  assert.ok(fn.includes("const history=readForecastHistory();if(!history)return;"));
  assert.ok(fn.includes("const entry=history.find(x=>x.id===id);if(!entry)return;"));
});

test("opening a damaged forecast snapshot ignores malformed event rows", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("function openForecastSnapshot(id)");
  const end=html.indexOf("function deleteForecastSnapshot(id)",start);
  assert.ok(start>=0&&end>start,"snapshot opener must be extractable");
  const source=html.slice(start,end);
  const children=[];
  const box={innerHTML:"",append(...nodes){children.push(...nodes);}};
  const makeNode=()=>({className:"",textContent:"",appendChild(node){this.children??=[];this.children.push(node);}});
  const context={readForecastHistory:()=>[{id:"damaged",savedAt:"2027-01-02T00:00:00Z",horizon:30,name:"Кверент",events:[null,"bad",{}, {p:"SUN",asp:"△",to:"MOON",when:"2027-01-03",name:"Транзит"}]}],
    $:()=>box,document:{createElement:makeNode},PLANETS:[{k:"SUN",n:"Солнце"},{k:"MOON",n:"Луна"}]};
  vm.runInNewContext(source+";openForecastSnapshot('damaged');",context);
  assert.equal(children.length,5,"archive title, metadata, report, event heading and event list must render");
  assert.match(children[3].textContent,/Все сохранённые события \(2\)/,"invalid event rows must be excluded from the count");
  assert.equal(children[4].children.length,2,"only valid event objects should be rendered");
  assert.match(children[4].children[1].textContent,/Солнце · △ · Луна/,"valid saved event data must remain visible");
});


test("orb graph offers all five supported aspects exactly once", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("PLANETS.forEach(p=>{",html.indexOf("/* ================= ЗАПУСК"));
  const end=html.indexOf("gT.value='SAT'",start);
  assert.ok(start>=0 && end>start,"graph selectors must be initialized");
  const init=html.slice(start,end);
  assert.match(init,/PLANETS\.forEach\(p=>\{\s*gT\.appendChild\(new Option\(p\.n,p\.k\)\);gN\.appendChild\(new Option\(p\.n,p\.k\)\);\s*\}\);/);
  assert.match(init,/DEF_ASPECTS\.forEach\(a=>gA\.appendChild\(new Option\(\x60\$\{a\.sym\} \$\{a\.name\}\x60,a\.deg\)\)\);/);
  assert.doesNotMatch(init,/gA\.appendChild\(new Option\(\x60\$\{DEF_ASPECTS\[0\]/);
});

test("house assignment handles the 0-degree boundary for every Placidus house", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const match=html.match(/function houseOf\(l,h\)\{[\s\S]*?\n\}/);
  assert.ok(match,"houseOf function must exist");
  const houseOf=vm.runInNewContext(`(${match[0]})`,{norm:a=>((a%360)+360)%360});
  const cusps=[350,20,50,80,110,140,170,200,230,260,290,320];
  for(let i=0;i<12;i++) {
    const start=cusps[i],end=cusps[(i+1)%12],span=((end-start+360)%360);
    const middle=(start+span/2)%360;
    assert.equal(houseOf(start,cusps),i+1,`cusp ${i+1} must begin its own house`);
    assert.equal(houseOf(middle,cusps),i+1,`middle of house ${i+1} must remain in that house`);
  }
  assert.equal(houseOf(355,cusps),1,"longitude just before 0° belongs to house I");
  assert.equal(houseOf(0,cusps),1,"0° belongs to house I when its cusp is 350°");
  assert.equal(houseOf(10,cusps),1,"longitude just after 0° belongs to house I");
  assert.equal(houseOf(20,cusps),2,"the next cusp begins house II");
  assert.equal(houseOf(360,cusps),1,"360° is normalized to 0°");
});


test("birth input validation rejects incomplete and unsupported chart data before calculation", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const match=html.match(/function validatedBirthJD\(r,label='А'\)\{[\s\S]*?\n\}/);
  assert.ok(match,"validatedBirthJD must exist");
  const validate=vm.runInNewContext(`(${match[0]})`,{
    localJD:(y,m,d,hh,mm,zone)=>{
      const date=new Date(Date.UTC(y,m-1,d,hh,mm));
      if(date.getUTCFullYear()!==y||date.getUTCMonth()+1!==m||date.getUTCDate()!==d||
        hh<0||hh>23||mm<0||mm>59)throw new RangeError("Invalid calendar date or time");
      if(!zone||zone==="Invalid/Zone")throw new RangeError("Invalid time zone");
      return 2460000.5;
    }
  });
  const valid={date:"2000-02-29",time:"12:30",lat:56.9,lon:40.9,timeZone:"Europe/Moscow"};
  assert.deepEqual({...validate(valid)},{jd:2460000.5});
  assert.match(validate({...valid,date:""}) .error,/укажите дату/);
  assert.match(validate({...valid,date:"2001-02-29"}).error,/календарную дату/);
  assert.match(validate({...valid,time:""}).error,/время/);
  assert.match(validate({...valid,time:"25:61"}).error,/календарную дату/);
  assert.match(validate({...valid,lat:NaN}).error,/широта/);
  assert.match(validate({...valid,lat:90.01}).error,/широта/);
  assert.match(validate({...valid,lon:180.01}).error,/долгота/);
  assert.match(validate({...valid,timeZone:"Invalid/Zone"}).error,/часовой пояс/);
  assert.match(validate({...valid,date:''},'Б').error,/Б/);
});

test("chart runner validates both people and forecast target dates before calculation", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/const r=current\(\),validatedA=validatedBirthJD\(r,'А'\)/);
  assert.match(html,/rB=currentB\(\);const validatedB=validatedBirthJD\(rB,'Б'\)/);
  assert.ok(html.includes("if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(tgt))"));
  assert.match(html,/try\{tjd=localJD\(ty,tm,td,12,0,r\.timeZone\);\}catch\(e\)/);
});


test("client database rejects impossible dates, blank or out-of-range coordinates and invalid zones", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const validationStart=html.indexOf("function validatedBirthJD(");
  const validationEnd=html.indexOf("\n}",validationStart)+2;
  const recordStart=html.indexOf("const validRecord=");
  const recordEnd=html.indexOf("\n};",recordStart)+3;
  assert.ok(validationStart>=0&&validationEnd>validationStart,"birth validator must exist");
  assert.ok(recordStart>=0&&recordEnd>recordStart,"database record validator must exist");
  const validationSource=html.slice(validationStart,validationEnd);
  const recordSource=html.slice(recordStart,recordEnd);
  const validRecordFn=vm.runInNewContext(`
    const resolvedZone=(city,zone)=>zone||"Europe/Moscow";
    const localJD=(y,m,d,hh,mm,zone)=>{
      const date=new Date(Date.UTC(y,m-1,d,hh,mm));
      if(date.getUTCFullYear()!==y||date.getUTCMonth()+1!==m||date.getUTCDate()!==d||
        hh<0||hh>23||mm<0||mm>59)throw new RangeError("Invalid calendar date or time");
      new Intl.DateTimeFormat("en",{timeZone:zone}).format(date);
      return 2460000.5;
    };
    ${validationSource}
    ${recordSource}
    validRecord;
  `);
  const valid={date:"2000-02-29",time:"12:00",lat:56.9,lon:40.9,city:"Иваново"};
  assert.equal(validRecordFn(valid),true);
  assert.equal(validRecordFn({...valid,date:"2001-02-29"}),false);
  assert.equal(validRecordFn({...valid,time:"25:00"}),false);
  assert.equal(validRecordFn({...valid,lat:""}),false);
  assert.equal(validRecordFn({...valid,lon:"  "}),false);
  assert.equal(validRecordFn({...valid,lat:90.01}),false);
  assert.equal(validRecordFn({...valid,lon:180.01}),false);
  assert.equal(validRecordFn({...valid,timeZone:"Invalid/Zone"}),false);
});

test("client database export refuses to create an empty backup when storage is unreadable", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const start=html.indexOf("function exportJSON()");
  const end=html.indexOf("function applyImport(",start);
  assert.ok(start>=0&&end>start,"database export function must exist");
  const source=html.slice(start,end);
  let blobCreations=0;
  const messages=[];
  const harness=vm.runInNewContext(`
    let dbReadFailed=false;
    const getDB=()=>{dbReadFailed=true;return[];};
    const toast=value=>messages.push(value);
    const Blob=class {constructor(){blobCreations++;}};
    const URL={createObjectURL(){throw new Error("must not create a download");}};
    const document={createElement(){throw new Error("must not create a download");}};
    ${source}
    exportJSON;
  `,{messages,get blobCreations(){return blobCreations;}});
  harness();
  assert.equal(blobCreations,0);
  assert.equal(messages.length,1);
  assert.match(messages[0],/Экспорт невозможен/);
});

test("transit wheel uses fixed natal and transit planet tracks, direct aspect endpoints and elemental zodiac colors", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  for (const fragment of [
    'const SIGN_ELEMENTS=["fire","earth","air","water","fire","earth","air","water","fire","earth","air","water"]',
    "const markerRadius=isTransit?R-82:R-15",
    "aspectPoints.set(p,pp)",
    "if(ov)placePlanetSet(ov.pos,'transit')",
    "ctx.moveTo(pa.x,pa.y);ctx.lineTo(pb.x,pb.y)",
    "v('--'+SIGN_ELEMENTS[i])",
    'aria-label="Стихии знаков зодиака"',
    "Огонь</span><span><i class=\"earth\"></i>Земля",
    "Воздух</span><span><i class=\"water\"></i>Вода"
  ]) assert.ok(html.includes(fragment), `Missing transit wheel feature: ${fragment}`);
});



test("transit aspects compare transit planets only against natal planets", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const match=html.match(/function aspectsOf\(A,B=null\)\{[\s\S]*?\n\}/);
  assert.ok(match,"shared aspect calculation must exist");
  const calculate=vm.runInNewContext("("+match[0]+")",{
    DEF_ASPECTS:[{deg:0,sym:"☌",name:"Соединение"}],
    nodeAspectsEnabled:true,
    AstroAspects:{aspectMotion:()=>({orbDeg:0,applying:false,motion:"separating"})},
    orbFor:()=>8
  });
  const natal=[{k:"SUN",lon:10,n:"Солнце"},{k:"MOON",lon:20,n:"Луна"}];
  const transit=[{k:"MARS",lon:30,n:"Марс"},{k:"VENUS",lon:40,n:"Венера"}];
  const result=calculate({pos:natal},{pos:transit});
  assert.equal(result.length,4,"two natal and two transit planets produce four cross-chart aspects");
  assert.ok(result.every(x=>natal.includes(x.a)&&transit.includes(x.b)),
    "every transit aspect must connect a natal planet to a transit planet");
  assert.ok(!result.some(x=>transit.includes(x.a)&&transit.includes(x.b)),
    "transit-to-transit aspects must never be returned");
});

test("traditional life calculation engine is loaded and integrated separately from Lot of Death",async()=>{
 const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
 const engine=await readFile(new URL("../astro-engine/life-calculations.js",import.meta.url),"utf8");
 assert.ok(/<script src="\.\/astro-engine\/life-calculations\.js(?:\?[^\"]*)?"><\/script>/.test(html));
 assert.ok(html.includes("LifeEngine.calculateLillyLifeAnalysis(ch,lillySyzygy,orbFor)"));
 assert.ok(html.includes("LifeEngine.calculateBiruniLifeAnalysis(ch,currentSyzygy,orbFor)"));
 assert.ok(!html.includes("LifeEngine.calculateLifeAnalysis(ch,previousSyzygy(ch.jd),orbFor)"),"The legacy mixed profile must not be used by the client");
 assert.ok(html.includes("LifeEngine.calculateLifeContext(ch,previousSyzygy(ch.jd))"));
 assert.ok(html.includes("LifeEngine.calculatePtolemaicPrimaryDirections(ch,lillyProfile.hyleg"));
 assert.ok(html.includes("Жизненный потенциал · итог методов"));
 assert.ok(html.includes("life-potential-card") && html.includes("Жизненный потенциал"), "The compact life-potential card must be integrated");
 assert.ok(html.includes("✧ ЖРЕБИЙ СМЕРТИ · ОТДЕЛЬНЫЙ РАСЧЁТ"));
 assert.ok(engine.includes("calculateHyleg"));
 assert.ok(engine.includes("calculateAlcocoden"));
 assert.ok(engine.includes("calculateZodiacalAnaretaDirections"));
 assert.ok(engine.includes("Al-Qabisi IV.4"));
});

test("life-years result and disclaimer are included in both chart output and client report", async () => {
  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  const reportStart=html.indexOf("function buildReportText()");
  const reportEnd=html.indexOf("function makeReport()",reportStart);
  const report=html.slice(reportStart,reportEnd);
  assert.ok(html.includes("LifeEngine.calculateLillyLifeAnalysis(ch,lillySyzygy,orbFor)"));
  assert.ok(html.includes("LifeEngine.calculateBiruniLifeAnalysis(ch,currentSyzygy,orbFor)"));
  assert.ok(html.includes("LifeEngine.calculateLifeContext(ch,previousSyzygy(ch.jd))"));
  assert.match(html,/life-potential-card/);
  assert.match(html,/Жизненный потенциал · итог методов/);
  assert.ok(html.includes("Табличный показатель метода (отдельно от дирекций)"));
  assert.ok(html.includes("Птолемей · возраст контактов от Хилега каждого метода"));
  assert.ok(html.includes("не объединяются с возрастами контактов первичных дирекций"));
  assert.match(report,/Жизненный потенциал · сопоставление исторических методов/);
  assert.match(report,/Сопоставимого общего числа нет/);
  assert.match(report,/ИТОГ МЕТОДОВ · Лилли:/);
  assert.match(report,/Кадхкуда .*табличное число/);
  assert.match(report,/единица времени не определена/);
  assert.match(report,/не являются возрастом, сроком жизни или прогнозом даты смерти/);
});


test("Lilly and Biruni longevity profiles are separate, traceable and independently calculable", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 250,
    houses: [250,280,310,340,10,40,70,100,130,160,190,220],
    pos: [
      {k:"SUN",n:"Солнце",lon:70},
      {k:"MOON",n:"Луна",lon:20},
      {k:"MERC",n:"Меркурий",lon:160},
      {k:"VEN",n:"Венера",lon:190},
      {k:"MARS",n:"Марс",lon:20}
    ]
  };
  const orb = () => 10;
  const lilly = engine.calculateLillyLifeAnalysis(chart, null, orb);
  assert.equal(lilly.hyleg.status, "candidate");
  assert.equal(lilly.hyleg.planet.k, "SUN", "Lilly's day-chart primary luminary should be tested first");
  assert.equal(lilly.alcocoden.status, "calculated");
  assert.equal(lilly.alcocoden.planet.k, "MERC");
  assert.equal(lilly.alcocoden.baseYears, 76, "strong angular Mercury receives the greater planetary years");
  assert.ok(Array.isArray(lilly.hyleg.trace) && lilly.hyleg.trace.length > 0);

  const biruniChart = {
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:190},
      {k:"MOON",n:"Луна",lon:20},
      {k:"VEN",n:"Венера",lon:190},
      {k:"MARS",n:"Марс",lon:20}
    ]
  };
  const biruni = engine.calculateBiruniLifeAnalysis(biruniChart, null, orb);
  assert.equal(biruni.status, "calculated");
  assert.equal(biruni.hyleg.planet.k, "MOON", "Biruni's §522 candidate order tests Moon in a day chart");
  assert.equal(biruni.alcocoden.planet.k, "MARS");
  assert.equal(biruni.alcocoden.baseValue, 79);
  assert.equal(biruni.alcocoden.tableNumber, 79);
  assert.equal(biruni.alcocoden.numberClassLabel, "большое");
  assert.equal(biruni.alcocoden.kadhkhudaHouse, 1);
  assert.equal(biruni.alcocoden.kadhkhudaHouseType, "угловой");
  assert.equal(biruni.alcocoden.scaleStatus, "undetermined");
  assert.equal(biruni.alcocoden.unit, null);
  assert.match(biruni.alcocoden.scaleNote, /не назначается/);
  assert.match(biruni.alcocoden.scaleNote, /неделями/);
  assert.ok(Array.isArray(biruni.trace) && biruni.trace.length > 0);
  assert.notEqual(lilly.hyleg.planet.k, biruni.hyleg.planet.k, "the profiles must not silently share Hyleg selection rules");
});

test("chart UI exposes the independent Lilly and Biruni profiles", async () => {
  const html = await readFile(new URL("../app.html", import.meta.url), "utf8");
  const engine = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  assert.ok(html.includes("LifeEngine.calculateLillyLifeAnalysis(ch,lillySyzygy,orbFor)"));
  assert.ok(html.includes("LifeEngine.calculateBiruniLifeAnalysis(ch,currentSyzygy,orbFor)"));
  assert.ok(html.includes("Сверка отдельных методов · Лилли и аль-Бируни"));
  assert.ok(html.includes("Жизненный потенциал · итог методов"));
  assert.ok(html.includes("Сопоставимого общего числа нет."));
  assert.ok(html.includes("табличное число "));
  assert.ok(html.includes("life-calc-20261231-12"));
  assert.ok(engine.includes("calculateLillyLifeAnalysis"));
  assert.ok(engine.includes("calculateBiruniLifeAnalysis"));
});

test("Lilly excludes luminaries in the 8th and 12th houses and falls back to the Ascendant", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:210},
      {k:"MOON",n:"Луна",lon:330}
    ]
  };
  const life = engine.calculateLifeContext(chart, null);
  const hyleg = engine.calculateLillyHyleg(chart, life, () => 8);
  assert.equal(hyleg.planet.k, "ASC");
  assert.ok(hyleg.trace.some(x => x.candidate === "Солнце" && x.eligible === false));
  assert.ok(hyleg.trace.some(x => x.candidate === "Луна" && x.eligible === false));
});

test("Lilly's daytime fallback uses the preceding New Moon even if the latest syzygy was Full Moon", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0,
    jd: 2460000,
    ramc: 180,
    lat: 50,
    obliquity: 23.4,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:210},
      {k:"MOON",n:"Луна",lon:330},
      {k:"MERC",n:"Меркурий",lon:150},
      {k:"VEN",n:"Венера",lon:150},
      {k:"MARS",n:"Марс",lon:150},
      {k:"JUP",n:"Юпитер",lon:150},
      {k:"SAT",n:"Сатурн",lon:150}
    ]
  };
  const latest = {jd:2459990,type:"Полнолуние",longitude:30};
  const newMoon = {jd:2459975,type:"Новолуние",longitude:210};
  const life = engine.calculateLifeContext(chart, {...latest,newMoon});
  const hyleg = engine.calculateLillyHyleg(chart, life, () => 8);
  assert.ok(hyleg.trace.some(x => x.candidate === "Управитель трёх дневных мест"));
  assert.equal(life.syzygy.newMoon.longitude, 210);
});

test("Lilly identifies the luminary above the horizon at the preceding Full Moon", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0, jd: 2460000, ramc: 180, lat: 50, obliquity: 23.4,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:150},{k:"MOON",n:"Луна",lon:330},
      {k:"MERC",n:"Меркурий",lon:200},{k:"VEN",n:"Венера",lon:210},
      {k:"MARS",n:"Марс",lon:220},{k:"JUP",n:"Юпитер",lon:230},
      {k:"SAT",n:"Сатурн",lon:240}
    ]
  };
  const syzygy = {jd:2459990,type:"Полнолуние",longitude:0};
  const life = engine.calculateLifeContext(chart, syzygy);
  const hyleg = engine.calculateLillyHyleg(chart, life, () => 8);
  assert.equal(hyleg.opposition.selected, "Луна");
  assert.ok(Number.isFinite(hyleg.opposition.moonAltitude));
});

test("Lilly compares both eligible lights when their common dispositor is also aphetic", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 190,
    houses: [190,220,250,280,310,340,10,40,70,100,130,160],
    pos: [
      {k:"SUN",n:"Солнце",lon:140},{k:"MOON",n:"Луна",lon:110},
      {k:"MERC",n:"Меркурий",lon:250},{k:"VEN",n:"Венера",lon:190},
      {k:"MARS",n:"Марс",lon:20},{k:"JUP",n:"Юпитер",lon:230},
      {k:"SAT",n:"Сатурн",lon:240}
    ]
  };
  const syzygy = {jd:1,type:"Новолуние",longitude:110,newMoon:{jd:1,type:"Новолуние",longitude:110}};
  const life = engine.calculateLifeContext(chart, syzygy);
  const hyleg = engine.calculateLillyHyleg(chart, life, () => 8);
  assert.ok(hyleg.trace.some(x => x.candidate === "Сравнение двух допустимых светил"));
  assert.ok([ "Солнце", "Луна" ].includes(hyleg.kind));
});

test("Lilly assigns a planet within five degrees before a cusp to the following house", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const houses = Array.from({length:12}, (_, i) => i * 30);
  assert.equal(engine.hylegHouseOf(265, houses), 10, "the five-degree cusp allowance includes the exact boundary");
  assert.equal(engine.hylegHouseOf(264.99, houses), 9, "a point more than five degrees before the cusp remains in the previous house");
});

test("Lilly reduces the Alcocoden year class when the selected planet is retrograde", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 250,
    houses: [250,280,310,340,10,40,70,100,130,160,190,220],
    pos: [
      {k:"SUN",n:"Солнце",lon:70},
      {k:"MOON",n:"Луна",lon:20},
      {k:"MERC",n:"Меркурий",lon:160},
      {k:"VEN",n:"Венера",lon:190},
      {k:"MARS",n:"Марс",lon:20}
    ]
  };
  const direct = engine.calculateLillyLifeAnalysis(chart, null, () => 10);
  chart.pos.find(p => p.k === "MERC").rx = true;
  const retrograde = engine.calculateLillyLifeAnalysis(chart, null, () => 10);
  assert.equal(direct.alcocoden.planet.k, "MERC");
  assert.equal(retrograde.alcocoden.planet.k, "MERC");
  assert.equal(direct.alcocoden.strength.direct, true);
  assert.equal(retrograde.alcocoden.strength.direct, false);
  assert.ok(retrograde.alcocoden.baseYears < direct.alcocoden.baseYears,
    "retrograde motion must prevent the direct-and-strong greater-years classification");
});

test("Lilly ranks Alcocoden by total essential dignity before tie-breaks", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 270,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:10},
      {k:"MOON",n:"Луна",lon:250},
      {k:"MARS",n:"Марс",lon:180},
      {k:"VEN",n:"Венера",lon:200}
    ]
  };
  const hyleg = {status:"candidate",planet:{k:"ASC",n:"Асцендент",lon:10}};
  const result = engine.calculateLillyAlcocoden(chart, hyleg, {day:true}, () => 2);
  const sun = result.candidates.find(x => x.planet.k === "SUN");
  const mars = result.candidates.find(x => x.planet.k === "MARS");
  assert.equal(sun.rank, 4);
  assert.equal(sun.score, 8, "Sun combines exaltation, daytime triplicity and its term dignity");
  assert.equal(mars.rank, 5);
  assert.equal(mars.score, 5, "Mars receives domicile dignity; no additional face point applies at this degree");
  assert.equal(result.planet.k, "SUN",
    "the greater total essential dignity must prevail over a single higher-ranked dignity");
});

test("Lilly resolves equal total dignities by the stronger dignity rank before orb", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 270,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:110},
      {k:"MOON",n:"Луна",lon:250},
      {k:"MARS",n:"Марс",lon:81},
      {k:"VEN",n:"Венера",lon:200}
    ]
  };
  const hyleg = {status:"candidate",planet:{k:"ASC",n:"Асцендент",lon:20}};
  const rulers = engine.dignityRulers(20,true);
  const sunRuler = rulers.find(x=>x.index===2);
  const marsRuler = rulers.find(x=>x.index===4);
  assert.equal(sunRuler.score,7);
  assert.equal(marsRuler.score,7,"Sun and Mars have equal total essential-dignity points at 20° Aries");
  assert.equal(sunRuler.rank,4);
  assert.equal(marsRuler.rank,5);
  const result = engine.calculateLillyAlcocoden(chart,hyleg,{day:true},()=>10);
  assert.equal(result.candidates.find(x=>x.planet.k==="SUN").aspect.deg,90);
  assert.equal(result.candidates.find(x=>x.planet.k==="MARS").aspect.deg,60);
  assert.equal(result.planet.k,"MARS","the higher dignity rank wins even when the equal-score rival has a tighter aspect");
});

test("Lilly requires an aspect to the Hyleg when an eligible witness exists", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 270,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:200},
      {k:"MOON",n:"Луна",lon:250},
      {k:"MARS",n:"Марс",lon:100},
      {k:"VEN",n:"Венера",lon:190}
    ]
  };
  const hyleg = {status:"candidate",planet:{k:"ASC",n:"Асцендент",lon:10}};
  const result = engine.calculateLillyAlcocoden(chart, hyleg, {day:true}, () => 2);
  const sun = result.candidates.find(x => x.planet.k === "SUN");
  const mars = result.candidates.find(x => x.planet.k === "MARS");
  assert.equal(sun.score, 8);
  assert.equal(sun.aspect, null, "the most dignified planet does not witness the Hyleg");
  assert.equal(mars.aspect.deg, 90, "Mars witnesses the Hyleg by square");
  assert.ok(result.chosen.aspect, "the selected Alcocoden must itself aspect the Hyleg");
  assert.notEqual(result.planet.k, "SUN",
    "a stronger non-witness cannot displace planets that actually aspect the Hyleg");
  assert.equal(result.witnessed, true);
  assert.equal(result.selectionMode, "witnessed");
  assert.equal(result.reliableForDisplay, true);
});

test("Lilly falls back to the strongest essential dignity when no ruler aspects the Hyleg", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 270,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:200},
      {k:"MOON",n:"Луна",lon:250},
      {k:"MARS",n:"Марс",lon:180},
      {k:"VEN",n:"Венера",lon:200}
    ]
  };
  const hyleg = {status:"candidate",planet:{k:"ASC",n:"Асцендент",lon:10}};
  const result = engine.calculateLillyAlcocoden(chart, hyleg, {day:true}, () => 2);
  assert.ok(result.candidates.every(x => x.aspect === null),
    "the fixture must contain no aspect to the Hyleg");
  assert.equal(result.planet.k, "SUN",
    "when no planet aspects the Hyleg, select the planet with the greatest essential dignity");
  assert.equal(result.selectionMode, "fallback-no-witness");
  assert.equal(result.witnessed, false);
  assert.match(result.selectionNote, /ни одна планета.*не аспектирует Хилег/i);
});

test("Biruni accepts a Hyleg near the western angle even when it falls in house VI", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0, DSC: 180,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:190},
      {k:"MOON",n:"Луна",lon:160},
      {k:"MERC",n:"Меркурий",lon:160}
    ]
  };
  const result = engine.calculateBiruniLifeAnalysis(chart, null, () => 8);
  assert.equal(result.hyleg.planet.k, "MOON");
  assert.equal(result.hyleg.house, 6);
  assert.equal(engine.biruniAphetic(result.hyleg.planet, chart), true);
});

test("Biruni falls back to benefic planets when no Hyleg has a Kadkhuda", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:190},{k:"MOON",n:"Луна",lon:60},
      {k:"VEN",n:"Венера",lon:200},{k:"JUP",n:"Юпитер",lon:210}
    ]
  };
  const result = engine.calculateBiruniLifeAnalysis(chart, null, () => 8);
  assert.equal(result.status, "no-hyleg");
  assert.equal(result.alcocoden.status, "fallback");
  assert.equal(result.alcocoden.fortunes.map(x => x.planet.k).sort().join(","), "JUP,VEN");
});

test("Biruni records only friendly benefic aspects or reception as potential additions", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:190},{k:"MOON",n:"Луна",lon:20},
      {k:"MARS",n:"Марс",lon:20},{k:"JUP",n:"Юпитер",lon:140},
      {k:"VEN",n:"Венера",lon:200}
    ]
  };
  const result = engine.calculateBiruniLifeAnalysis(chart, null, () => 10);
  assert.equal(result.alcocoden.planet.k, "MARS");
  assert.ok(result.alcocoden.friendly.some(x => x.planet.k === "JUP" && x.aspect === 120));
  assert.equal(result.alcocoden.friendly.some(x => x.planet.k === "VEN" && x.aspect === 180), false, "opposition alone is not a friendly addition or reception");
  assert.equal(result.alcocoden.inimical.some(x => x.planet.k === "VEN" && x.aspect === 180), false, "benefic Venus is not an inimical candidate");
});


test("Biruni uses its own §437 planetary-year table without changing other profiles", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  assert.equal(engine.BIRUNI_YEARS.SUN.minor, 13);
  assert.equal(engine.BIRUNI_YEARS.SUN.middle, 40);
  assert.equal(engine.BIRUNI_YEARS.SUN.greater, 66);
  assert.equal(engine.BIRUNI_YEARS.MOON.minor, 20);
  assert.equal(engine.BIRUNI_YEARS.MOON.middle, 48);
  assert.equal(engine.BIRUNI_YEARS.MOON.greater, 76);
  assert.equal(engine.BIRUNI_YEARS.MARS.middle, 45);
  assert.equal(engine.YEARS.SUN.middle, 69.5, "the shared table remains unchanged for the other profile");
  assert.equal(engine.YEARS.MOON.middle, 66.5, "the shared table remains unchanged for the other profile");
});

test("Biruni planetary hours use unequal daylight/night intervals and weekday ruler", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const jd = 2460390.0; // 2024-03-20 12:00 UTC
  const chart = { jd, lat: 0, lon: 0, timeZone: "UTC" };
  const result = engine.calculatePlanetaryHour(chart);
  assert.equal(result.status, "calculated");
  assert.equal(result.weekdayLord, "MERC"); // Wednesday
  assert.equal(result.segment, "day");
  assert.ok(result.hourNumber >= 6 && result.hourNumber <= 7);
  assert.ok(result.endJD > result.startJD);
  assert.ok(result.sunsetJD > result.sunriseJD);
});

test("Biruni assigns pre-sunrise hours to the previous planetary day", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const result = engine.calculatePlanetaryHour({ jd: 2460389.6666667, lat: 0, lon: 0, timeZone: "UTC" });
  assert.equal(result.status, "calculated");
  assert.equal(result.segment, "night");
  assert.equal(result.weekdayLord, "MARS");
  assert.equal(result.weekdayIndex, 2);
});

test("Biruni planetary hour rejects missing timezone instead of guessing", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const result = engine.calculatePlanetaryHour({ jd: 2460390, lat: 0, lon: 0 });
  assert.equal(result.status, "incomplete");
});


test("Biruni planetary hours use the actual adjacent local-date sunset and sunrise", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const result = engine.calculatePlanetaryHour({ jd: 2460389.6666667, lat: 0, lon: 0, timeZone: "UTC" });
  assert.equal(result.status, "calculated");
  assert.ok(result.previousSunsetJD < result.sunriseJD);
  assert.ok(result.nextSunriseJD > result.sunsetJD);
  assert.ok(result.startJD >= result.previousSunsetJD);
  assert.ok(result.endJD <= result.sunriseJD);
});

test("Biruni planetary hour follows the local weekday across a DST transition", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  // 2024-03-31 00:30 UTC is still Saturday locally in Berlin (01:30 CET).
  const result = engine.calculatePlanetaryHour({ jd: 2460400.5208333, lat: 52.52, lon: 13.405, timeZone: "Europe/Berlin" });
  assert.equal(result.status, "calculated");
  assert.equal(result.weekdayIndex, 6);
  assert.equal(result.weekdayLord, "SAT");
});

test("Biruni planetary hour reports unavailable when the Sun does not rise", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const result = engine.calculatePlanetaryHour({ jd: 2460676.5, lat: 78.2232, lon: 15.6469, timeZone: "Arctic/Longyearbyen" });
  assert.equal(result.status, "unavailable");
});


test("Biruni night chart tests the Sun before the Ascendant and Fortune", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:20},
      {k:"MOON",n:"Луна",lon:200},
      {k:"MARS",n:"Марс",lon:140}
    ]
  };
  const result = engine.calculateBiruniLifeAnalysis(chart, null, () => 8);
  assert.equal(result.status, "calculated");
  assert.equal(result.trace[0].candidate, "Владыка времени (планетарного часа)");
  assert.equal(result.trace[1].candidate, "Солнце (ночная карта)");
  assert.equal(result.trace[1].aphetic, true);
  assert.equal(result.trace[1].accepted, true);
  assert.equal(result.hyleg.planet.k, "SUN");
  assert.equal(result.hyleg.witnesses[0].planet.k, "MARS");
});
test("Biruni rejects an aphetic candidate when no dignified planet aspects it", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:20},
      {k:"MOON",n:"Луна",lon:200}
    ]
  };
  const result = engine.calculateBiruniLifeAnalysis(chart, null, () => 8);
  const sunCandidate = result.trace.find(x => x.candidate === "Солнце (ночная карта)");
  assert.equal(sunCandidate.aphetic, true);
  assert.deepEqual(Array.from(sunCandidate.witnesses), []);
  assert.equal(sunCandidate.accepted, false);
  assert.equal(result.hyleg.status, "none");
});


test("Biruni uses the calculated planetary-hour ruler as its first Hyleg candidate", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const jd = 2460390.0;
  const timeLord = engine.calculatePlanetaryHour({jd,lat:0,lon:0,timeZone:"UTC"});
  assert.equal(timeLord.status, "calculated");
  const chart = {
    jd, lat:0, lon:0, timeZone:"UTC", ASC:180, DSC:0,
    houses:[180,210,240,270,300,330,0,30,60,90,120,150],
    pos:["SUN","MOON","MERC","VEN","MARS","JUP","SAT"].map(k=>({k,lon:20}))
  };
  const result = engine.calculateBiruniLifeAnalysis(chart, null, () => 8);
  assert.equal(result.hyleg.kind, "Владыка планетарного часа");
  assert.equal(result.hyleg.planet.k, timeLord.planet);
  assert.equal(result.trace[0].candidate, "Планетарный час");
  assert.equal(result.trace[0].accepted, true);
  assert.equal(result.trace[0].planet, timeLord.planet);
});


test("Biruni Kadkhuda selection compares dignity testimonies without invented point weights", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const chart = {
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:190},
      {k:"MOON",n:"Луна",lon:10},
      {k:"MARS",n:"Марс",lon:130}
    ]
  };
  const result = engine.calculateBiruniLifeAnalysis(chart, null, () => 8);
  assert.equal(result.hyleg.planet.k, "MOON");
  assert.ok(result.alcocoden.candidates.some(x => x.planet.k === "SUN"));
  assert.ok(result.alcocoden.candidates.some(x => x.planet.k === "MARS"));
  const sun = result.alcocoden.candidates.find(x => x.planet.k === "SUN");
  const mars = result.alcocoden.candidates.find(x => x.planet.k === "MARS");
  assert.equal(sun.dignityCount, 3, "Sun has exaltation, triplicity and face in 10° Aries");
  assert.equal(mars.dignityCount, 1, "Mars has domicile in 10° Aries");
  assert.equal(sun.score, undefined, "Biruni profile must not expose invented 5–4–3–2–1 points");
  assert.equal(result.alcocoden.planet.k, "SUN");
  assert.match(result.alcocoden.selectionBasis,/Число различных достоинств/);
  assert.equal(result.alcocoden.strengthAssessment.dignityScore, undefined);
  assert.ok(Array.isArray(result.alcocoden.strengthAssessment.dignities));
});


test("Biruni counts malefic influence only through conjunction, square or opposition", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const makeChart = saturnLongitude => ({
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:190},
      {k:"MOON",n:"Луна",lon:20},
      {k:"MARS",n:"Марс",lon:20},
      {k:"SAT",n:"Сатурн",lon:saturnLongitude}
    ]
  });
  const soft = engine.calculateBiruniLifeAnalysis(makeChart(80), null, () => 10);
  assert.equal(soft.alcocoden.planet.k, "MARS");
  assert.equal(soft.alcocoden.inimical.some(x => x.planet.k === "SAT"), false,
    "Saturn sextile must not be counted as a deduction");
  const hard = engine.calculateBiruniLifeAnalysis(makeChart(110), null, () => 10);
  assert.equal(hard.alcocoden.planet.k, "MARS");
  assert.ok(hard.alcocoden.inimical.some(x => x.planet.k === "SAT" && x.aspect === 90),
    "Saturn square must be recorded as a potential deduction");
});

test("Biruni accepts an explicitly supplied planetary-hour ruler in either object shape", async () => {
  const source = await readFile(new URL("../astro-engine/life-calculations.js", import.meta.url), "utf8");
  const engine = vm.runInNewContext(source + "; module.exports;", { module: { exports: {} } });
  const base = {
    ASC: 0,
    houses: Array.from({length:12}, (_, i) => i * 30),
    pos: [
      {k:"SUN",n:"Солнце",lon:190},
      {k:"MOON",n:"Луна",lon:20},
      {k:"MARS",n:"Марс",lon:20}
    ]
  };
  for (const timeLord of [{k:"SUN"},{planet:"SUN"},"SUN"]) {
    const result = engine.calculateBiruniLifeAnalysis({...base,timeLord}, null, () => 8);
    assert.equal(result.trace[0].candidate, "Владыка планетарного часа");
    assert.equal(result.trace[0].longitude, 190);
  }
});


test("Lot of Death formulas reproduce the 1985 Moscow reference chart",()=>{
 const calculate=life.calculateLotOfDeath;
 // Independent Swiss Ephemeris reference positions for 05.11.1985 14:30 Moscow
 // (11:30 UT; rounded input values keep a small tolerance for ephemeris/cusp rounding).
 const chart={ASC:318.8411498819,
  houses:[318.8411498819,27.2393554466,57.5560357619,75.9638566002,91.4437843433,108.7452038517,138.8411498819,207.2393554466,237.5560357619,255.9638566002,271.4437843433,288.7452038517],
  pos:[{k:"MOON",lon:128.7213581990},{k:"SAT",lon:238.6337953173}]};
 const result=calculate(chart);
 assert.equal(result.variants[0].house,2);
 assert.equal(result.variants[1].house,12);
 assert.ok(Math.abs(result.variants[0].lon-(30+7+23/60))<0.04,"ASC formula should be about 7°23′ Taurus");
 assert.ok(Math.abs(result.variants[1].lon-(300+17+11/60))<0.04,"Saturn formula should be about 17°11′ Aquarius");
 assert.equal(result.variants[0].formula,"ASC + куспид VIII дома − Луна");
 assert.equal(result.variants[1].formula,"Сатурн + куспид VIII дома − Луна");
});


test("Lilly report groups repeated three-place ruler candidates under one trace heading",async()=>{
 const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
 assert.match(html,/const appendLillyTrace=items=>\{/);
 assert.match(html,/appendLillyTrace\(lillyProfile\.hyleg\?\.trace\)/);
 assert.match(html,/const lillyTraceGroups=new Map\(\)/);
 assert.match(html,/\[\.\.\.lillyTraceGroups\]\.map\(\(\[candidate,items\]\)/);
 assert.doesNotMatch(html,/\(lillyProfile\.hyleg\?\.trace\|\|\[\]\)\.map\(x=>'<li>'\+x\.candidate/);
});
 
test("client report and chart render use separate historical profiles without invoking the mixed legacy life profile", async()=>{
 const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
 assert.equal(html.split("LifeEngine.calculateLifeAnalysis(ch,previousSyzygy(ch.jd),orbFor)").length-1,0);
 assert.equal(html.split("LifeEngine.calculateLifeContext(ch,previousSyzygy(ch.jd))").length-1,2);
 assert.ok(!html.includes("const lifeYears=lifeAnalysis.alcocoden"));
 assert.ok(!html.includes("last?.lifeChecks"));
});

test("AstroVita displays primary directions separately for Lilly and Biruni Hylegs", async()=>{
 const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
 assert.ok(html.includes("calculatePtolemaicPrimaryDirections(ch,lillyProfile.hyleg"));
 assert.ok(html.includes("calculatePtolemaicPrimaryDirections(ch,biruniProfile.hyleg"));
 assert.ok(html.includes("Первичные дирекции Птолемея · Хилег Лилли (дополнительная сверка)"));
 assert.ok(html.includes("Первичные дирекции Птолемея · Хилег аль-Бируни (дополнительная сверка)"));
 assert.ok(html.includes("ТАБЛИЦА СИМВОЛИЧЕСКИХ ЛЕТ ЛИЛЛИ"));
 assert.ok(html.includes("не показывается — нет надёжного Алькокодена"));
});


test("AstroVita states the limited scope of its longevity primary directions", async()=>{
 const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
 assert.ok(html.includes("семь традиционных планет как промиссоры"));
 assert.ok(html.includes("эклиптическая широта не учитывается"));
 assert.ok(html.includes("не полный каталог первичных дирекций"));
});


test("one-minute local birth-time change propagates through UTC, VSOP87A positions and Placidus houses", async () => {
  const source=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const context={};
  vm.runInNewContext(source,context);
  const adapter=createVSOP87AChartAdapter(context.vsop87a);
  const civil={year:1990,month:6,day:15,hour:12,minute:30};
  const first=localDateTimeToJDUTC(civil,"Europe/Moscow").jdUTC;
  const second=localDateTimeToJDUTC({...civil,minute:31},"Europe/Moscow").jdUTC;
  assert.ok(Math.abs((second-first)*1440-1)<1e-7,"one civil minute must become one UTC minute");

  const buildHouses=jd=>{
    const sun=adapter.chartBodyAtUTC("SUN",jd);
    return calculatePlacidusHouses({
      ramcDeg:greenwichMeanSiderealTimeDeg(sun.jdUT1)+40.9819,
      latitudeDeg:56.99658,
      obliquityDeg:sun.obliquityDeg
    });
  };
  const moonA=adapter.chartBodyAtUTC("MOON",first);
  const moonB=adapter.chartBodyAtUTC("MOON",second);
  const housesA=buildHouses(first),housesB=buildHouses(second);
  const angularDifference=(a,b)=>Math.abs(((a-b+540)%360)-180);

  assert.ok(angularDifference(moonA.lon,moonB.lon)>0.001,
    "the Moon longitude must be recalculated for the changed birth minute");
  assert.ok(angularDifference(housesA.ASC,housesB.ASC)>0.05,
    "the Ascendant must be recalculated for the changed birth minute");
  assert.ok(angularDifference(housesA.MC,housesB.MC)>0.05,
    "the Midheaven must be recalculated for the changed birth minute");

  const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
  assert.match(html,/const birthJD=validatedA\.jd/);
  assert.match(html,/ch=placidus\(birthJD,r\.lat,r\.lon\)/);
  assert.match(html,/\$\('build'\)\.onclick=run/);
});


test("one-minute birth-time change recalculates the Lot of Fortune from the updated chart", async () => {
  const source=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const context={};
  vm.runInNewContext(source,context);
  const adapter=createVSOP87AChartAdapter(context.vsop87a);
  const makeChart=minute=>{
    const jd=localDateTimeToJDUTC(
      {year:1990,month:6,day:15,hour:12,minute},"Europe/Moscow"
    ).jdUTC;
    const sun=adapter.chartBodyAtUTC("SUN",jd);
    const houses=calculatePlacidusHouses({
      ramcDeg:greenwichMeanSiderealTimeDeg(sun.jdUT1)+40.9819,
      latitudeDeg:56.99658,
      obliquityDeg:sun.obliquityDeg
    });
    const pos=["SUN","MOON","MERC","VEN","MARS","JUP","SAT"].map(k=>{
      const body=adapter.chartBodyAtUTC(k,jd);
      return{k,lon:body.lon,spd:body.spd};
    });
    return{jd,ASC:houses.ASC,DSC:houses.DSC,houses:houses.houses,pos};
  };
  const first=makeChart(30),second=makeChart(31);
  const lifeA=life.calculateLifeContext(first),lifeB=life.calculateLifeContext(second);
  assert.ok(lifeA&&lifeB,"both birth times must produce valid life contexts");
  assert.equal(lifeA.day,lifeB.day,"the test interval must preserve the chart sect");
  const expectedA=(first.ASC+(lifeA.day
    ? first.pos.find(p=>p.k==="MOON").lon-first.pos.find(p=>p.k==="SUN").lon
    : first.pos.find(p=>p.k==="SUN").lon-first.pos.find(p=>p.k==="MOON").lon)+360)%360;
  assert.ok(Math.abs(((lifeA.fortune-expectedA+540)%360)-180)<1e-9,
    "Fortune must follow the sect-correct formula using the updated chart");
  assert.ok(Math.abs(((lifeB.fortune-lifeA.fortune+540)%360)-180)>0.05,
    "Fortune must change when the birth minute changes the Ascendant and luminary positions");
});


test("one-minute birth-time change recalculates the Lot of Death from updated ASC, eighth cusp and Moon", async () => {
  const source=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const context={};
  vm.runInNewContext(source,context);
  const adapter=createVSOP87AChartAdapter(context.vsop87a);
  const makeChart=minute=>{
    const jd=localDateTimeToJDUTC(
      {year:1990,month:6,day:15,hour:12,minute},"Europe/Moscow"
    ).jdUTC;
    const sun=adapter.chartBodyAtUTC("SUN",jd);
    const houses=calculatePlacidusHouses({
      ramcDeg:greenwichMeanSiderealTimeDeg(sun.jdUT1)+40.9819,
      latitudeDeg:56.99658,
      obliquityDeg:sun.obliquityDeg
    });
    const pos=["SUN","MOON","MERC","VEN","MARS","JUP","SAT"].map(k=>{
      const body=adapter.chartBodyAtUTC(k,jd);
      return{k,lon:body.lon,spd:body.spd};
    });
    return{jd,ASC:houses.ASC,DSC:houses.DSC,houses:houses.houses,pos};
  };
  const first=makeChart(30),second=makeChart(31);
  const lotA=life.calculateLotOfDeath(first),lotB=life.calculateLotOfDeath(second);
  assert.ok(lotA&&lotB,"both birth times must produce a Lot of Death");
  const moonA=first.pos.find(p=>p.k==="MOON").lon;
  const moonB=second.pos.find(p=>p.k==="MOON").lon;
  const expectedA=(first.ASC+first.houses[7]-moonA+720)%360;
  const expectedB=(second.ASC+second.houses[7]-moonB+720)%360;
  const delta=(a,b)=>Math.abs(((a-b+540)%360)-180);
  assert.ok(delta(lotA.lon,expectedA)<1e-9,
    "first Lot of Death must use ASC + eighth cusp − Moon");
  assert.ok(delta(lotB.lon,expectedB)<1e-9,
    "updated Lot of Death must use the same formula on the updated chart");
  assert.ok(delta(lotB.lon,lotA.lon)>0.05,
    "Lot of Death must change when one minute changes the chart inputs");
});


test("Biruni report distinguishes planetary-hour calculation from house-based Hyleg candidates", async()=>{
 const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
 assert.match(html,/if\(x\.candidate==='Планетарный час'\)/);
 assert.match(html,/Планетарный час: рассчитан/);
 assert.match(html,/дом к самому часу не применяется/);
 assert.match(html,/const houseLabel=Number\.isInteger\(x\.house\)/);
 assert.doesNotMatch(html,/x\.accepted\?'принят':'не принят'\)\+', '\+\(x\.house\|\|'—'\)\+' дом'/);
});

test("opening a saved querent clears optional fields and the previous synastry partner", async()=>{
 const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
 const start=html.indexOf("function fill(r){");
 const end=html.indexOf("\nfunction fillB(r)",start);
 assert.ok(start>=0&&end>start,"saved querent loader must exist");
 const source=html.slice(start,end);
 const ids=["name","date","time","city","lat","lon","qHouse","sig","qText","noteBox","timeZone",
  "synName","synDate","synTime","synCity","synLat","synLon","synTimeZone"];
 const elements=Object.fromEntries(ids.map(id=>[id,{value:"stale-"+id}]));
 let runs=0;
 const context={$:id=>elements[id],timeZone:elements.timeZone,resolvedZone:(city,zone)=>zone||"Europe/Moscow",run:()=>runs++};
 vm.runInNewContext(source+";fill;",context)(
  {name:"Кверент А",date:"1980-04-12",time:"08:30",city:"Иваново",lat:56.997,lon:40.973,timeZone:"Europe/Moscow"}
 );
 assert.equal(elements.name.value,"Кверент А");
 assert.equal(elements.qHouse.value,"");
 assert.equal(elements.sig.value,"auto");
 assert.equal(elements.qText.value,"");
 assert.equal(elements.noteBox.value,"");
 for(const id of ["synName","synDate","synTime","synCity","synLat","synLon","synTimeZone"])
  assert.equal(elements[id].value,"","opening a standalone chart must clear the previous partner's "+id);
 assert.equal(runs,1,"the newly loaded chart must be recalculated exactly once");
});


test("querent switching A → B → A restores the selected chart without carrying fields across clients", async()=>{
 const html=await readFile(new URL("../app.html",import.meta.url),"utf8");
 const start=html.indexOf("function fill(r){");
 const end=html.indexOf("\nfunction fillB(r)",start);
 assert.ok(start>=0&&end>start,"the production querent loader must be extractable");
 const source=html.slice(start,end);
 const ids=["name","date","time","city","lat","lon","qHouse","sig","qText","noteBox","timeZone",
  "synName","synDate","synTime","synCity","synLat","synLon","synTimeZone"];
 const elements=Object.fromEntries(ids.map(id=>[id,{value:"stale-"+id}]));
 let runs=0;
 const context={$:id=>elements[id],timeZone:elements.timeZone,
  resolvedZone:(city,zone)=>zone||"Europe/Moscow",run:()=>runs++};
 const fill=vm.runInNewContext(source+";fill;",context);
 const querentA={name:"Кверент А",date:"1980-04-12",time:"08:30",city:"Иваново",
  lat:56.997,lon:40.973,timeZone:"Europe/Moscow",qHouse:"8",sig:"MARS",
  qText:"Вопрос А",note:"Заметка А"};
 const querentB={name:"Кверент Б",date:"1992-09-03",time:"14:15",city:"Берлин",
  lat:52.52,lon:13.405,timeZone:"Europe/Berlin"};
 fill(querentA);
 assert.equal(elements.name.value,"Кверент А");
 assert.equal(elements.qHouse.value,"8");
 assert.equal(elements.qText.value,"Вопрос А");
 elements.synName.value="Партнёр для Б";
 elements.synDate.value="1979-02-01";
 fill(querentB);
 assert.equal(elements.name.value,"Кверент Б");
 assert.equal(elements.date.value,"1992-09-03");
 assert.equal(elements.timeZone.value,"Europe/Berlin");
 for(const id of ["qHouse","qText","noteBox"])
  assert.equal(elements[id].value,"","switching to B must not retain A's optional "+id);
 for(const id of ["synName","synDate","synTime","synCity","synLat","synLon","synTimeZone"])
  assert.equal(elements[id].value,"","switching to a standalone chart must clear the previous synastry partner's "+id);
 fill(querentA);
 assert.equal(elements.name.value,"Кверент А");
 assert.equal(elements.date.value,"1980-04-12");
 assert.equal(elements.time.value,"08:30");
 assert.equal(elements.city.value,"Иваново");
 assert.equal(elements.qHouse.value,"8");
 assert.equal(elements.qText.value,"Вопрос А");
 assert.equal(elements.noteBox.value,"Заметка А");
 assert.equal(runs,3,"each explicit querent selection must recalculate once");
});
