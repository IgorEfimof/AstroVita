/**
 * Mean lunar nodes (Meeus, Astronomical Algorithms, 2nd ed., Ch. 47.4).
 *
 * Input is Julian Date in Terrestrial Time (JD TT).
 * Output longitudes are measured from the mean equinox of date.
 * This is the MEAN ascending node, not the instantaneous/true osculating node.
 */
const norm = degrees => ((degrees % 360) + 360) % 360;

export function meanLunarNodes(jdTT) {
  if (!Number.isFinite(jdTT)) {
    throw new TypeError("jdTT must be a finite Julian Date in TT");
  }

  const T = (jdTT - 2451545.0) / 36525.0;
  const ascending = norm(
    125.04452
    - 1934.136261 * T
    + 0.0020708 * T * T
    + (T * T * T) / 450000.0
  );

  return {
    north: ascending,
    south: norm(ascending + 180),
    jdTT,
    frame: "mean ecliptic and equinox of date",
    model: "Meeus mean lunar node"
  };
}
