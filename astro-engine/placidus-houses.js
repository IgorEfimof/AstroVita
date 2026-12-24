const D2R=Math.PI/180;
const R2D=180/Math.PI;
const wrap=value=>((value%360)+360)%360;
const signed=value=>((value+180)%360+360)%360-180;

export function greenwichMeanSiderealTimeDeg(jdUT1) {
  if(!Number.isFinite(jdUT1)) throw new TypeError("jdUT1 must be finite");
  const T=(jdUT1-2451545.0)/36525;
  return wrap(280.46061837+360.98564736629*(jdUT1-2451545.0)
    +0.000387933*T*T-T*T*T/38710000);
}

function equatorialAtLongitude(longitudeDeg,obliquityDeg) {
  const lambda=longitudeDeg*D2R,epsilon=obliquityDeg*D2R;
  const ra=wrap(Math.atan2(Math.sin(lambda)*Math.cos(epsilon),Math.cos(lambda))*R2D);
  const dec=Math.asin(Math.sin(lambda)*Math.sin(epsilon));
  return {ra,dec};
}

function pointState(longitudeDeg,ramcDeg,latitudeDeg,obliquityDeg) {
  const {ra,dec}=equatorialAtLongitude(longitudeDeg,obliquityDeg);
  const phi=latitudeDeg*D2R,epsilon=obliquityDeg*D2R;
  const hourAngle=signed(ra-ramcDeg);
  const dsaArgument=Math.sin(ra*D2R)*Math.tan(epsilon)*Math.tan(phi);
  if(Math.abs(dsaArgument)>1) return null;
  const diurnalSemiArc=90+Math.asin(dsaArgument)*R2D;
  if(!(diurnalSemiArc>0)) return null;
  const altitudeArgument=Math.sin(phi)*Math.sin(dec)
    +Math.cos(phi)*Math.cos(dec)*Math.cos(hourAngle*D2R);
  const altitude=Math.asin(Math.max(-1,Math.min(1,altitudeArgument)))*R2D;
  return {paf:hourAngle/diurnalSemiArc,altitude};
}

export function placidusPointFactor(longitudeDeg,ramcDeg,latitudeDeg,obliquityDeg) {
  if(![longitudeDeg,ramcDeg,latitudeDeg,obliquityDeg].every(Number.isFinite)) {
    throw new TypeError("Placidus point inputs must be finite numbers");
  }
  if(Math.abs(latitudeDeg)>60) {
    throw new RangeError("This Placidus implementation is validated through 60 degrees latitude");
  }
  const state=pointState(wrap(longitudeDeg),wrap(ramcDeg),latitudeDeg,obliquityDeg);
  return state && state.altitude>=0 ? state.paf : null;
}

function findAboveHorizonCusp(target,ramcDeg,latitudeDeg,obliquityDeg) {
  const step=0.25,roots=[];
  let previous=null;
  for(let raw=-step;raw<=360+step;raw+=step) {
    const longitude=wrap(raw);
    const state=pointState(longitude,ramcDeg,latitudeDeg,obliquityDeg);
    const valid=state && state.altitude>=0 && Math.abs(state.paf)<=1.0000001;
    if(valid) {
      const error=state.paf-target;
      const addRoot=root=>{
        const normalized=wrap(root);
        if(!roots.some(value=>Math.abs(signed(value-normalized))<1e-7)) roots.push(normalized);
      };
      if(Math.abs(error)<1e-10) addRoot(raw);
      if(previous && previous.error*error<0) {
        let low=previous.raw,high=raw;
        let lowError=previous.error;
        for(let i=0;i<64;i++) {
          const mid=(low+high)/2;
          const midState=pointState(wrap(mid),ramcDeg,latitudeDeg,obliquityDeg);
          if(!midState || midState.altitude<0) {
            throw new RangeError("Placidus cusp iteration left the visible semi-arc");
          }
          const midError=midState.paf-target;
          if(lowError*midError<=0) high=mid;
          else {low=mid;lowError=midError;}
        }
        addRoot((low+high)/2);
      }
      previous={raw,error};
    } else {
      previous=null;
    }
  }
  if(roots.length!==1) {
    throw new RangeError("A unique Placidus cusp could not be determined at this latitude and sidereal time");
  }
  return roots[0];
}

export function calculatePlacidusHouses({ramcDeg,latitudeDeg,obliquityDeg}) {
  if(![ramcDeg,latitudeDeg,obliquityDeg].every(Number.isFinite)) {
    throw new TypeError("RAMC, latitude and obliquity must be finite numbers");
  }
  if(Math.abs(latitudeDeg)>60) {
    throw new RangeError("This Placidus implementation is validated through 60 degrees latitude");
  }
  if(latitudeDeg<=-90 || latitudeDeg>=90 || obliquityDeg<=0 || obliquityDeg>=45) {
    throw new RangeError("Latitude or obliquity is outside the supported range");
  }

  const ramc=wrap(ramcDeg),phi=latitudeDeg*D2R,epsilon=obliquityDeg*D2R;
  const mc=wrap(Math.atan2(Math.sin(ramc*D2R),Math.cos(ramc*D2R)*Math.cos(epsilon))*R2D);
  const asc=wrap(Math.atan2(-Math.cos(ramc*D2R),
    Math.tan(phi)*Math.sin(epsilon)+Math.sin(ramc*D2R)*Math.cos(epsilon))*R2D+180);

  const cusp11=findAboveHorizonCusp(1/3,ramc,latitudeDeg,obliquityDeg);
  const cusp12=findAboveHorizonCusp(2/3,ramc,latitudeDeg,obliquityDeg);
  const cusp8=findAboveHorizonCusp(-2/3,ramc,latitudeDeg,obliquityDeg);
  const cusp9=findAboveHorizonCusp(-1/3,ramc,latitudeDeg,obliquityDeg);
  const opposite=value=>wrap(value+180);
  const houses=[
    asc,opposite(cusp8),opposite(cusp9),opposite(mc),
    opposite(cusp11),opposite(cusp12),opposite(asc),
    cusp8,cusp9,mc,cusp11,cusp12
  ];
  return Object.freeze({
    houses:Object.freeze(houses),
    ASC:asc,DSC:opposite(asc),MC:mc,IC:opposite(mc),ramcDeg:ramc
  });
}
