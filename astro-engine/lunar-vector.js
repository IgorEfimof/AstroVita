/**
 * Meeus Chapter 47 truncated ELP-2000/82 lunar position series.
 * Input: JD TT. Output: geocentric Moon vector in mean ecliptic/equinox of date.
 * Accuracy of the truncated series is approximately 10 arcsec longitude,
 * 4 arcsec latitude (Meeus tables 47.A and 47.B).
 *
 * The Earth-Moon barycenter correction is exposed separately:
 * Earth relative to EMB = -Moon(geocentric Earth->Moon)/(1 + Earth/Moon mass ratio).
 * Do not combine this date-ecliptic vector with J2000 vectors until transformed.
 *
 * Coefficients: Meeus, Astronomical Algorithms, 2nd ed., tables 47.A/47.B.
 */
const D2R = Math.PI / 180;
const AU_KM = 149597870.7;
export const EARTH_MOON_MASS_RATIO = 81.30056907419062;

const LR = [
[0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],
[0,0,2,0,213618,-569925],[0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],
[2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],
[2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],
[0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],
[0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],
[4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824],
[1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],[2,-1,1,0,4036,-12831],
[2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403],
[0,1,-2,0,-2689,-7003],[2,0,-1,2,-2602,0],[2,-1,-2,0,2390,10056],
[1,0,1,0,-2348,6322],[2,-2,0,0,2236,-9884],[0,1,2,0,-2120,5751],
[0,2,0,0,-2069,0],[2,-2,-1,0,2048,-4950],[2,0,1,-2,-1773,4130],
[2,0,0,2,-1595,0],[4,-1,-1,0,1215,-3958],[0,0,2,2,-1110,0],
[3,0,-1,0,-892,3258],[2,1,1,0,-810,2616],[4,-1,-2,0,759,-1897],
[0,2,-1,0,-713,-2117],[2,2,-1,0,-700,2354],[2,1,-2,0,691,0],
[2,-1,0,-2,596,0],[4,0,1,0,549,-1423],[0,0,4,0,537,-1117],
[4,-1,0,0,520,-1571],[1,0,-2,0,-487,-1739],[2,1,0,-2,-399,0],
[0,0,2,-2,-381,-4421],[1,1,1,0,351,0],[3,0,-2,0,-340,0],
[4,0,-3,0,330,0],[2,-1,2,0,327,0],[0,2,1,0,-323,1165],
[1,1,-1,0,299,0],[2,0,3,0,294,0],[2,0,-1,-2,0,8752]
];
const B = [
[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],
[2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],[0,0,2,1,17198],
[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],
[2,0,1,1,4200],[2,1,0,-1,-3359],[2,-1,-1,1,2463],[2,-1,0,1,2211],
[2,-1,-1,-1,2065],[0,1,-1,-1,-1870],[4,0,-1,-1,1828],[0,1,0,1,-1794],
[0,0,0,3,-1749],[0,1,-1,1,-1565],[1,0,0,1,-1491],[0,1,1,1,-1475],
[0,1,1,-1,-1410],[0,1,0,-1,-1344],[1,0,0,-1,-1335],[0,0,3,1,1107],
[4,0,0,-1,1021],[4,0,-1,1,833],[0,0,1,-3,777],[4,0,-2,1,671],
[2,0,0,-3,607],[2,0,2,-1,596],[2,-1,1,-1,491],[2,0,-2,1,-451],
[0,0,3,-1,439],[2,0,2,1,422],[2,0,-3,-1,421],[2,1,-1,1,-366],
[2,1,0,1,-351],[4,0,0,1,331],[2,-1,1,1,315],[2,-2,0,-1,302],
[0,0,1,3,-283],[2,1,1,-1,-229],[1,1,0,-1,223],[1,1,0,1,223],
[0,1,-2,-1,-220],[2,1,-1,-1,-220],[1,0,1,1,-185],[2,-1,-2,-1,181],
[0,1,2,1,-177],[4,0,-2,-1,176],[4,-1,-1,-1,166],[1,0,1,-1,-164],
[4,0,1,-1,132],[1,0,-1,-1,-119],[4,-1,0,-1,115],[2,-2,0,1,107]
];

const norm = x => ((x % 360) + 360) % 360;
const rad = x => x * D2R;

