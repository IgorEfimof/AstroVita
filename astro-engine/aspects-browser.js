/* Generated from aspects.js by scripts/build-aspects-browser.mjs. */
(function(global){
/**
 * Pure aspect geometry and applying/separating classification.
 *
 * Longitudes and speeds must use one common zodiac/frame and degrees/day.
 * Only AstroVita's five supported Ptolemaic aspects are accepted.
 */
const SUPPORTED = Object.freeze([0, 60, 90, 120, 180]);
const norm = value => ((value % 360) + 360) % 360;
const signed = value => ((value + 540) % 360) - 180;

function validateBody(body, label) {
  if (!body || !Number.isFinite(body.lon) || !Number.isFinite(body.spd)) {
    throw new TypeError(label + " must provide finite lon and spd values");
  }
}

function signedErrorToAspect(delta, aspectDeg) {
  const direct = signed(delta - aspectDeg);
  const mirrored = signed(delta + aspectDeg);
  return Math.abs(direct) <= Math.abs(mirrored) ? direct : mirrored;
}

/**
 * Return angular error and motion for one pair/aspect.
 * Applying means the absolute error is decreasing at the supplied instant.
 */
function aspectMotion(a, b, aspectDeg, exactToleranceDeg = 1e-7) {
  validateBody(a, "Body A");
  validateBody(b, "Body B");
  if (!SUPPORTED.includes(aspectDeg)) {
    throw new RangeError("Unsupported aspect: " + aspectDeg);
  }
  if (!Number.isFinite(exactToleranceDeg) || exactToleranceDeg < 0) {
    throw new RangeError("exactToleranceDeg must be finite and non-negative");
  }

  const delta = norm(b.lon - a.lon);
  const directError = signed(delta - aspectDeg);
  const mirroredError = signed(delta + aspectDeg);
  const branchAmbiguous = aspectDeg !== 0 && aspectDeg !== 180 && Math.abs(Math.abs(directError) - Math.abs(mirroredError)) <= 1e-12;
  const errorDeg = signedErrorToAspect(delta, aspectDeg);
  const relativeSpeedDegPerDay = b.spd - a.spd;
  const orbDeg = Math.abs(errorDeg);

  let motion = "stationary";
  if (branchAmbiguous) {
    motion = "ambiguous";
  } else if (orbDeg <= exactToleranceDeg) {
    motion = "exact";
  } else if (Math.abs(relativeSpeedDegPerDay) > 1e-12) {
    motion = errorDeg * relativeSpeedDegPerDay < 0 ? "applying" : "separating";
  }

  return Object.freeze({
    aspectDeg,
    errorDeg,
    orbDeg,
    relativeSpeedDegPerDay,
    branchAmbiguous,
    motion,
    applying: motion === "applying"
  });
}

function supportedAspectDegrees() {
  return [...SUPPORTED];
}

 global.AstroAspects=Object.freeze({aspectMotion,supportedAspectDegrees});
})(globalThis);
