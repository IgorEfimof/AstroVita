/**
 * Dense geocentric ecliptic-longitude-rate comparison against JPL Horizons.
 *
 * Unlike a Cartesian velocity comparison, this checks the actual quantity
 * used by the chart to mark direct/retrograde motion: d(lambda)/d(TDB day)
 * in the mean ecliptic/equinox of date.
 *
 * Horizons positions are requested in ICRF. They are rotated into the JPL
 * Table-1 J2000 ecliptic convention, then both Horizons and model vectors
 * are transformed into the mean ecliptic/equinox of each date before rates
 * are differentiated. A one-day grid covers two years and captures stations.
 */
import { jplEarthCenteredVector } from "../astro-engine/geocentric.js";
import { transformJplJ2000ToMeanEclipticDate } from "../astro-engine/frames-iau2006.js";

const API="https://ssd.jpl.nasa.gov/api/horizons.api";
const D2R=Math.PI/180;
const R2D=180/Math.PI;
const EPSILON_JPL=23.43928*D2R;
const START="2025-01-01";
const STOP="2027-01-01";
const STEP_DAYS=1;
const BODIES=[
  {key:"MERC",id:"199",name:"Mercury"},
  {key:"VEN",id:"299",name:"Venus"},
  {key:"MARS",id:"499",name:"Mars"},
  {key:"JUP",id:"599",name:"Jupiter"},
  {key:"SAT",id:"699",name:"Saturn"}
];

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const wrap=x=>((x%360)+360)%360;
const signed=x=>((x+540)%360)-180;

