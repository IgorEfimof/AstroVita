/**
 * IAU 2006 bias-precession and mean-ecliptic frame transformation.
 *
 * Independent JavaScript implementation of the IAU 2006
 * Fukushima-Williams precession-bias model (SOFA model equations).
 * It is NOT SOFA software and is not endorsed by the IAU SOFA Board.
 *
 * Source vector convention:
 * JPL Approximate Positions Table 1, J2000 mean ecliptic/equinox XYZ.
 * JPL documents the fixed J2000 obliquity rotation (23.43928 deg =
 * 84381.408 arcsec) to equatorial "ICRF" / "J2000 frame"; this
 * implementation then applies IAU 2006
 * bias-precession and date obliquity to reach mean ecliptic/equinox of date.
 *
 * Time argument is JD TT. This module transforms positions only.
 * Velocity vectors require the time derivative of the frame matrix.
 */
const D2R = Math.PI / 180;
const AS2R = D2R / 3600;
const J2000 = 2451545.0;
const DAYS_PER_CENTURY = 36525.0;
export const JPL_ECLIPTIC_J2000_OBLIQUITY_ARCSEC = 84381.408; // JPL Table 1: epsilon = 23.43928 deg
const EPSILON_J2000 = JPL_ECLIPTIC_J2000_OBLIQUITY_ARCSEC * AS2R;

const identity = () => [[1,0,0],[0,1,0],[0,0,1]];

function multiplyMatrices(a,b) {
  return a.map((row,i)=>b[0].map((_,j)=>row.reduce((s,v,k)=>s+v*b[k][j],0)));
}

function transpose(m) {
  return m[0].map((_,j)=>m.map(row=>row[j]));
}

function rotateX(phi) {
  const c=Math.cos(phi),s=Math.sin(phi);
  return [[1,0,0],[0,c,s],[0,-s,c]];
}

function rotateZ(phi) {
  const c=Math.cos(phi),s=Math.sin(phi);
  return [[c,s,0],[-s,c,0],[0,0,1]];
}

function applyMatrix(m,v) {
  return m.map(row=>row[0]*v.x+row[1]*v.y+row[2]*v.z);
}

function vectorObject(a,meta={}) {
  return {x:a[0],y:a[1],z:a[2],...meta};
}

/** IAU 2006 mean obliquity of date, radians; input JD TT. */
export function meanObliquityIAU2006(jdTT) {
  if (!Number.isFinite(jdTT)) throw new TypeError("jdTT must be finite");
  const t=(jdTT-J2000)/DAYS_PER_CENTURY;
  return (84381.406+(-46.836769+(-0.0001831+(0.00200340+(-0.000000576-0.0000000434*t)*t)*t)*t)*t)*AS2R;
}

/** Fukushima-Williams precession-bias matrix: GCRS -> mean equator of date. */
export function biasPrecessionMatrixIAU2006(jdTT) {
  if (!Number.isFinite(jdTT)) throw new TypeError("jdTT must be finite");
  const t=(jdTT-J2000)/DAYS_PER_CENTURY;
  const gamb=(-0.052928+(10.556378+(0.4932044+(-0.00031238+(-0.000002788+0.0000000260*t)*t)*t)*t)*t)*AS2R;
  const phib=(84381.412819+(-46.811016+(0.0511268+(0.00053289+(-0.000000440-0.0000000176*t)*t)*t)*t)*t)*AS2R;
  const psib=(-0.041775+(5038.481484+(1.5584175+(-0.00018522+(-0.000026452-0.0000000148*t)*t)*t)*t)*t)*AS2R;
  const epsa=meanObliquityIAU2006(jdTT);

  // Fukushima-Williams sequence: Rx(-epsa) Rz(-psib) Rx(phib) Rz(gamb).
  let r=identity();
  r=multiplyMatrices(rotateZ(gamb),r);
  r=multiplyMatrices(rotateX(phib),r);
  r=multiplyMatrices(rotateZ(-psib),r);
  r=multiplyMatrices(rotateX(-epsa),r);
  return r;
}

/**
 * Matrix mapping JPL J2000 mean-ecliptic XYZ to mean ecliptic/equinox of date.
 * Chain: ecliptic J2000 -> equatorial J2000 -> mean equatorial date
 * -> mean ecliptic date.
 */
export function jplEclipticJ2000ToMeanEclipticDateMatrix(jdTT) {
  const bp=biasPrecessionMatrixIAU2006(jdTT);
  return multiplyMatrices(
    rotateX(meanObliquityIAU2006(jdTT)),
    multiplyMatrices(bp,rotateX(-EPSILON_J2000))
  );
}

export function transformJplJ2000ToMeanEclipticDate(vector,jdTT) {
  if (!vector || ![vector.x,vector.y,vector.z].every(Number.isFinite)) {
    throw new TypeError("A finite XYZ vector is required");
  }
  const matrix=jplEclipticJ2000ToMeanEclipticDateMatrix(jdTT);
  return vectorObject(applyMatrix(matrix,vector),{
    jdTT,frame:"mean ecliptic and equinox of date",
    sourceFrame:"JPL J2000 mean ecliptic",
    transform:"IAU 2006 bias-precession (position only)"
  });
}

export function transformMeanEclipticDateToJplJ2000(vector,jdTT) {
  if (!vector || ![vector.x,vector.y,vector.z].every(Number.isFinite)) {
    throw new TypeError("A finite XYZ vector is required");
  }
  const matrix=transpose(jplEclipticJ2000ToMeanEclipticDateMatrix(jdTT));
  return vectorObject(applyMatrix(matrix,vector),{
    jdTT,frame:"J2000 mean ecliptic",
    sourceFrame:"mean ecliptic and equinox of date",
    transform:"inverse IAU 2006 bias-precession (position only)"
  });
}

export function matrixOrthogonalityError(matrix) {
  const product=multiplyMatrices(matrix,transpose(matrix));
  let max=0;
  for(let i=0;i<3;i++) for(let j=0;j<3;j++) {
    max=Math.max(max,Math.abs(product[i][j]-(i===j?1:0)));
  }
  return max;
}

export function jplJ2000FrameMetadata() {
  return {
    source:"JPL Approximate Positions of the Planets, Table 1",
    sourceFrame:"J2000 mean ecliptic/equinox",
    equatorialAlignment:"JPL describes the fixed-obliquity equatorial form as ICRF/J2000; treated here as ICRS-aligned within the published frame-alignment caveat.",
    model:"IAU 2006 Fukushima-Williams bias-precession",
    limitations:[
      "This does not improve the intrinsic accuracy of JPL Table 1.",
      "The JPL-to-ICRS alignment is not a substitute for a direct Horizons comparison.",
      "Only position vectors are transformed; velocity vectors need the matrix time derivative.",
      "Output is mean ecliptic of date, not true ecliptic of date; nutation is not applied."
    ]
  };
}
