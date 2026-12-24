/* Generated from aspect-events.js by scripts/build-aspect-events-browser.mjs. */
(function(global){
/**
 * Find exact crossings of AstroVita's five supported aspects.
 *
 * The supplied position functions must return { lon, spd } in degrees and
 * degrees/day in one common zodiac/frame. This detects crossings, including
 * repeated crossings caused by retrograde loops; tangential touches without
 * a sign change are intentionally not reported by this first version.
 */
const SUPPORTED = Object.freeze([0, 60, 90, 120, 180]);
const norm = value => ((value % 360) + 360) % 360;
const signed = value => ((value + 540) % 360) - 180;

function validatePosition(position, label) {
  if (!position || !Number.isFinite(position.lon) || !Number.isFinite(position.spd)) {
    throw new TypeError(label + " must return finite lon and spd values");
  }
}

function validateOptions(options) {
  if (!options || typeof options.positionA !== "function" || typeof options.positionB !== "function") {
    throw new TypeError("positionA and positionB must be functions");
  }
  if (!Number.isFinite(options.startJD) || !Number.isFinite(options.endJD) || options.endJD <= options.startJD) {
    throw new RangeError("A finite increasing JD interval is required");
  }
  const stepDays = options.stepDays ?? 1;
  const timeToleranceDays = options.timeToleranceDays ?? 1e-8;
  const maxIterations = options.maxIterations ?? 80;
  if (!Number.isFinite(stepDays) || stepDays <= 0) throw new RangeError("stepDays must be positive");
  if (!Number.isFinite(timeToleranceDays) || timeToleranceDays <= 0) throw new RangeError("timeToleranceDays must be positive");
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > 200) {
    throw new RangeError("maxIterations must be an integer from 1 to 200");
  }
  return { ...options, stepDays, timeToleranceDays, maxIterations };
}

function relativeAt(options, jd) {
  const a = options.positionA(jd);
  const b = options.positionB(jd);
  validatePosition(a, "positionA");
  validatePosition(b, "positionB");
  return { raw: norm(b.lon - a.lon), relativeSpeedDegPerDay: b.spd - a.spd };
}

function targetsBetween(low, high, aspectDeg) {
  const bases = aspectDeg === 0 || aspectDeg === 180
    ? [aspectDeg]
    : [aspectDeg, -aspectDeg];
  const targets = [];
  for (const base of bases) {
    const first = Math.ceil((low - base) / 360);
    const last = Math.floor((high - base) / 360);
    for (let k = first; k <= last; k++) targets.push(base + 360 * k);
  }
  return [...new Set(targets)].sort((a, b) => a - b);
}

function refineStation(options, left, right) {
  let lo = left.jd, hi = right.jd;
  let flo = left.speed, fhi = right.speed;
  if (Math.abs(flo) < 1e-13) return lo;
  if (Math.abs(fhi) < 1e-13) return hi;
  if (flo * fhi > 0) return null;
  for (let i = 0; i < options.maxIterations && hi - lo > options.timeToleranceDays; i++) {
    const mid = (lo + hi) / 2;
    const fm = relativeAt(options, mid).relativeSpeedDegPerDay;
    if (Math.abs(fm) < 1e-12) return mid;
    if (flo * fm <= 0) {
      hi = mid;
      fhi = fm;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

function refineCrossing(options, t0, t1, u0, u1, target) {
  const phaseAt = jd => {
    const fraction = (jd - t0) / (t1 - t0);
    const predicted = u0 + (u1 - u0) * fraction;
    const { raw } = relativeAt(options, jd);
    return predicted + signed(raw - norm(predicted)) - target;
  };
  let lo = t0, hi = t1;
  let flo = phaseAt(lo), fhi = phaseAt(hi);
  if (Math.abs(flo) < 1e-13) return lo;
  if (Math.abs(fhi) < 1e-13) return hi;
  if (flo * fhi > 0) return null;
  for (let i = 0; i < options.maxIterations && hi - lo > options.timeToleranceDays; i++) {
    const mid = (lo + hi) / 2;
    const fm = phaseAt(mid);
    if (Math.abs(fm) < 1e-12) return mid;
    if (flo * fm <= 0) {
      hi = mid;
      fhi = fm;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

/**
 * Return sorted exact aspect crossings in [startJD, endJD].
 * Options: positionA, positionB, startJD, endJD, aspectDeg, stepDays?,
 * timeToleranceDays?, maxIterations?.
 */
function findExactAspectEvents(input) {
  const options = validateOptions(input);
  const aspects = options.aspectDeg === undefined ? SUPPORTED : [options.aspectDeg];
  if (aspects.some(deg => !SUPPORTED.includes(deg))) {
    throw new RangeError("Only 0, 60, 90, 120 and 180 degree aspects are supported");
  }

  const count = Math.ceil((options.endJD - options.startJD) / options.stepDays);
  const samples = [];
  for (let i = 0; i <= count; i++) {
    const jd = i === count ? options.endJD : Math.min(options.startJD + i * options.stepDays, options.endJD);
    const state = relativeAt(options, jd);
    samples.push({ jd, raw: state.raw, speed: state.relativeSpeedDegPerDay });
  }

  // Insert relative-motion stations before unwrapping. This catches a pair
  // of aspect crossings hidden inside one coarse interval around a reversal.
  const stations = [];
  for (let i = 0; i < samples.length - 1; i++) {
    const left = samples[i], right = samples[i + 1];
    if (left.speed * right.speed < 0) {
      const jd = refineStation(options, left, right);
      if (jd !== null && jd > left.jd + options.timeToleranceDays &&
          jd < right.jd - options.timeToleranceDays) {
        const state = relativeAt(options, jd);
        stations.push({ jd, raw: state.raw, speed: state.relativeSpeedDegPerDay });
      }
    }
  }
  samples.push(...stations);
  samples.sort((a, b) => a.jd - b.jd);

  let unwrapped = samples[0].raw;
  samples[0].phase = unwrapped;
  for (let i = 1; i < samples.length; i++) {
    unwrapped += signed(samples[i].raw - samples[i - 1].raw);
    samples[i].phase = unwrapped;
  }

  const events = [];
  for (const aspectDeg of aspects) {
    for (let i = 0; i < samples.length - 1; i++) {
      const left = samples[i], right = samples[i + 1];
      if (Math.abs(right.phase - left.phase) < 1e-14) continue;
      for (const target of targetsBetween(
        Math.min(left.phase, right.phase),
        Math.max(left.phase, right.phase),
        aspectDeg
      )) {
        const jd = refineCrossing(options, left.jd, right.jd, left.phase, right.phase, target);
        if (jd === null) continue;
        const state = relativeAt(options, jd);
        if (events.some(event => event.aspectDeg === aspectDeg && Math.abs(event.jd - jd) <= options.timeToleranceDays * 2)) continue;
        events.push(Object.freeze({
          jd,
          aspectDeg,
          targetPhaseDeg: target,
          relativeSpeedDegPerDay: state.relativeSpeedDegPerDay,
          direction: state.relativeSpeedDegPerDay > 0 ? "increasing" :
            state.relativeSpeedDegPerDay < 0 ? "decreasing" : "stationary"
        }));
      }
    }
  }
  return events.sort((a, b) => a.jd - b.jd || a.aspectDeg - b.aspectDeg);
}

 global.AstroAspectEvents=Object.freeze({findExactAspectEvents});
})(globalThis);