function finiteNumber(value) {
  const s=value.trim();
  if(!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?$/.test(s)) return null;
  const n=Number(s.replace(/[dD]/,"E"));
  return Number.isFinite(n)?n:null;
}
function tdbToTt(jdTDB) {
  let jdTT=jdTDB;
  for(let i=0;i<3;i++) {
    const g=(357.53+0.9856003*(jdTT-2451545.0))*D2R;
    const delta=0.001658*Math.sin(g+0.0167*Math.sin(g));
    jdTT=jdTDB-delta/86400;
  }
  return jdTT;
}
function fromJplEquatorial(v) {
  const c=Math.cos(EPSILON_JPL),s=Math.sin(EPSILON_JPL);
  return {x:v.x,y:v.y*c+v.z*s,z:-v.y*s+v.z*c};
}
function longitude(v) {
  return wrap(Math.atan2(v.y,v.x)*R2D);
}
function parseHorizons(payload,body) {
  if(payload.error) throw new Error("Horizons API error: "+payload.error);
  const result=payload.result||"";
  const start=result.indexOf("$$SOE"),end=result.indexOf("$$EOE");
  if(start<0||end<=start) throw new Error("Horizons response has no ephemeris data for "+body.name);
  const header=result.slice(0,start).split(/\r?\n/);
  if(!header.some(line=>/Target body name/i.test(line)&&line.includes("("+body.id+")"))) {
    throw new Error("Horizons target mismatch for "+body.name);
  }
  if(!header.some(line=>/Center body name/i.test(line)&&line.includes("(399)"))) {
    throw new Error("Horizons center is not Earth center for "+body.name);
  }
  if(!header.some(line=>/Reference frame/i.test(line)&&/ICRF/i.test(line))) {
    throw new Error("Horizons frame is not ICRF for "+body.name);
  }
  if(!header.some(line=>/Output units/i.test(line)&&/AU-D/i.test(line))) {
    throw new Error("Horizons units are not AU-D for "+body.name);
  }
  const rows=[];
  for(const line of result.slice(start+5,end).split(/\r?\n/)) {
    const f=line.split(",");
    const jd=finiteNumber(f[0]);
    const xyz=f.slice(2,5).map(finiteNumber);
    if(Number.isFinite(jd)&&xyz.length===3&&xyz.every(Number.isFinite)) {
      rows.push({jd,x:xyz[0],y:xyz[1],z:xyz[2]});
    }
  }
  if(rows.length<700) throw new Error("Expected at least 700 daily Horizons vectors for "+body.name+", got "+rows.length);
  return {rows,apiVersion:payload.signature?.version};
}
async function fetchBody(body) {
  const params=new URLSearchParams({
    format:"json",
    COMMAND:"'"+body.id+"'",
    OBJ_DATA:"'NO'",
    MAKE_EPHEM:"'YES'",
    EPHEM_TYPE:"'VECTORS'",
    CENTER:"'@399'",
    START_TIME:"'"+START+"'",
    STOP_TIME:"'"+STOP+"'",
    STEP_SIZE:"'1 d'",
    TIME_TYPE:"'TDB'",
    REF_PLANE:"'FRAME'",
    REF_SYSTEM:"'ICRF'",
    VEC_CORR:"'NONE'",
    OUT_UNITS:"'AU-D'",
    VEC_TABLE:"'1'",
    CSV_FORMAT:"'YES'",
    VEC_LABELS:"'NO'"
  });
  const response=await fetch(API+"?"+params.toString(),{headers:{accept:"application/json"}});
  if(!response.ok) throw new Error("Horizons HTTP "+response.status+" for "+body.name);
  return parseHorizons(await response.json(),body);
}
function longitudeRates(rows) {
  return rows.map((row,i)=>{
    const a=rows[Math.max(0,i-1)],b=rows[Math.min(rows.length-1,i+1)];
    const dt=b.jd-a.jd;
    return dt>0?signed(b.lon-a.lon)/dt:0;
  });
}
function stations(rows,rate) {
  const out=[];
  for(let i=0;i<rate.length-1;i++) {
    if(rate[i]===0||rate[i]*rate[i+1]<0) {
      const fraction=rate[i]===rate[i+1]?0:-rate[i]/(rate[i+1]-rate[i]);
      out.push({
        jd:rows[i].jd+fraction*(rows[i+1].jd-rows[i].jd),
        direction:rate[i]>0?"direct-to-retrograde":"retrograde-to-direct"
      });
    }
  }
  return out;
}
function summarize(body,modelRows,referenceRows) {
  const modelRates=longitudeRates(modelRows);
  const referenceRates=longitudeRates(referenceRows);
  const errors=modelRates.map((v,i)=>Math.abs(v-referenceRates[i])).slice(1,-1);
  const sorted=[...errors].sort((a,b)=>a-b);
  const signDisagreements=modelRates.map((v,i)=>({
    jd:modelRows[i].jd,
    modelRateDegPerDay:v,
    horizonsRateDegPerDay:referenceRates[i],
    nearStation:Math.max(Math.abs(v),Math.abs(referenceRates[i]))<0.001
  })).filter(item=>Math.sign(item.modelRateDegPerDay)!==Math.sign(item.horizonsRateDegPerDay));
  const mismatch=signDisagreements.length;
  const nonNearStationMismatch=signDisagreements.filter(item=>!item.nearStation).length;
  const modelStations=stations(modelRows,modelRates);
  const referenceStations=stations(referenceRows,referenceRates);
  const usedReferenceStations=new Set();
  const stationPairs=modelStations.map(s=>{
    const candidates=referenceStations
      .map((r,index)=>({...r,index}))
      .filter(r=>r.direction===s.direction&&!usedReferenceStations.has(r.index));
    if(!candidates.length) return {modelJD:s.jd,referenceJD:null,differenceDays:null,direction:s.direction};
    const ref=candidates.reduce((best,r)=>Math.abs(r.jd-s.jd)<Math.abs(best.jd-s.jd)?r:best,candidates[0]);
    usedReferenceStations.add(ref.index);
    return {modelJD:s.jd,referenceJD:ref.jd,differenceDays:s.jd-ref.jd,direction:s.direction};
  });
  return {
    body:body.name,
    samples:modelRows.length,
    meanAbsoluteRateErrorDegPerDay:errors.reduce((a,b)=>a+b,0)/errors.length,
    medianAbsoluteRateErrorDegPerDay:sorted[Math.floor(sorted.length/2)],
    p95AbsoluteRateErrorDegPerDay:sorted[Math.floor(sorted.length*0.95)],
    maxAbsoluteRateErrorDegPerDay:Math.max(...errors),
    retrogradeSignDisagreements:mismatch,
    nonNearStationSignDisagreements:nonNearStationMismatch,
    signDisagreements,
    modelStationCount:modelStations.length,
    horizonsStationCount:referenceStations.length,
    stationComparisons:stationPairs
  };
}
async function main() {
  const summaries=[];
  let apiVersion=null;
  for(let bi=0;bi<BODIES.length;bi++) {
    const body=BODIES[bi];
    const reference=await fetchBody(body);
    apiVersion??=reference.apiVersion;
    const modelRows=[];
    const referenceRows=[];
    for(const ref of reference.rows) {
      const jdTT=tdbToTt(ref.jd);
      const model=jplEarthCenteredVector(body.key,ref.jd,jdTT);
      const modelDate=transformJplJ2000ToMeanEclipticDate(model,jdTT);
      const horizonJ2000=fromJplEquatorial(ref);
      const horizonDate=transformJplJ2000ToMeanEclipticDate(horizonJ2000,jdTT);
      modelRows.push({jd:ref.jd,lon:longitude(modelDate)});
      referenceRows.push({jd:ref.jd,lon:longitude(horizonDate)});
    }
    const summary=summarize(body,modelRows,referenceRows);
    summaries.push(summary);
    console.log(JSON.stringify({kind:"LONGITUDE_RATE_BODY",...summary}));
    if(bi<BODIES.length-1) await sleep(1200);
  }
  const allMismatches=summaries.reduce((n,s)=>n+s.retrogradeSignDisagreements,0);
  const nonNearStationMismatches=summaries.reduce((n,s)=>n+s.nonNearStationSignDisagreements,0);
  console.log(JSON.stringify({
    kind:"HORIZONS_LONGITUDE_RATE_SUMMARY",
    apiVersion,
    targetCenter:"Earth center (399)",
    referenceFrame:"ICRF",
    modelFrame:"mean ecliptic and equinox of date",
    timeScale:"TDB; TT obtained with standard periodic TDB-TT approximation",
    interval:{start:START,stop:STOP,stepDays:STEP_DAYS},
    rateMethod:"central finite difference of ecliptic longitude on the same daily grid",
    totalRetrogradeSignDisagreements:allMismatches,
    nonNearStationSignDisagreements:nonNearStationMismatches,
    bodies:summaries
  },null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
