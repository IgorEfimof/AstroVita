/* Generated offline browser bundle from time-scales.js. Keep in sync with the tested source module. */
(function(global){
"use strict";
/**
 * Explicit astronomical time-scale conversion for AstroVita.
 *
 * Input: JD UTC produced from local civil time + IANA time zone.
 * Output: JD UT1 (UTC proxy), TT and TDB.
 *
 * For 1972 onward TT is derived from the published TAI-UTC step history.
 * Before 1972 there was no modern uniform UTC; the entered civil/GMT value
 * is treated as a UT1 proxy and TT is estimated with the NASA Espenak-Meeus
 * Delta-T polynomials. UT1 is kept as the UTC proxy in this first offline
 * implementation; since 1972, |UT1-UTC| is kept below 0.9 s by leap seconds.
 *
 * TDB-TT uses the standard short periodic approximation also used by the
 * Horizons validation scripts. This is not the full ~800-term SOFA iauDtdb.
 */
const DAY_SECONDS = 86400;
const JD_UNIX_EPOCH = 2440587.5;
const JD_1972_01_01 = 2441317.5;
const JD_J2000 = 2451545.0;
const horner = (t, coefficients) => coefficients.reduce((value, coefficient) => value*t+coefficient, 0);

const LEAP_SECONDS = Object.freeze([
  ["1972-01-01",10],["1972-07-01",11],["1973-01-01",12],
  ["1974-01-01",13],["1975-01-01",14],["1976-01-01",15],
  ["1977-01-01",16],["1978-01-01",17],["1979-01-01",18],
  ["1980-01-01",19],["1981-07-01",20],["1982-07-01",21],
  ["1983-07-01",22],["1985-07-01",23],["1988-01-01",24],
  ["1990-01-01",25],["1991-01-01",26],["1992-07-01",27],
  ["1993-07-01",28],["1994-07-01",29],["1996-01-01",30],
  ["1997-07-01",31],["1999-01-01",32],["2006-01-01",33],
  ["2009-01-01",34],["2012-07-01",35],["2015-07-01",36],
  ["2017-01-01",37]
].map(([date,offset]) => ({
  jd: Date.parse(date+"T00:00:00Z")/1000/DAY_SECONDS+JD_UNIX_EPOCH,
  offset
})));

function decimalYearFromJD(jdUTC) {
  const date = new Date((jdUTC-JD_UNIX_EPOCH)*DAY_SECONDS*1000);
  if (!Number.isFinite(date.getTime())) throw new RangeError("JD UTC is outside the supported calendar range");
  const year=date.getUTCFullYear();
  const yearStart=Date.UTC(year,0,1);
  const nextYearStart=Date.UTC(year+1,0,1);
  const fraction=(date.getTime()-yearStart)/(nextYearStart-yearStart);
  return year+fraction;
}

/** NASA Espenak-Meeus polynomial approximation for Delta-T, 1800–2050. */
function deltaTSeconds(jdUTC) {
  if (!Number.isFinite(jdUTC)) throw new TypeError("jdUTC must be finite");
  const y=decimalYearFromJD(jdUTC);
  if (y<1800 || y>2051) throw new RangeError("Delta-T model supports calendar years 1800–2050");
  let t;
  if (y<1860) {
    t=y-1800;
    return horner(t,[0.000000000875,-0.0000001699,0.0000121272,0.0041116,0.0068612,-0.332447,13.72]);
  }
  if (y<1900) {
    t=y-1860;
    return horner(t,[1/233174,-0.0004473624,0.01680668,-0.251754,0.5737,7.62]);
  }
  if (y<1920) {
    t=y-1900;
    return (((-0.000197*t+0.0061966)*t-0.0598939)*t+1.494119)*t-2.79;
  }
  if (y<1941) {
    t=y-1920;
    return ((0.0020936*t-0.076100)*t+0.84493)*t+21.20;
  }
  if (y<1961) {
    t=y-1950;
    return ((t/2547-1/233)*t+0.407)*t+29.07;
  }
  if (y<1986) {
    t=y-1975;
    return ((-t/718-1/260)*t+1.067)*t+45.45;
  }
  if (y<2005) {
    t=y-2000;
    return horner(t,[0.00002373599,0.000651814,0.0017275,-0.060374,0.3345,63.86]);
  }
  if (y<2050) {
    t=y-2000;
    return (0.005589*t+0.32217)*t+62.92;
  }
  t=(y-1820)/100;
  return -20+32*t*t-0.5628*(2150-y);
}

function taiMinusUtcSeconds(jdUTC) {
  if (!Number.isFinite(jdUTC)) throw new TypeError("jdUTC must be finite");
  if (jdUTC<JD_1972_01_01) return null;
  let offset=null;
  for (const entry of LEAP_SECONDS) {
    if (jdUTC>=entry.jd) offset=entry.offset;
    else break;
  }
  return offset;
}

/** Approximate TDB−TT in seconds (same model used by the Horizons checks). */
function tdbMinusTTSeconds(jdTT) {
  if (!Number.isFinite(jdTT)) throw new TypeError("jdTT must be finite");
  const g=(357.53+0.9856003*(jdTT-JD_J2000))*Math.PI/180;
  return 0.001658*Math.sin(g+0.0167*Math.sin(g));
}

/**
 * Convert JD UTC to the scales required by the astronomy engine.
 * jdUT1 is a UTC proxy: for modern UTC its physical difference is <0.9 s;
 * pre-1972 input is interpreted as UT1-like civil/GMT time.
 */
function astronomicalTimesFromUTC(jdUTC) {
  if (!Number.isFinite(jdUTC)) throw new TypeError("jdUTC must be finite");
  const date=new Date((jdUTC-JD_UNIX_EPOCH)*DAY_SECONDS*1000);
  if (!Number.isFinite(date.getTime())) throw new RangeError("JD UTC is outside the supported calendar range");
  const year=date.getUTCFullYear();
  if (year<1800 || year>2050) throw new RangeError("AstroVita time-scale conversion supports 1800–2050");

  const deltaT=deltaTSeconds(jdUTC);
  const taiMinusUTC=taiMinusUtcSeconds(jdUTC);
  const ttMinusUTC=taiMinusUTC===null ? deltaT : taiMinusUTC+32.184;
  const jdTT=jdUTC+ttMinusUTC/DAY_SECONDS;
  const tdbMinusTT=tdbMinusTTSeconds(jdTT);
  const jdTDB=jdTT+tdbMinusTT/DAY_SECONDS;

  return Object.freeze({
    jdUTC,
    jdUT1:jdUTC,
    jdTT,
    jdTDB,
    deltaTSeconds:deltaT,
    taiMinusUTCSeconds:taiMinusUTC,
    ttMinusUTCSeconds:ttMinusUTC,
    tdbMinusTTSeconds:tdbMinusTT,
    ut1Method:"UTC proxy; pre-1972 civil/GMT treated as UT1",
    ttMethod:taiMinusUTC===null?"NASA Espenak-Meeus Delta-T estimate":"TAI-UTC + 32.184 s",
    tdbMethod:"short periodic TDB-TT approximation; not full SOFA iauDtdb",
    futureLeapSeconds:"latest known TAI-UTC offset is held forward; update table if a future leap second is announced"
  });
}

global.AstroTimeScales=Object.freeze({
  deltaTSeconds,
  taiMinusUtcSeconds,
  tdbMinusTTSeconds,
  astronomicalTimesFromUTC
});
})(window);
