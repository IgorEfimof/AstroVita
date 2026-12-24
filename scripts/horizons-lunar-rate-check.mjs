/**
 * Compare lunar geocentric ecliptic longitude rates against JPL Horizons.
 * Horizons vectors are sampled at symmetric TDB offsets around four epochs.
 * Both model and reference longitudes are evaluated in mean ecliptic/equinox
 * of date before the same central-difference operation is applied.
 */
import { lunarGeocentricVector } from "../astro-engine/lunar-vector.js";
import { transformICRSToMeanEclipticDate } from "../astro-engine/frames-vsop87.js";

const API="https://ssd.jpl.nasa.gov/api/horizons.api";
const D2R=Math.PI/180,R2D=180/Math.PI;
const H=0.01;
const EPOCHS=[2378496.5,2451545.0,2460676.5,2469807.5];
const AU_KM=149597870.7;
const wrap=x=>((x%360)+360)%360;
const signed=x=>((x+540)%360)-180;

function tdbToTt(jdTDB){
  let jdTT=jdTDB;
  for(let i=0;i<3;i++){
    const g=(357.53+0.9856003*(jdTT-2451545.0))*D2R;
    jdTT=jdTDB-0.001658*Math.sin(g+0.0167*Math.sin(g))/86400;
  }
  return jdTT;
}
function finiteNumber(value){
  const s=value.trim();
  if(!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[EeDd][-+]?\d+)?$/.test(s)) return null;
  const n=Number(s.replace(/[dD]/,"E"));
  return Number.isFinite(n)?n:null;
}
function lon(v){return wrap(Math.atan2(v.y,v.x)*R2D);}
function rate(a,b){return signed(lon(b)-lon(a))/(2*H);}
function parse(payload){
  if(payload.error) throw new Error("Horizons API error: "+payload.error);
  const result=payload.result||"",start=result.indexOf("$$SOE"),end=result.indexOf("$$EOE");
  if(start<0||end<=start) throw new Error("Horizons response has no ephemeris data");
  const header=result.slice(0,start).split(/\r?\n/);
  for(const [re,label] of [
    [/Target body name/i,"Moon target"],
    [/Center body name.*\(399\)/i,"Earth center"],
    [/Reference frame.*ICRF/i,"ICRF frame"],
    [/Output units.*AU-D/i,"AU-D units"]
  ]) {
    const found=header.some(line=>re.test(line) && (label!=="Moon target" || /\(301\)/i.test(line)));
    if(!found) throw new Error("Horizons header did not confirm "+label);
  }
  const rows=[];
  for(const line of result.slice(start+5,end).split(/\r?\n/)){
    const f=line.split(",");
    const jd=finiteNumber(f[0]),xyz=f.slice(2,5).map(finiteNumber);
    if(Number.isFinite(jd)&&xyz.length===3&&xyz.every(Number.isFinite)) rows.push({jd,x:xyz[0],y:xyz[1],z:xyz[2]});
  }
  if(rows.length!==EPOCHS.length*3) throw new Error("Expected "+(EPOCHS.length*3)+" Horizons vectors, received "+rows.length);
  return rows;
}
async function main(){
  const times=EPOCHS.flatMap(jd=>[jd-H,jd,jd+H]);
  const params=new URLSearchParams({
    format:"json",COMMAND:"'301'",OBJ_DATA:"'NO'",MAKE_EPHEM:"'YES'",
    EPHEM_TYPE:"'VECTORS'",CENTER:"'@399'",
    TLIST:times.map(jd=>"'"+jd.toFixed(8)+"'").join(" "),
    TLIST_TYPE:"'JD'",TIME_TYPE:"'TDB'",REF_PLANE:"'FRAME'",
    REF_SYSTEM:"'ICRF'",VEC_CORR:"'NONE'",OUT_UNITS:"'AU-D'",
    VEC_TABLE:"'1'",CSV_FORMAT:"'YES'",VEC_LABELS:"'NO'"
  });
  const response=await fetch(API+"?"+params.toString(),{headers:{accept:"application/json"}});
  if(!response.ok) throw new Error("Horizons HTTP "+response.status+" for Moon rate check");
  const rows=parse(await response.json()),results=[];
  for(let i=0;i<EPOCHS.length;i++){
    const triple=rows.slice(i*3,i*3+3),jd=EPOCHS[i];
    const model=triple.map((_,j)=>lunarGeocentricVector(tdbToTt(jd+(j-1)*H)));
    const ref=triple.map((v,j)=>transformICRSToMeanEclipticDate(v,tdbToTt(jd+(j-1)*H)));
    const modelRate=rate(model[0],model[2]),referenceRate=rate(ref[0],ref[2]);
    results.push({
      jdTDB:jd,
      modelLongitudeRateDegPerDay:modelRate,
      horizonsLongitudeRateDegPerDay:referenceRate,
      rateErrorDegPerDay:modelRate-referenceRate,
      signMatches:Math.sign(modelRate)===Math.sign(referenceRate),
      modelLonDeg:lon(model[1]),horizonsLonDeg:lon(ref[1]),
      positionDifferenceKm:Math.hypot(model[1].x-ref[1].x,model[1].y-ref[1].y,model[1].z-ref[1].z)*AU_KM
    });
  }
  const maxRateError=Math.max(...results.map(x=>Math.abs(x.rateErrorDegPerDay)));
  const summary={kind:"HORIZONS_MOON_LONGITUDE_RATE_SUMMARY",target:"Moon (301)",center:"Earth (399)",frame:"mean ecliptic/equinox of date",halfStepDays:H,epochs:EPOCHS,maxRateErrorDegPerDay:maxRateError,allSignsMatch:results.every(x=>x.signMatches)};
  for(const item of results) console.log(JSON.stringify(item));
  console.log(JSON.stringify(summary,null,2));
  if(!Number.isFinite(maxRateError)||!summary.allSignsMatch||maxRateError>0.002) throw new Error("Lunar longitude-rate comparison exceeded acceptance threshold");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
