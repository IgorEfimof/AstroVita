/* Traditional life-method calculations for AstroVita.
 * Explicit variant: Al-Qabisi/Dorotheus-style hyleg selection with Egyptian terms.
 * Zodiacal directions are the historical 1 degree = 1 year approximation,
 * not astronomical primary directions.
 */
(function(root){
 "use strict";
 const PLANET_KEYS=["MOON","MERC","SUN","VEN","MARS","JUP","SAT"];
 const PLANET_NAMES={MOON:"Луна",MERC:"Меркурий",SUN:"Солнце",VEN:"Венера",MARS:"Марс",JUP:"Юпитер",SAT:"Сатурн"};
 const SIGN_RULER=[4,3,1,0,2,1,3,4,5,6,6,5];
 const EXALTATION_RULER=[2,0,null,5,null,1,null,6,null,4,null,3];
 const ELEMENTS=["fire","earth","air","water","fire","earth","air","water","fire","earth","air","water"];
 const TRIPLICITY={fire:[2,5],earth:[3,0],air:[6,1],water:[3,4]};
 // Egyptian terms: each entry is [start degree in sign, ruler index].
 const EGYPTIAN_BOUNDS=[
  [[0,5],[6,3],[12,1],[20,4],[25,6]],
  [[0,3],[8,1],[14,5],[22,6],[27,4]],
  [[0,1],[6,5],[12,3],[17,4],[24,6]],
  [[0,4],[7,3],[13,1],[19,5],[26,6]],
  [[0,5],[6,3],[11,6],[18,1],[24,4]],
  [[0,1],[7,3],[17,5],[21,4],[28,6]],
  [[0,6],[6,1],[14,5],[21,3],[28,4]],
  [[0,4],[7,3],[11,1],[19,5],[24,6]],
  [[0,5],[12,3],[17,1],[21,6],[26,4]],
  [[0,3],[7,5],[14,1],[22,6],[26,4]],
  [[0,3],[7,1],[13,5],[20,4],[25,6]],
  [[0,3],[12,5],[16,1],[19,4],[28,6]]
 ];
 const CHALDEAN_FACES=[
  [4,2,3],[1,0,6],[5,4,2],[3,1,0],[6,5,4],[2,3,1],
  [0,6,5],[4,2,3],[1,0,6],[5,4,2],[3,1,0],[6,5,4]
 ];
 const YEARS={
  MOON:{minor:25,middle:66.5,greater:108},
  MERC:{minor:20,middle:48,greater:76},
  SUN:{minor:19,middle:69.5,greater:120},
  VEN:{minor:8,middle:45,greater:82},
  MARS:{minor:15,middle:40.5,greater:66},
  JUP:{minor:12,middle:45.5,greater:79},
  SAT:{minor:30,middle:43.5,greater:57}
 };
 const ASPECTS=[{deg:0,orb:8},{deg:60,orb:6},{deg:90,orb:7},{deg:120,orb:8},{deg:180,orb:9}];
 const wrap=x=>((x%360)+360)%360;
 const signed=x=>((x+540)%360)-180;
 const distance=(a,b)=>Math.abs(signed(a-b));
 const planet=(chart,key)=>chart.pos.find(p=>p.k===key)||null;
 function houseOf(lon,houses){
  if(!Number.isFinite(lon)||!Array.isArray(houses)||houses.length!==12||!houses.every(Number.isFinite))return null;
  const x=wrap(lon);
  for(let i=0;i<12;i++){
   const span=wrap(houses[(i+1)%12]-houses[i]),offset=wrap(x-houses[i]);
   if(span>0&&offset<span)return i+1;
  }
  return 1;
 }
 function hylegHouseOf(lon,houses){
  const base=houseOf(lon,houses);
  if(!base)return null;
  for(let i=0;i<12;i++){
   const nextHouse=i+1,cusp=houses[i];
   if(wrap(cusp-lon)<=5)return nextHouse;
  }
  return base;
 }
 function isMasculine(lon){return Math.floor(wrap(lon)/30)%2===0;}
 function termRuler(lon){
  const sign=Math.floor(wrap(lon)/30),degree=wrap(lon)%30;
  let ruler=EGYPTIAN_BOUNDS[sign][0][1];
  for(const [start,index] of EGYPTIAN_BOUNDS[sign]){if(degree>=start)ruler=index;else break;}
  return ruler;
 }
 function faceRuler(lon){return CHALDEAN_FACES[Math.floor(wrap(lon)/30)][Math.min(2,Math.floor((wrap(lon)%30)/10))];}
 function dignityRulers(lon,day){
  const sign=Math.floor(wrap(lon)/30),element=ELEMENTS[sign],trip=TRIPLICITY[element];
  const raw=[
   {index:termRuler(lon),rank:2,kind:"терм",term:true},
   {index:trip[day?0:1],rank:3,kind:"триплицитет"},
   {index:SIGN_RULER[sign],rank:5,kind:"обитель"}
  ];
  if(Number.isInteger(EXALTATION_RULER[sign]))raw.push({index:EXALTATION_RULER[sign],rank:4,kind:"экзальтация"});
  raw.push({index:faceRuler(lon),rank:1,kind:"лицо"});
  const grouped=new Map();
  for(const item of raw){
   const current=grouped.get(item.index);
   if(current){current.rank=Math.max(current.rank,item.rank);current.kinds.push(item.kind);current.term=current.term||!!item.term;}
   else grouped.set(item.index,{...item,kinds:[item.kind]});
  }
  return [...grouped.values()].map(x=>({...x,kind:x.kinds.join("/")}));
 }
 function aspectBetween(point,body,getOrb){
  const sep=distance(point.lon,body.lon);
  const hits=ASPECTS.map(a=>({deg:a.deg,orb:Math.abs(sep-a.deg),limit:getOrb?getOrb(point.k||"POINT",body.k,a.deg):a.orb}))
   .filter(x=>Number.isFinite(x.limit)&&x.orb<=x.limit)
   .sort((a,b)=>a.orb-b.orb);
  return hits.length?hits[0]:null;
 }
 function witnessesFor(chart,point,day,getOrb){
  const rulers=dignityRulers(point.lon,day),out=[];
  for(const r of rulers){
   const body=chart.pos.find(p=>PLANET_KEYS[r.index]===p.k);
   if(!body||body.k===point.k)continue;
   const aspect=aspectBetween(point,body,getOrb);
   if(aspect)out.push({planet:body,rank:r.rank,dignity:r.kind,aspect:aspect.deg,orb:aspect.orb});
  }
  return out.sort((a,b)=>b.rank-a.rank||a.orb-b.orb);
 }
 function calculateLifeContext(chart,syzygy){
  if(!chart||!Array.isArray(chart.pos)||!Array.isArray(chart.houses)||!Number.isFinite(chart.ASC))return null;
  const sun=planet(chart,"SUN"),moon=planet(chart,"MOON");
  if(!sun||!moon)return null;
  const sunHouse=houseOf(sun.lon,chart.houses);
  if(!sunHouse)return null;
  const day=sunHouse>=7;
  const fortune=wrap(chart.ASC+(day?moon.lon-sun.lon:sun.lon-moon.lon));
  const daimon=wrap(chart.ASC+(day?sun.lon-moon.lon:moon.lon-sun.lon));
  return{
   sect:day?"Дневная":"Ночная",day,sectLight:day?"Солнце":"Луна",
   fortune,fortuneHouse:houseOf(fortune,chart.houses),
   daimon,daimonHouse:houseOf(daimon,chart.houses),syzygy:syzygy||null
  };
 }
 function withinFiveAboveAsc(lon,asc){return wrap(asc-lon)<=5;}
 function eligibleLuminary(point,chart,day,isPrimary){
  const h=point.house,signMasculine=isMasculine(point.lon),sun=planet(chart,"SUN");
  if(point.k==="SUN"){
   if(day&&isPrimary)return withinFiveAboveAsc(point.lon,chart.ASC)||[10,11].includes(h)||([7,8,9].includes(h)&&signMasculine);
   if(!day&&!isPrimary)return withinFiveAboveAsc(point.lon,chart.ASC)||[4,5].includes(h)||([1,2].includes(h)&&signMasculine);
   return day?(withinFiveAboveAsc(point.lon,chart.ASC)||[4,5].includes(h)||([1,2].includes(h)&&signMasculine))
    :(withinFiveAboveAsc(point.lon,chart.ASC)||[10,11].includes(h)||([7,8,9].includes(h)&&signMasculine));
  }
  if(point.k==="MOON"){
   const freeOfBeams=sun&&distance(sun.lon,point.lon)>15;
   if(!freeOfBeams)return false;
   if(day&&!isPrimary)return [1,2,3,7,8].includes(h)||withinFiveAboveAsc(point.lon,chart.ASC)||([4,5,10,11].includes(h)&&!signMasculine);
   if(!day&&isPrimary)return [1,2,3,7,8].includes(h)||withinFiveAboveAsc(point.lon,chart.ASC)||([4,5,10,11].includes(h)&&!signMasculine);
   return [1,2,3,7,8].includes(h)||withinFiveAboveAsc(point.lon,chart.ASC)||([4,5,10,11].includes(h)&&!signMasculine);
  }
  return false;
 }
 function calculateHyleg(chart,life,getOrb){
  if(!life)return{status:"none",reason:"Не удалось определить секту карты."};
  const day=life.day, sun=planet(chart,"SUN"),moon=planet(chart,"MOON");
  const primary=day?sun:moon,secondary=day?moon:sun;
  const candidates=[
   {kind:day?"Солнце":"Луна",point:{k:primary.k,n:PLANET_NAMES[primary.k],lon:primary.lon},type:"luminary",primary:true},
   {kind:day?"Луна":"Солнце",point:{k:secondary.k,n:PLANET_NAMES[secondary.k],lon:secondary.lon},type:"luminary",primary:false}
  ];
  if(life.syzygy)candidates.push({kind:"Предшествующая сизигия",point:{k:"SYZYGY",n:"Предшествующая сизигия",lon:life.syzygy.longitude},type:"lot"});
  candidates.push({kind:"Жребий Фортуны",point:{k:"FORTUNE",n:"Жребий Фортуны",lon:life.fortune},type:"lot"});
  candidates.push({kind:"Асцендент",point:{k:"ASC",n:"Асцендент",lon:chart.ASC},type:"asc"});
  const eligibleHouses=new Set([1,2,4,5,7,8,10,11]);
  for(const c of candidates){
   c.point.house=hylegHouseOf(c.point.lon,chart.houses);
   if(c.type==="luminary"&&!eligibleLuminary(c.point,chart,day,c.primary))continue;
   if(c.type==="lot"&&!eligibleHouses.has(c.point.house))continue;
   if(c.type==="asc"&&c.point.house!==1)continue;
   const witnesses=witnessesFor(chart,c.point,day,getOrb);
   if(witnesses.length)return{status:"candidate",method:"Al-Qabisi IV.4 (adapted to the chart's Placidus cusps)",kind:c.kind,planet:c.point,house:c.point.house,witnesses};
  }
  return{status:"none",method:"Al-Qabisi IV.4",reason:"Ни одна допустимая точка не получила аспект от управителя своего достоинства."};
 }
 function essentialDignityScore(body,day){
  if(!body||!Number.isFinite(body.lon))return 0;
  const lon=wrap(body.lon),sign=Math.floor(lon/30),idx=PLANET_KEYS.indexOf(body.k);
  if(idx<0)return 0;
  if(SIGN_RULER[sign]===idx)return 5;
  if(EXALTATION_RULER[sign]===idx)return 4;
  if(TRIPLICITY[ELEMENTS[sign]][day?0:1]===idx)return 3;
  if(termRuler(lon)===idx)return 2;
  if(faceRuler(lon)===idx)return 1;
  return 0;
 }
 function yearAssessment(chart,body,house,day,getOrb){
  const angular=[1,4,7,10].includes(house),succedent=[2,5,8,11].includes(house);
  const sun=planet(chart,"SUN");
  const solarDistance=sun&&body.k!=="SUN"?distance(sun.lon,body.lon):180;
  const combust=body.k!=="SUN"&&solarDistance<=8.5;
  const underBeams=body.k!=="SUN"&&solarDistance<=15;
  const maleficAspects=chart.pos.filter(p=>["MARS","SAT"].includes(p.k)&&p.k!==body.k)
   .map(p=>({planet:p,aspect:aspectBetween(body,p,getOrb)}))
   .filter(x=>x.aspect&&[0,90,180].includes(x.aspect.deg));
  const afflicted=maleficAspects.length>0;
  const dignity=essentialDignityScore(body,day),direct=!body.rx;
  let yearClass="minor";
  if(dignity>=3&&angular&&direct&&!underBeams&&!afflicted)yearClass="greater";
  else if((angular||succedent)&&dignity>=1&&!combust&&!afflicted)yearClass="middle";
  return{yearClass,dignity,angular,succedent,direct,solarDistance,combust,underBeams,afflicted,
   maleficAspects:maleficAspects.map(x=>({planet:x.planet,aspect:x.aspect.deg,orb:x.aspect.orb}))};
 }
 function calculateAlcocoden(chart,hyleg,life,getOrb){
  if(!hyleg||hyleg.status!=="candidate"||!life)return{status:"none",reason:"Нет определённого Хилега."};
  const point=hyleg.planet,day=life.day;
  const rulers=dignityRulers(point.lon,day),candidates=[];
  if(["SUN","MOON"].includes(point.k)){
   const own=chart.pos.find(p=>p.k===point.k),ownDignity=essentialDignityScore(own,day);
   if(ownDignity>=4){
    const house=hylegHouseOf(own.lon,chart.houses),assessment=yearAssessment(chart,own,house,day,getOrb),years=YEARS[own.k];
    return{status:"calculated",planet:own,dignity:"собственное достоинство",rank:ownDignity,aspect:null,house,selfRuler:true,
     ...assessment,dignity:"собственное достоинство",dignityScore:assessment.dignity,baseYears:years[assessment.yearClass],yearTable:{minor:years.minor,middle:years.middle,greater:years.greater},
     candidates:[],method:"Светило-Хилег одновременно имеет обитель или экзальтацию в собственном градусе."};
   }
  }
  for(const r of rulers){
   const body=chart.pos.find(p=>PLANET_KEYS[r.index]===p.k);
   if(!body||body.k===point.k)continue;
   const aspect=aspectBetween(point,body,getOrb);
   if(!aspect)continue;
   const house=hylegHouseOf(body.lon,chart.houses);
   candidates.push({planet:body,dignity:r.kind,rank:r.rank,term:!!r.term,aspect,house});
  }
  // Dorotheus gives preference to the bound lord; otherwise use the strongest
  // essential claim, then the closest aspect. No arbitrary blended score.
  candidates.sort((a,b)=>(b.term?1:0)-(a.term?1:0)||b.rank-a.rank||a.aspect.orb-b.aspect.orb);
  const chosen=candidates[0]||null;
  if(!chosen)return{status:"none",reason:"Нет управителя достоинства, который аспектирует Хилег." ,candidates};
  const assessment=yearAssessment(chart,chosen.planet,chosen.house,day,getOrb);
  const years=YEARS[chosen.planet.k];
  return{status:"calculated",...chosen,...assessment,dignity:chosen.dignity,dignityScore:assessment.dignity,baseYears:years[assessment.yearClass],
   yearTable:{minor:years.minor,middle:years.middle,greater:years.greater},
   candidates,method:"Термовый управитель имеет приоритет; далее — сильнейшее достоинство в градусе Хилега, при равенстве — точнейший аспект. Класс лет оценивается по достоинству, дому, директности, солнечному состоянию и поражению Марсом/Сатурном."};
 }
 function calculateZodiacalAnaretaDirections(chart,hyleg,maxAge=120){
  if(!hyleg||hyleg.status!=="candidate"||!Number.isFinite(hyleg.planet.lon))return{status:"none",contacts:[]};
  const contacts=[];
  for(const key of ["MARS","SAT"]){
   const body=planet(chart,key);if(!body)continue;
   const direct=wrap(body.lon-hyleg.planet.lon),converse=wrap(hyleg.planet.lon-body.lon);
   if(direct<=maxAge)contacts.push({planet:body,direction:"прямая",arc:direct,age:direct,aspect:"соединение"});
   if(converse>1e-8&&converse<=maxAge)contacts.push({planet:body,direction:"обратная",arc:converse,age:converse,aspect:"соединение"});
  }
  contacts.sort((a,b)=>a.age-b.age);
  return{status:"calculated",method:"Зодиакальная дирекция: 1° дуги = 1 год; не является первичной дирекцией в прямом восхождении.",contacts,maxAge};
 }
 function rad(deg){return deg*Math.PI/180;}
 function deg(radValue){return radValue*180/Math.PI;}
 function clampUnit(x){return Math.max(-1,Math.min(1,x));}
 function equatorialFromEcliptic(longitude,obliquity){
  const l=rad(wrap(longitude)),e=rad(obliquity);
  const ra=wrap(deg(Math.atan2(Math.sin(l)*Math.cos(e),Math.cos(l))));
  const dec=deg(Math.asin(clampUnit(Math.sin(e)*Math.sin(l))));
  return{ra,dec};
 }
 function placidusPhase(point,ramc,latitude,obliquity){
  const eq=equatorialFromEcliptic(point,obliquity),phi=rad(latitude),delta=rad(eq.dec);
  const adArg=Math.tan(delta)*Math.tan(phi);
  if(!Number.isFinite(adArg)||Math.abs(adArg)>1)return null;
  const ad=deg(Math.asin(clampUnit(adArg)));
  const dsa=90+ad,nsa=90-ad;
  if(dsa<=0||nsa<=0)return null;
  const hour=signed(ramc-eq.ra);
  if(Math.abs(hour)<=dsa+1e-8)return{phase:hour/dsa,eq,dsa,nsa,hour};
  const magnitude=(Math.abs(hour)-dsa)/nsa;
  if(magnitude>1+1e-8)return null;
  return{phase:Math.sign(hour)*(1+Math.min(1,magnitude)),eq,dsa,nsa,hour};
 }
 function hourForPhase(phase,dsa,nsa){
  const a=Math.abs(phase),sign=Math.sign(phase)||1;
  return sign*(a<=1?a*dsa:dsa+(a-1)*nsa);
 }
 function calculatePlacidusPrimaryDirections(chart,hyleg,options={}){
  if(!chart||!Number.isFinite(chart.lat)||!Number.isFinite(chart.ramc)||!Number.isFinite(chart.obliquity)||!hyleg||hyleg.status!=="candidate"||!Number.isFinite(hyleg.planet.lon)){
   return{status:"incomplete",reason:"Нужны географическая широта, RAMC, наклон эклиптики и рассчитанный Хилег.",contacts:[]};
  }
  const maxAge=Number.isFinite(options.maxAge)?Math.max(0,Math.min(120,options.maxAge)):120;
  const latitude=chart.lat,ramc=wrap(chart.ramc),obliquity=chart.obliquity;
  const sig=placidusPhase(hyleg.planet.lon,ramc,latitude,obliquity);
  if(!sig)return{status:"unsupported",reason:"Хилег находится в циркумполярной области или не имеет определимой полу дуги Плацидуса.",contacts:[]};
  const contacts=[],aspects=[0,60,90,120,180];
  for(const key of ["MARS","SAT"]){
   const body=planet(chart,key);if(!body)continue;
   for(const aspect of aspects){
    const rays=(aspect===0||aspect===180)?[aspect]:[aspect,-aspect];
    for(const ray of rays){
     const promLon=wrap(body.lon+ray),prom=placidusPhase(promLon,ramc,latitude,obliquity);
     if(!prom)continue;
     const targetHour=hourForPhase(sig.phase,prom.dsa,prom.nsa);
     const targetRamc=wrap(prom.eq.ra+targetHour);
     const directArc=wrap(targetRamc-ramc);
     const converseArc=wrap(ramc-targetRamc);
     for(const [direction,arc] of [["прямая",directArc],["обратная",converseArc]]){
      if(arc<1e-7||arc>maxAge)continue;
      contacts.push({planet:body,aspect,ray,longitude:promLon,direction,arc,age:arc,key:"Птолемей · 1° прямого восхождения = 1 год",significator:hyleg.planet.k,method:"Зодиакальная первичная дирекция Плацидуса по полу дуге, без эклиптической широты"});
     }
    }
   }
  }
  contacts.sort((a,b)=>a.age-b.age||a.planet.k.localeCompare(b.planet.k)||a.aspect-b.aspect);
  const unique=[],seen=new Set();
  for(const item of contacts){
   const key=[item.planet.k,item.aspect,item.ray,item.direction,Math.round(item.age*1e6)].join(":");
   if(!seen.has(key)){seen.add(key);unique.push(item);}
  }
  return{status:"calculated",method:"Плацидус · зодиакальные первичные дирекции по полу дуге; эклиптическая широта промиссоров опущена; ключ Птолемея 1° RAMC = 1 год.",latitude,ramc,obliquity,maxAge,contacts:unique};
 }
 function findNearestSolarReturnJD(natalSunLon,centerJD,sunLonAtJD,maxDays=185){
  if(!Number.isFinite(natalSunLon)||!Number.isFinite(centerJD)||typeof sunLonAtJD!=="function"||!Number.isFinite(maxDays)||maxDays<=0)return null;
  const errorAt=jd=>signed(wrap(sunLonAtJD(jd)-natalSunLon));
  const roots=[],step=0.25,start=centerJD-maxDays,end=centerJD+maxDays;
  let previousJD=start,previousError=errorAt(start);
  if(!Number.isFinite(previousError))return null;
  for(let jd=start+step;jd<=end+1e-9;jd+=step){
   const currentJD=Math.min(jd,end),currentError=errorAt(currentJD);
   if(!Number.isFinite(currentError))return null;
   if(previousError===0)roots.push(previousJD);
   else if(currentError===0)roots.push(currentJD);
   else if(previousError*currentError<0&&Math.abs(previousError-currentError)<5){
    let lo=previousJD,hi=currentJD,elo=previousError;
    for(let n=0;n<48;n++){
     const mid=(lo+hi)/2,em=errorAt(mid);
     if(!Number.isFinite(em))return null;
     if(elo*em<=0)hi=mid;else{lo=mid;elo=em;}
    }
    roots.push((lo+hi)/2);
   }
   previousJD=currentJD;previousError=currentError;
   if(currentJD>=end)break;
  }
  const unique=roots.filter((root,index)=>roots.findIndex(x=>Math.abs(x-root)<1e-5)===index);
  if(!unique.length)return null;
  return unique.sort((a,b)=>Math.abs(a-centerJD)-Math.abs(b-centerJD))[0];
 }
 function addAgeToBirthDate(birthDate,age){
  if(typeof birthDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)||!Number.isFinite(age)||age<0)return null;
  const [year,month,day]=birthDate.split("-").map(Number);
  const base=new Date(Date.UTC(year,month-1,day));
  if(base.getUTCFullYear()!==year||base.getUTCMonth()!==month-1||base.getUTCDate()!==day)return null;
  const whole=Math.floor(age),fraction=age-whole;
  const target=new Date(Date.UTC(year+whole,month-1,day)+fraction*365.2425*86400000);
  return target.toISOString().slice(0,10);
 }
 function calculateLifeTimeline(chart,life,hyleg,alcocoden,anareta,primaryDirections){
  if(!chart||!life||!hyleg||hyleg.status!=="candidate")return{status:"incomplete",reason:"Для хронологии необходимы рассчитанные секта и Хилег.",markers:[],convergences:[]};
  const birthDate=chart.birth||null,markers=[];
  if(alcocoden&&alcocoden.status==="calculated"&&alcocoden.yearTable){
   for(const [kind,label] of [["minor","Малые планетарные годы"],["middle","Средние планетарные годы"],["greater","Большие планетарные годы"]]){
    const age=alcocoden.yearTable[kind];
    markers.push({source:"alcocoden",label,planet:alcocoden.planet.k,age,date:addAgeToBirthDate(birthDate,age),category:kind,interpretation:"Альтернативное значение из таблицы планетарных лет; не самостоятельное подтверждение события."});
   }
  }
  if(anareta&&anareta.status==="calculated"){
   for(const contact of anareta.contacts||[]){
    markers.push({source:"zodiacal-direction",label:"Символическая дирекция "+(contact.direction||"")+" · "+(contact.planet.n||contact.planet.k),planet:contact.planet.k,age:contact.age,date:addAgeToBirthDate(birthDate,contact.age),category:"direction",interpretation:"Возраст символического контакта 1° = 1 год; не первичная дирекция."});
   }
  }
  if(primaryDirections&&primaryDirections.status==="calculated"){
   for(const contact of primaryDirections.contacts||[]){
    markers.push({source:"primary-direction",label:"Первичная дирекция "+(contact.planet.n||contact.planet.k)+" · "+contact.direction+" · аспект "+contact.aspect+"°",planet:contact.planet.k,age:contact.age,date:addAgeToBirthDate(birthDate,contact.age),category:"primary-direction",arc:contact.arc,interpretation:contact.method});
   }
  }
  markers.sort((a,b)=>a.age-b.age);
  const convergences=[];
  for(const marker of markers.filter(x=>x.source==="primary-direction")){
   const matches=markers.filter(x=>(x.source==="alcocoden"||x.source==="zodiacal-direction")&&Math.abs(x.age-marker.age)<=1);
   if(matches.length)convergences.push({age:marker.age,date:marker.date,contacts:[marker.label,...matches.map(x=>x.label)],toleranceYears:1,meaning:"Близость расчётных астрологических ориентиров; не статистическая вероятность и не подтверждение события."});
  }
  return{status:"calculated",birthDate,method:"Календарные даты получены прибавлением расчётного возраста к дате рождения; дробная часть года переведена по средней тропической длительности года.",markers,convergences};
 }
 function calculateLifeAnalysis(chart,syzygy,getOrb){
  const life=calculateLifeContext(chart,syzygy);
  const hyleg=calculateHyleg(chart,life,getOrb);
  const alcocoden=calculateAlcocoden(chart,hyleg,life,getOrb);
  const anareta=calculateZodiacalAnaretaDirections(chart,hyleg);
  return{life,hyleg,alcocoden,anareta};
 }
 const api={PLANET_NAMES,SIGN_RULER,EXALTATION_RULER,TRIPLICITY,EGYPTIAN_BOUNDS,CHALDEAN_FACES,YEARS,
  houseOf,hylegHouseOf,termRuler,faceRuler,dignityRulers,essentialDignityScore,calculateLifeContext,calculateHyleg,calculateAlcocoden,
  calculateZodiacalAnaretaDirections,calculatePlacidusPrimaryDirections,calculateLifeTimeline,addAgeToBirthDate,findNearestSolarReturnJD,calculateLifeAnalysis};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 root.AstroLifeCalculations=api;
})(typeof globalThis!=="undefined"?globalThis:this);
