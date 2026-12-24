/**
 * VSOP87A dynamical-ecliptic J2000 -> ICRS -> mean ecliptic/equinox of date.
 *
 * VSOP87A source frame and the ecliptic-to-FK5 matrix are taken from the
 * published VSOP87 reference file (Bretagnon & Francou, 1988).
 *
 * The FK5-to-Hipparcos/ICRS orientation rotation is derived from the published
 * IAU SOFA iauFk5hip/iauRv2m model constants and rotation convention.
 * This file contains an independent derived implementation, not SOFA code.
 *
 * Required attribution: this work uses routines and computations derived
 * from software provided by SOFA under the SOFA license; it is not software
 * provided by or endorsed by SOFA. This implementation differs by applying
 * only the FK5-to-ICRS orientation at J2000 (not the spin term) to position
 * vectors, then composing that rotation with the AstroVita IAU 2006
 * bias-precession transformation. No SOFA source file is copied here.
 *
 * Position-only transformation. A time derivative of the complete matrix
 * is not provided; calculate longitude rates from transformed positions
 * evaluated at nearby epochs.
 */
import {
  biasPrecessionMatrixIAU2006,
  meanObliquityIAU2006
} from "./frames-iau2006.js";

const D2R=Math.PI/180;
const AS2R=D2R/3600;

const VSOP87A_DYNAMICAL_ECLIPTIC_TO_FK5_EQUATORIAL_J2000=Object.freeze([
  [1.000000000000, 0.000000440360, -0.000000190919],
  [-0.000000479966, 0.917482137087, -0.397776982902],
  [0.000000000000, 0.397776982902, 0.917482137087]
]);

// IAU SOFA FK5-to-Hipparcos orientation vector, radians.
// Hipparcos is the practical realization of ICRS for this frame rotation.
const FK5_TO_ICRS_ORIENTATION_ARCSEC=Object.freeze([
  -19.9e-3/1000,
  -9.1e-3/1000,
  22.9e-3/1000
]);

function multiplyMatrices(a,b) {
  return a.map(row=>b[0].map((_,j)=>row.reduce((sum,value,k)=>sum+value*b[k][j],0)));
}
function applyMatrix(m,v) {
  return m.map(row=>row[0]*v.x+row[1]*v.y+row[2]*v.z);
}
function rotationVectorToMatrix(vector) {
  const w=vector.map(value=>value*AS2R);
  const angle=Math.hypot(...w);
  if(angle===0) return [[1,0,0],[0,1,0],[0,0,1]];
  const [x0,y0,z0]=w;
  const x=x0/angle,y=y0/angle,z=z0/angle;
  const s=Math.sin(angle),c=Math.cos(angle),f=1-c;
  // Same active rotation convention as the published SOFA rv2m equations.
  return [
    [x*x*f+c, x*y*f+z*s, x*z*f-y*s],
    [y*x*f-z*s, y*y*f+c, y*z*f+x*s],
    [z*x*f+y*s, z*y*f-x*s, z*z*f+c]
  ];
}
function rotateX(angle) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return [[1,0,0],[0,c,s],[0,-s,c]];
}

const FK5_TO_ICRS=rotationVectorToMatrix(FK5_TO_ICRS_ORIENTATION_ARCSEC);
const VSOP87A_TO_ICRS=multiplyMatrices(
  FK5_TO_ICRS,
  VSOP87A_DYNAMICAL_ECLIPTIC_TO_FK5_EQUATORIAL_J2000
);

export function transformVSOP87AJ2000ToICRS(vector) {
  if(!vector || ![vector.x,vector.y,vector.z].every(Number.isFinite)) {
    throw new TypeError("A finite VSOP87A XYZ vector is required");
  }
  const [x,y,z]=applyMatrix(VSOP87A_TO_ICRS,vector);
  return Object.freeze({
    x,y,z,
    frame:"ICRS",
    sourceFrame:"VSOP87A dynamical ecliptic/equinox J2000",
    transform:"published VSOP87A-to-FK5 matrix + FK5-to-ICRS orientation"
  });
}

export function transformICRSToMeanEclipticDate(vector,jdTT) {
  if(!vector || ![vector.x,vector.y,vector.z].every(Number.isFinite)) {
    throw new TypeError("A finite ICRS XYZ vector is required");
  }
  if(!Number.isFinite(jdTT)) throw new TypeError("jdTT must be finite");
  const matrix=multiplyMatrices(
    rotateX(meanObliquityIAU2006(jdTT)),
    biasPrecessionMatrixIAU2006(jdTT)
  );
  const [x,y,z]=applyMatrix(matrix,vector);
  return Object.freeze({
    x,y,z,jdTT,
    frame:"mean ecliptic and equinox of date",
    sourceFrame:"ICRS",
    transform:"IAU 2006 bias-precession + mean obliquity"
  });
}

export function transformVSOP87AJ2000ToMeanEclipticDate(vector,jdTT) {
  return transformICRSToMeanEclipticDate(
    transformVSOP87AJ2000ToICRS(vector),
    jdTT
  );
}

export function vsop87AFrameOrthogonalityError() {
  const product=multiplyMatrices(VSOP87A_TO_ICRS,transpose(VSOP87A_TO_ICRS));
  let max=0;
  for(let i=0;i<3;i++) for(let j=0;j<3;j++) {
    max=Math.max(max,Math.abs(product[i][j]-(i===j?1:0)));
  }
  return max;
}
function transpose(m) {
  return m[0].map((_,j)=>m.map(row=>row[j]));
}

export const VSOP87A_FRAME_METADATA=Object.freeze({
  source:"Bretagnon & Francou 1988, VSOP87A",
  sourceFrame:"dynamical ecliptic and equinox J2000",
  intermediateFrame:"FK5 equatorial J2000",
  targetFrame:"ICRS / mean ecliptic and equinox of date",
  fk5IcrsOrientationArcsec:FK5_TO_ICRS_ORIENTATION_ARCSEC,
  includesFk5Spin:false,
  positionOnly:true
});
