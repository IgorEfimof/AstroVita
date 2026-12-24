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
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { vsop87AGeocentricVector } from "../astro-engine/vsop87a-candidate.js";
import { transformICRSToMeanEclipticDate } from "../astro-engine/frames-vsop87.js";

const API="https://ssd.jpl.nasa.gov/api/horizons.api";
const D2R=Math.PI/180;
const R2D=180/Math.PI;
const START="2025-01-01";
const STOP="2027-01-01";
const STEP_DAYS=1;
const CHECK_EPOCHS=[2378496.5,2451545.0,2460676.5,2469807.5];
const FINE_STEP_DAYS=0.001;
const OUTER_FINE_STEP_DAYS=0.0001;
const FINE_RADIUS_STEPS=30;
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
function longitude(v) {
  return wrap(Math.atan2(v.y,v.x)*R2D);
}
function parseHorizons(payload,body,expectedRows=null) {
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
  if(expectedRows===null && rows.length<700) throw new Error("Expected at least 700 daily Horizons vectors for "+body.name+", got "+rows.length);
  if(expectedRows!==null && rows.length!==expectedRows) throw new Error("Expected "+expectedRows+" fine Horizons vectors for "+body.name+", got "+rows.length);
  return {rows,apiVersion:payload.signature?.version};
}
async function fetchBody(body,tlist=null) {
  async function fetchChunk(chunk) {
    const params=new URLSearchParams({
      format:"json",
      COMMAND:"'"+body.id+"'",
      OBJ_DATA:"'NO'",
      MAKE_EPHEM:"'YES'",
      EPHEM_TYPE:"'VECTORS'",
      CENTER:"'@399'",
      ...(chunk?{
        TLIST:chunk.map(jd=>"'"+jd.toFixed(8)+"'").join(" "),
        TLIST_TYPE:"'JD'"
      }:{
        START_TIME:"'"+START+"'",
        STOP_TIME:"'"+STOP+"'",
        STEP_SIZE:"'1 d'"
      }),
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
    return parseHorizons(await response.json(),body,chunk?chunk.length:null);
  }
  if(!tlist) return fetchChunk(null);
  const rows=[];
  let apiVersion=null;
  const batchSize=60;
  for(let i=0;i<tlist.length;i+=batchSize) {
    const chunk=tlist.slice(i,i+batchSize);
    const result=await fetchChunk(chunk);
    rows.push(...result.rows);
    apiVersion??=result.apiVersion;
    if(i+batchSize<tlist.length) await sleep(1200);
  }
  return {rows,apiVersion};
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
function matchStations(modelStations,referenceStations) {
  const used=new Set();
  return modelStations.map(s=>{
    const candidates=referenceStations.map((r,index)=>({...r,index}))
      .filter(r=>r.direction===s.direction&&!used.has(r.index));
    if(!candidates.length) return {modelJD:s.jd,referenceJD:null,differenceDays:null,direction:s.direction};
    const ref=candidates.reduce((best,r)=>Math.abs(r.jd-s.jd)<Math.abs(best.jd-s.jd)?r:best,candidates[0]);
    used.add(ref.index);
    return {modelJD:s.jd,referenceJD:ref.jd,differenceDays:s.jd-ref.jd,direction:s.direction};
  });
}
function makeFineTimes(pairs,stepDays=FINE_STEP_DAYS) {
  const values=new Set();
  for(const pair of pairs) {
    if(pair.referenceJD===null) continue;
    const center=(pair.modelJD+pair.referenceJD)/2;
    for(let i=-FINE_RADIUS_STEPS;i<=FINE_RADIUS_STEPS;i++) values.add(Number((center+i*stepDays).toFixed(8)));
  }
  return [...values].sort((a,b)=>a-b);
}
function vectorNorm(v) { return Math.hypot(v.x,v.y,v.z); }
function angularSeparationArcsec(a,b) {
  const na=vectorNorm(a),nb=vectorNorm(b);
  const cosine=(a.x*b.x+a.y*b.y+a.z*b.z)/(na*nb);
  return Math.acos(Math.max(-1,Math.min(1,cosine)))*R2D*3600;
}
function summarize(body,modelRows,referenceRows) {
  const modelRates=longitudeRates(modelRows);
  const referenceRates=longitudeRates(referenceRows);
  const errors=modelRates.map((v,i)=>Math.abs(v-referenceRates[i])).slice(1,-1);
  const sorted=[...errors].sort((a,b)=>a-b);
  const positionErrors=modelRows.map((row,i)=>angularSeparationArcsec(row.vector,referenceRows[i].vector)).slice(1,-1);
  const positionSorted=[...positionErrors].sort((a,b)=>a-b);
  const distanceErrors=modelRows.map((row,i)=>Math.abs(vectorNorm(row.vector)-vectorNorm(referenceRows[i].vector))*149597870.7).slice(1,-1);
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
  const stationPairs=matchStations(modelStations,referenceStations);
  return {
    body:body.name,
    samples:modelRows.length,
    meanAngularPositionErrorArcsec:positionErrors.reduce((a,b)=>a+b,0)/positionErrors.length,
    medianAngularPositionErrorArcsec:positionSorted[Math.floor(positionSorted.length/2)],
    p95AngularPositionErrorArcsec:positionSorted[Math.floor(positionSorted.length*0.95)],
    maxAngularPositionErrorArcsec:Math.max(...positionErrors),
    maxRadialDistanceErrorKm:Math.max(...distanceErrors),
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
  const vendor=await readFile(new URL("../vendor/vsop87a.min.js",import.meta.url),"utf8");
  const vendorContext={};
  vm.runInNewContext(vendor,vendorContext);
  const vsop87a=vendorContext.vsop87a;
  if(typeof vsop87a!=="function") throw new Error("Pinned VSOP87A vendor bundle did not expose its calculator");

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
      const modelDate=vsop87AGeocentricVector(vsop87a,body.key,jdTT);
      const horizonDate=transformICRSToMeanEclipticDate(ref,jdTT);
      modelRows.push({jd:ref.jd,lon:longitude(modelDate),vector:modelDate});
      referenceRows.push({jd:ref.jd,lon:longitude(horizonDate),vector:horizonDate});
    }
    const summary=summarize(body,modelRows,referenceRows);

    const epochReference=await fetchBody(body,CHECK_EPOCHS);
    apiVersion??=epochReference.apiVersion;
    summary.epochComparisons=epochReference.rows.map(ref=>{
      const jdTT=tdbToTt(ref.jd);
      const model=vsop87AGeocentricVector(vsop87a,body.key,jdTT);
      const horizon=transformICRSToMeanEclipticDate(ref,jdTT);
      return {
        jdTDB:ref.jd,
        angularErrorArcsec:angularSeparationArcsec(model,horizon),
        longitudeErrorArcsec:signed(longitude(model)-longitude(horizon))*3600,
        distanceErrorKm:(vectorNorm(model)-vectorNorm(horizon))*149597870.7
      };
    });

    const fineStepDays=(body.key==="JUP"||body.key==="SAT")?OUTER_FINE_STEP_DAYS:FINE_STEP_DAYS;
    const fineTimes=makeFineTimes(summary.stationComparisons,fineStepDays);
    summary.stationRefinement={stepDays:fineStepDays,radiusDays:FINE_RADIUS_STEPS*fineStepDays};
    if(fineTimes.length) {
      const fineReference=await fetchBody(body,fineTimes);
      const fineModelRows=[];
      const fineReferenceRows=[];
      for(const ref of fineReference.rows) {
        const jdTT=tdbToTt(ref.jd);
        const model=vsop87AGeocentricVector(vsop87a,body.key,jdTT);
        const horizon=transformICRSToMeanEclipticDate(ref,jdTT);
        fineModelRows.push({jd:ref.jd,lon:longitude(model)});
        fineReferenceRows.push({jd:ref.jd,lon:longitude(horizon)});
      }
      summary.refinedStationComparisons=summary.stationComparisons.map(pair=>{
        if(pair.referenceJD===null) return {...pair,refinedModelJD:null,refinedReferenceJD:null,refinedDifferenceDays:null};
        const center=(pair.modelJD+pair.referenceJD)/2;
        const windowDays=FINE_RADIUS_STEPS*fineStepDays+fineStepDays;
        const lo=center-windowDays,hi=center+windowDays;
        const m=fineModelRows.filter(row=>row.jd>=lo&&row.jd<=hi);
        const h=fineReferenceRows.filter(row=>row.jd>=lo&&row.jd<=hi);
        const ms=stations(m,longitudeRates(m)).filter(st=>st.direction===pair.direction);
        const hs=stations(h,longitudeRates(h)).filter(st=>st.direction===pair.direction);
        const modelStation=ms[0]||null,referenceStation=hs[0]||null;
        return {
          ...pair,
          refinedModelJD:modelStation?.jd??null,
          refinedReferenceJD:referenceStation?.jd??null,
          refinedDifferenceDays:modelStation&&referenceStation?modelStation.jd-referenceStation.jd:null
        };
      });
      summary.refinedFineSampleCount=fineTimes.length;
    }
    summaries.push(summary);
    console.log(JSON.stringify({kind:"VSOP87A_HORIZONS_BODY",...summary}));
    if(bi<BODIES.length-1) await sleep(1200);
  }
  const allMismatches=summaries.reduce((n,s)=>n+s.retrogradeSignDisagreements,0);
  const nonNearStationMismatches=summaries.reduce((n,s)=>n+s.nonNearStationSignDisagreements,0);
  console.log(JSON.stringify({
    kind:"VSOP87A_HORIZONS_SUMMARY",
    apiVersion,
    upstream:"gmarty/vsop87@14b6fab7658c426cd29b1eb1ca4604d67c116950",
    targetCenter:"Earth center (399)",
    referenceFrame:"ICRF",
    modelFrame:"VSOP87A dynamical ecliptic/equinox J2000 -> ICRS -> mean ecliptic/equinox of date",
    timeScale:"VSOP87A input TT; Horizons vectors TDB converted to TT with standard periodic TDB-TT approximation",
    interval:{start:START,stop:STOP,stepDays:STEP_DAYS},
    additionalEpochsTDB:CHECK_EPOCHS,
    stationRefinement:{innerPlanetStepDays:FINE_STEP_DAYS,outerPlanetStepDays:OUTER_FINE_STEP_DAYS,radiusSteps:FINE_RADIUS_STEPS},
    rateMethod:"central finite difference of date-frame ecliptic longitude on the same daily grid",
    totalRetrogradeSignDisagreements:allMismatches,
    nonNearStationSignDisagreements:nonNearStationMismatches,
    bodies:summaries
  },null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