function argumentsAt(jdTT) {
  if (!Number.isFinite(jdTT)) throw new TypeError("jdTT must be a finite Julian Date in TT");
  const t = (jdTT - 2451545.0) / 36525.0;
  const L = 218.3164477 + (481267.88123421 + (-0.0015786 + (1/538841 - t/65194000)*t)*t)*t;
  const D = 297.8501921 + (445267.1114034 + (-0.0018819 + (1/545868 - t/113065000)*t)*t)*t;
  const M = 357.5291092 + (35999.0502909 + (-0.0001536 + t/24490000)*t)*t;
  const Mp = 134.9633964 + (477198.8675055 + (0.0087414 + (1/69699.9 + t/14712000)*t)*t)*t;
  const F = 93.2720950 + (483202.0175233 + (-0.0036539 + (-1/3526000 + t/863310000)*t)*t)*t;
  const A1 = 119.75 + 131.849*t;
  const A2 = 53.09 + 479264.290*t;
  const A3 = 313.45 + 481266.484*t;
  return {t,L:norm(L),D:norm(D),M:norm(M),Mp:norm(Mp),F:norm(F),A1:norm(A1),A2:norm(A2),A3:norm(A3),E:1+(-0.002516-0.0000074*t)*t};
}

function periodicSum(table, args, coefficientIndex, trig) {
  let sum = 0;
  for (const row of table) {
    const [d,m,mp,f] = row;
    let coefficient = row[coefficientIndex];
    if (Math.abs(m) === 1) coefficient *= args.E;
    else if (Math.abs(m) === 2) coefficient *= args.E*args.E;
    const phase = rad(d*args.D + m*args.M + mp*args.Mp + f*args.F);
    sum += coefficient * (trig === "sin" ? Math.sin(phase) : Math.cos(phase));
  }
  return sum;
}

/** Geocentric Moon position in AU, mean ecliptic/equinox of date. */
export function lunarGeocentricVector(jdTT) {
  const a = argumentsAt(jdTT);
  let sigmaL = periodicSum(LR,a,4,"sin");
  const sigmaR = periodicSum(LR,a,5,"cos");
  let sigmaB = periodicSum(B,a,4,"sin");
  sigmaL += 3958*Math.sin(rad(a.A1)) + 1962*Math.sin(rad(a.L-a.F)) + 318*Math.sin(rad(a.A2));
  sigmaB += -2235*Math.sin(rad(a.L)) + 382*Math.sin(rad(a.A3))
    + 175*Math.sin(rad(a.A1-a.F)) + 175*Math.sin(rad(a.A1+a.F))
    + 127*Math.sin(rad(a.L-a.Mp)) - 115*Math.sin(rad(a.L+a.Mp));
  const lon = norm(a.L + sigmaL/1e6);
  const lat = sigmaB/1e6;
  const distanceKm = 385000.56 + sigmaR/1000;
  const distanceAU = distanceKm/AU_KM;
  const lambda=rad(lon), beta=rad(lat);
  const cb=Math.cos(beta);
  return {
    x:distanceAU*cb*Math.cos(lambda),
    y:distanceAU*cb*Math.sin(lambda),
    z:distanceAU*Math.sin(beta),
    lon,lat,distanceKm,distanceAU,jdTT,
    frame:"mean ecliptic and equinox of date",
    origin:"Earth center"
  };
}

/** Earth-center position relative to the Earth-Moon barycenter, in the same frame. */
export function earthRelativeToEMB(jdTT) {
  const moon = lunarGeocentricVector(jdTT);
  const scale = -1/(1+EARTH_MOON_MASS_RATIO);
  return {
    x:moon.x*scale,y:moon.y*scale,z:moon.z*scale,
    jdTT,frame:moon.frame,origin:"Earth-Moon barycenter"
  };
}

/**
 * Central-difference derivative of XYZ components in AU/day.
 * These components are expressed in the rotating mean-ecliptic-of-date frame;
 * this is not yet an inertial velocity vector. Do not use it for dynamics until
 * the frame-rotation derivative is included or the vector is transformed to J2000.
 */
export function lunarGeocentricState(jdTT, halfStepDays=0.001) {
  if (!(halfStepDays > 0) || !Number.isFinite(halfStepDays)) throw new RangeError("halfStepDays must be positive and finite");
  const p=lunarGeocentricVector(jdTT);
  const a=lunarGeocentricVector(jdTT-halfStepDays);
  const b=lunarGeocentricVector(jdTT+halfStepDays);
  return {...p,vx:(b.x-a.x)/(2*halfStepDays),vy:(b.y-a.y)/(2*halfStepDays),vz:(b.z-a.z)/(2*halfStepDays)};
}
