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
 // Al-Biruni's own planetary table, §437 (least / mean / great).
 // Do not reuse the generic YEARS table: its values belong to another
 // traditional compilation. §394 excludes the greatest years for life
 // judgments and warns that these numbers are not automatically literal years.
 const BIRUNI_YEARS={
  SAT:{minor:25,middle:33.5,greater:108},
  JUP:{minor:50,middle:43,greater:57},
  MARS:{minor:12,middle:45,greater:79},
  SUN:{minor:13,middle:40,greater:66},
  VEN:{minor:19,middle:39,greater:120},
  MERC:{minor:8,middle:45,greater:82},
  MOON:{minor:20,middle:48,greater:76}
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
 function calculateLotOfDeath(chart){
  if(!chart||!Array.isArray(chart.pos)||!Array.isArray(chart.houses)||chart.houses.length!==12||!Number.isFinite(chart.ASC))return null;
  const moon=planet(chart,"MOON"),saturn=planet(chart,"SAT"),cusp8=chart.houses[7];
  if(!moon||!Number.isFinite(moon.lon)||!Number.isFinite(cusp8))return null;
  const ascLon=wrap(chart.ASC+cusp8-moon.lon);
  const variants=[{name:"Реторий · глава 77",source:"Rhetorius, chapter 77",lon:ascLon,house:houseOf(ascLon,chart.houses),formula:"ASC + куспид VIII дома − Луна"}];
  if(saturn&&Number.isFinite(saturn.lon)){
   const saturnLon=wrap(saturn.lon+cusp8-moon.lon);
   variants.push({name:"аль-Бируни · §50",source:"Al-Biruni, Kitāb al-Tafhīm, §50",lon:saturnLon,house:houseOf(saturnLon,chart.houses),formula:"Сатурн + куспид VIII дома − Луна"});
  }
  return{lon:ascLon,house:houseOf(ascLon,chart.houses),cusp8,moon:moon.lon,formula:"ASC + куспид VIII дома − Луна",variants};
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
   if(current){current.rank=Math.max(current.rank,item.rank);current.score+=item.rank;current.kinds.push(item.kind);current.term=current.term||!!item.term;}
   else grouped.set(item.index,{...item,score:item.rank,kinds:[item.kind]});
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
 function reliableSymbolicYearValue(value){return Number.isFinite(value)&&value>0&&value<=120;}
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
  if(life.syzygy&&Number.isFinite(life.syzygy.longitude))candidates.push({kind:"Предшествующая сизигия",point:{k:"SYZYGY",n:"Предшествующая сизигия",lon:life.syzygy.longitude},type:"lot"});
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
 function ptolemaicProrogativePlaces(asc){
  if(!Number.isFinite(asc))return[];
  // Tetrabiblos III.10: the 30° horoscope place runs from 5° before
  // the Ascendant degree through 25° after it; the four other places
  // are the dexter sextile, quartile, trine and opposition to that arc.
  const definitions=[
   {key:"MC",name:"Место МС",shift:-90,rank:1},
   {key:"ASC",name:"Место Асцендента",shift:0,rank:2},
   {key:"XI",name:"Место XI дома (Добрый демон)",shift:-60,rank:3},
   {key:"DSC",name:"Место Запада",shift:-180,rank:4},
   {key:"IX",name:"Место IX дома (Бог)",shift:-120,rank:5}
  ];
  return definitions.map(item=>{
   const start=wrap(asc-5+item.shift),end=wrap(asc+25+item.shift);
   return{...item,start,end,width:30};
  });
 }
 function ptolemaicPlaceForLongitude(longitude,places){
  if(!Number.isFinite(longitude)||!Array.isArray(places))return null;
  for(const place of places)if(wrap(longitude-place.start)<30-1e-9)return place;
  return null;
 }
 function calculatePtolemaicHyleg(chart,syzygy){
  if(!chart||!Array.isArray(chart.pos)||!Number.isFinite(chart.ASC))
   return{status:"incomplete",method:"Ptolemy · Tetrabiblos III.10",reason:"Нужны положения планет и долгота Асцендента.",trace:[]};
  const sun=planet(chart,"SUN"),moon=planet(chart,"MOON");
  if(!sun||!moon||!Number.isFinite(sun.lon)||!Number.isFinite(moon.lon))
   return{status:"incomplete",method:"Ptolemy · Tetrabiblos III.10",reason:"Для выбора пророгатора необходимы Солнце и Луна.",trace:[]};
  const baseLife=calculateLifeContext(chart,syzygy);
  if(!baseLife)return{status:"incomplete",method:"Ptolemy · Tetrabiblos III.10",reason:"Не удалось определить секту и Жребий Фортуны.",trace:[]};
  // Ptolemy III.10 specifies Sun-to-Moon distance in the following-sign order
  // both by day and by night; do not reuse the sect-reversed modern formula.
  const ptolemyFortune=wrap(chart.ASC+wrap(moon.lon-sun.lon));
  const life={...baseLife,fortune:ptolemyFortune,fortuneHouse:houseOf(ptolemyFortune,chart.houses)};
  const places=ptolemaicProrogativePlaces(chart.ASC),trace=[];
  const pointRecord=(key,label,longitude)=>{
   const place=ptolemaicPlaceForLongitude(longitude,places);
   const item={key,label,longitude,eligible:!!place,place:place?.key||null,placeName:place?.name||null,placeRank:place?.rank??null};
   trace.push(item);return item;
  };
  const sunPoint=pointRecord("SUN","Солнце",sun.lon),moonPoint=pointRecord("MOON","Луна",moon.lon);
  const ascPoint=pointRecord("ASC","Асцендент",chart.ASC),fortunePoint=pointRecord("FORTUNE","Жребий Фортуны",life.fortune);
  const syzygyPoint=syzygy&&Number.isFinite(syzygy.longitude)
   ?{key:"SYZYGY",label:syzygy.type==="Полнолуние"?"Предшествующее полнолуние":"Предшествующее новолуние",longitude:syzygy.longitude}
   :null;
  if(syzygyPoint)trace.push({...syzygyPoint,usedAs:"место управления"});
  const luminaries=[sunPoint,moonPoint].filter(x=>x.eligible).sort((a,b)=>a.placeRank-b.placeRank);
  let selected=null,selectionRule="";
  if(luminaries.length){
   if(luminaries.length>1&&luminaries[0].placeRank===luminaries[1].placeRank)return{status:"ambiguous",method:"Ptolemy · Tetrabiblos III.10",life,places,trace,reason:"Оба светила находятся в пророгативном месте одинакового авторитета; трактат не задаёт автоматического разрешения этой ничьей.",tiedLuminaries:luminaries.map(x=>({planet:x.key,place:x.place,placeRank:x.placeRank}))};
   selected=luminaries[0];
   selectionRule=luminaries.length>1
    ?"Оба светила находятся в пророгативных местах; выбрано светило в месте наивысшего авторитета."
    :(selected.key==="SUN"?"Солнце находится в пророгативном месте.":"Луна находится в пророгативном месте.");
  }else{
   const referencePoints=life.day
    ?[{key:"SUN",label:"Солнце",longitude:sun.lon},...(syzygyPoint&&syzygy?.type==="Новолуние"?[syzygyPoint]:[]),{key:"ASC",label:"Асцендент",longitude:chart.ASC}]
    :[{key:"MOON",label:"Луна",longitude:moon.lon},...(syzygyPoint&&syzygy?.type==="Полнолуние"?[syzygyPoint]:[]),{key:"FORTUNE",label:"Жребий Фортуны",longitude:life.fortune}];
   const rulerMap=new Map();
   for(const reference of referencePoints){
    const rulers=dignityRulers(reference.longitude,life.day);
    for(const ruler of rulers){
     const key=PLANET_KEYS[ruler.index],current=rulerMap.get(key)||{key,relations:0,evidence:[]};
     current.relations+=ruler.kinds.length;
     current.evidence.push({point:reference.key,kinds:ruler.kinds,count:ruler.kinds.length});
     rulerMap.set(key,current);
    }
   }
   const rulers=[...rulerMap.values()].map(item=>{
    const body=planet(chart,item.key),place=body?ptolemaicPlaceForLongitude(body.lon,places):null;
    return{...item,body,place:place?.key||null,placeName:place?.name||null,placeRank:place?.rank??null,
     eligible:referencePoints.length===3&&!!body&&!!place&&item.relations>=3,referencePointsComplete:referencePoints.length===3};
   }).sort((a,b)=>b.relations-a.relations||(a.placeRank??99)-(b.placeRank??99));
   for(const ruler of rulers)trace.push({key:ruler.key,label:PLANET_NAMES[ruler.key],eligible:ruler.eligible,
    place:ruler.place,placeName:ruler.placeName,relations:ruler.relations,evidence:ruler.evidence,
    reason:!ruler.referencePointsComplete?"Нет всех трёх исходных точек управления; кандидат не подтверждён.":!ruler.body?"Планета отсутствует в карте.":!ruler.place?"Планета не находится в пророгативном месте.":ruler.relations<3?"Менее трёх свидетельств управления по пяти достоинствам.":"Не менее трёх свидетельств управления; планета в пророгативном месте."});
   const eligibleRulers=rulers.filter(x=>x.eligible);
   if(eligibleRulers.length){
    const top=eligibleRulers[0],ties=eligibleRulers.filter(x=>x.relations===top.relations&&x.placeRank===top.placeRank);
    if(ties.length>1)return{status:"ambiguous",method:"Ptolemy · Tetrabiblos III.10",life,places,trace,
     reason:"Несколько планет имеют одинаковое число свидетельств управления и одинаковый авторитет места; источник не даёт правила для автоматического разрешения этой ничьей.",
     tiedRulers:ties.map(x=>({planet:x.key,relations:x.relations,place:x.place}))};
    selected={key:top.key,label:PLANET_NAMES[top.key],longitude:top.body.lon,eligible:true,place:top.place,placeName:top.placeName,placeRank:top.placeRank};
    selectionRule="Светила не находятся в пророгативных местах; выбрана планета с наибольшим числом свидетельств управления Солнцем/Луной, предшествующей сизигией и Асцендентом/Фортуной, при наличии не менее трёх свидетельств и нахождении в пророгативном месте.";
   }
  }
  if(!selected){
   if(life.day&&ascPoint.eligible){selected=ascPoint;selectionRule="Дневной резерв: Асцендент.";}
   else if(!life.day&&syzygy?.type==="Новолуние"&&ascPoint.eligible){selected=ascPoint;selectionRule="Ночной резерв после предшествующего новолуния: Асцендент.";}
   else if(!life.day&&syzygy?.type==="Полнолуние"&&fortunePoint.eligible){selected=fortunePoint;selectionRule="Ночной резерв после предшествующего полнолуния: Жребий Фортуны.";}
  }
  if(!selected)return{status:"none",method:"Ptolemy · Tetrabiblos III.10",life,places,trace,
   reason:"Не найдено допустимое светило или управитель; резервная точка по типу предшествующей сизигии также не проходит условия пророгативного места."};
  return{status:"candidate",method:"Ptolemy · Tetrabiblos III.10",life,places,trace,
   planet:{k:selected.key,n:selected.label||PLANET_NAMES[selected.key]||selected.label,lon:selected.longitude},
   place:selected.place,placeName:selected.placeName,placeRank:selected.placeRank,
   selectionRule,warning:"Историческая астрологическая процедура; не является научным прогнозом продолжительности жизни."};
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
 function signCondition(body){
  const sign=Math.floor(wrap(body.lon)/30),idx=PLANET_KEYS.indexOf(body.k);
  if(idx<0)return{detriment:false,fall:false,condition:"не определено"};
  const oppositeDomicile=wrap(sign*30+180)/30|0;
  const detriment=SIGN_RULER[oppositeDomicile]===idx;
  const exaltationSign=EXALTATION_RULER.findIndex(r=>r===idx);
  const fall=exaltationSign>=0&&Math.floor(wrap((exaltationSign+6)*30)/30)===sign;
  return{detriment,fall,condition:detriment?"изгнание":fall?"падение":"нет изгнания/падения"};
 }
 function yearAssessment(chart,body,house,day,getOrb){
  const angular=[1,4,7,10].includes(house),succedent=[2,5,8,11].includes(house),cadent=[3,6,9,12].includes(house);
  const sun=planet(chart,"SUN");
  const solarDistance=sun&&body.k!=="SUN"?distance(sun.lon,body.lon):180;
  const combust=body.k!=="SUN"&&solarDistance<=8.5;
  const underBeams=body.k!=="SUN"&&solarDistance<=15;
  const condition=signCondition(body),direct=!body.rx;
  let yearClass="middle";
  if(cadent&&(condition.detriment||condition.fall))yearClass="minor";
  else if((angular||succedent)&&!condition.detriment&&!condition.fall)yearClass="greater";
  const dignity=essentialDignityScore(body,day);
  return{yearClass,dignity,angular,succedent,cadent,direct,solarDistance,combust,underBeams,
   detriment:condition.detriment,fall:condition.fall,zodiacalCondition:condition.condition};
 }
 const BIRUNI_ABUL_QASIM_RELATIONS={
  SAT:{mutuallyHurtful:["SUN","MOON"],injurious:["JUP"],offers:["MARS"],asks:["VEN"]},
  JUP:{mutuallyHurtful:["MARS","MERC"],injurious:["MERC"],offers:["VEN"],asks:["MOON"]},
  MARS:{mutuallyHurtful:["JUP","VEN"],injurious:["MOON"],offers:["SUN"],asks:["SAT"]},
  SUN:{mutuallyHurtful:["SAT"],injurious:["VEN"],offers:[],asks:["MARS"]},
  VEN:{mutuallyHurtful:["MARS","MERC"],injurious:[],offers:["SAT"],asks:["JUP"]},
  MERC:{mutuallyHurtful:["JUP","VEN"],injurious:["VEN"],offers:[],asks:[]},
  MOON:{mutuallyHurtful:["SAT"],injurious:["MARS"],offers:["JUP"],asks:["VEN"]}
 };
 const BIRUNI_HINDU_RELATIONS={
  SUN:{friends:["JUP","MARS","MOON"],enemies:["SAT","VEN"],indifferent:["MERC"]},
  MOON:{friends:["SUN","MERC"],enemies:[],indifferent:["SAT","JUP","MARS","VEN"]},
  MARS:{friends:["JUP","SUN","MOON"],enemies:["MERC"],indifferent:["SAT","VEN"]},
  MERC:{friends:["SUN","VEN"],enemies:["MOON"],indifferent:["SAT","JUP","MARS"]},
  JUP:{friends:["MARS","SUN","MOON"],enemies:["VEN","MERC"],indifferent:["SAT"]},
  VEN:{friends:["SAT","MERC"],enemies:["SUN","MOON"],indifferent:["JUP","MARS"]},
  SAT:{friends:["VEN","MERC"],enemies:["MARS","SUN","MOON"],indifferent:["JUP"]}
 };
 const PLANET_DOMICILES={SAT:[9,10],JUP:[8,11],MARS:[0,7],SUN:[4],VEN:[1,6],MERC:[2,5],MOON:[3]};
 function biruni447Relation(chart,fromKey,toKey,system="abul-qasim"){
  const valid=PLANET_KEYS.includes(fromKey)&&PLANET_KEYS.includes(toKey)&&fromKey!==toKey;
  if(!valid)return{system,status:"unavailable",relation:"не определено",reason:"Нужны две разные традиционные планеты."};
  if(system==="hindu"){
   const row=BIRUNI_HINDU_RELATIONS[fromKey];
   const relation=row.friends.includes(toKey)?"дружба":row.enemies.includes(toKey)?"вражда":"нейтральность";
   return{system,from:fromKey,to:toKey,relation,source:"Al-Biruni §447 · индуистская таблица"};
  }
  if(system==="abul-qasim"){
   const row=BIRUNI_ABUL_QASIM_RELATIONS[fromKey];
   const relation=row.mutuallyHurtful.includes(toKey)?"взаимный вред":
    row.injurious.includes(toKey)?"вред со стороны первой планеты":
    row.offers.includes(toKey)?"первая предлагает дружбу":
    row.asks.includes(toKey)?"первая ищет дружбу":"не указано в таблице";
   return{system,from:fromKey,to:toKey,relation,source:"Al-Biruni §447 · таблица Абу-ль-Касима"};
  }
  if(system==="domicile"){
   const fromSigns=PLANET_DOMICILES[fromKey],to=chart?.pos?.find(p=>p.k===toKey);
   if(!to||!Number.isFinite(to.lon))return{system,from:fromKey,to:toKey,relation:"не определено",reason:"Нет положения второй планеты."};
   const toSign=Math.floor(wrap(to.lon)/30);
   const evidence=fromSigns.filter(sign=>wrap((sign-toSign)*30)===330);
   return{system,from:fromKey,to:toKey,relation:evidence.length?"вражда":"не установлена",evidence:evidence.map(s=>s+1),source:"Al-Biruni §447 · правило двенадцатого знака"};
  }
  return{system,status:"unavailable",relation:"не определено",reason:"Неизвестная система §447."};
 }
 function aspectClassForAlcocoden(body){
  if(["VEN","JUP"].includes(body.k))return"benefic";
  if(["MARS","SAT"].includes(body.k))return"malefic";
  return"variable";
 }
 function conditionTier(chart,body,day,getOrb){
  const house=hylegHouseOf(body.lon,chart.houses),assessment=yearAssessment(chart,body,house,day,getOrb);
  // Detriment/fall must block the full benefic bonus even when a minor dignity is present.
  // Reserve the months/weeks tier for severe debility; ordinary poor condition uses days.
  const severeWeakness=assessment.combust||((assessment.detriment||assessment.fall||assessment.underBeams)&&body.rx);
  const strong=!assessment.detriment&&!assessment.fall&&!assessment.combust&&!assessment.underBeams&&
   !body.rx&&assessment.dignity>=3&&(assessment.angular||assessment.succedent);
  const tier=severeWeakness?"poor":strong?"good":"moderate";
  const state=[assessment.zodiacalCondition,assessment.underBeams?"под лучами Солнца":null,body.rx?"ретроградность":null,assessment.combust?"сожжение":null].filter(Boolean).join("; ");
  const conditionLabel=tier==="poor"?"очень слабое состояние: "+state:tier==="good"?"хорошее состояние": "ослабленное состояние: "+(state||"нет полного набора условий силы");
  return{assessment,tier,conditionLabel};
 }
 function calculateAlcocoden(chart,hyleg,life,getOrb){
  if(!hyleg||hyleg.status!=="candidate"||!life)return{status:"none",reason:"Нет определённого Хилега."};
  const point=hyleg.planet,day=life.day,rulers=dignityRulers(point.lon,day),candidates=[];
  if(["SUN","MOON"].includes(point.k)){
   const own=chart.pos.find(p=>p.k===point.k),ownDignity=essentialDignityScore(own,day);
   if(ownDignity>=4){
    const house=hylegHouseOf(own.lon,chart.houses),assessment=yearAssessment(chart,own,house,day,getOrb),years=YEARS[own.k];
    return buildAlcocodenResult(chart,own,{dignity:"собственное достоинство",rank:ownDignity,score:ownDignity,aspect:null,house,selfRuler:true},assessment,years,[],day,getOrb);
   }
  }
  for(const r of rulers){
   const body=chart.pos.find(p=>PLANET_KEYS[r.index]===p.k);
   if(!body||body.k===point.k)continue;
   const aspect=aspectBetween(point,body,getOrb);
   if(!aspect)continue;
   const house=hylegHouseOf(body.lon,chart.houses);
   candidates.push({planet:body,dignity:r.kind,rank:r.rank,score:r.score||r.rank,term:!!r.term,aspect,house});
  }
  // Bonatti/Brady-style dignity scoring: add the points for every dignity
  // held in the Hyleg degree; break equal scores by the tighter aspect.
  candidates.sort((a,b)=>b.score-a.score||a.aspect.orb-b.aspect.orb);
  const chosen=candidates[0]||null;
  if(!chosen)return{status:"none",reason:"Нет планеты, которая одновременно имеет достоинство в градусе Хилега и аспектирует его.",candidates};
  const assessment=yearAssessment(chart,chosen.planet,chosen.house,day,getOrb);
  return buildAlcocodenResult(chart,chosen.planet,chosen,assessment,YEARS[chosen.planet.k],candidates,day,getOrb);
 }
 function buildAlcocodenResult(chart,body,chosen,assessment,years,candidates,day,getOrb){
  // Historical source rule for the former month/day aspect conversions has not
  // been established. Keep the primary table value only; do not invent fractions.
  const modifiers=[];
  const baseYears=years[assessment.yearClass];
  const adjustmentYears=0;
  const adjustedYears=baseYears;
  const reliableForDisplay=reliableSymbolicYearValue(adjustedYears);
  return{status:"calculated",planet:body,...chosen,...assessment,
   dignity:chosen.dignity||"собственное достоинство",dignityScore:chosen.score||chosen.rank||assessment.dignity,
   baseYears,adjustmentYears,adjustedYears,years:adjustedYears,reliableForDisplay,
   reliabilityNote:reliableForDisplay?"Табличное значение показано только как исторический символический ориентир.":"Значение вне допустимого диапазона 0–120; результат метода ненадёжен и не показывается как возраст.",
   yearTable:{minor:years.minor,middle:years.middle,greater:years.greater},
   modifiers,candidates,method:"Хилег — профиль Аль-Кабиси; Алькокоден — суммирование баллов пяти достоинств в градусе Хилега (обитель 5, экзальтация 4, триплицитет 3, терм 2, лицо 1), при равенстве — меньший орб. Базовая таблица сохранена; аспектные поправки отключены, поскольку первичное правило перевода их в годы/месяцы/дни не подтверждено."};
 }
 function yearsFor(key){return Object.prototype.hasOwnProperty.call(YEARS,key);}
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
 function temporalHourPhase(point,ramc,latitude,obliquity){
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
 function equatorialHourAngleForPhase(phase,dsa,nsa){
  const a=Math.abs(phase),sign=Math.sign(phase)||1;
  return sign*(a<=1?a*dsa:dsa+(a-1)*nsa);
 }
 function classifyPtolemaicProrogation(phase){
  if(!Number.isFinite(phase)||Math.abs(phase)>2+1e-8)return{status:"unsupported",phase:null,quadrant:null,mode:"не определён"};
  const p=Math.max(-2,Math.min(2,phase)),eps=1e-8;
  if(Math.abs(p)<=eps)return{status:"boundary",phase:p,quadrant:"MC",mode:"граница: режим не выбирается автоматически"};
  if(Math.abs(p+1)<=eps)return{status:"classified",phase:-1,quadrant:"ASC",mode:"только пророгация в последующие знаки"};
  if(Math.abs(p-1)<=eps)return{status:"classified",phase:1,quadrant:"DSC",mode:"пророгация в предшествующие и последующие знаки"};
  if(Math.abs(p)<=eps)return{status:"boundary",phase:p,quadrant:"MC",mode:"граница МС: направление не выбирается автоматически"};
  if(p<0&&p>-1)return{status:"classified",phase:p,quadrant:"между MC и ASC",mode:"только пророгация в последующие знаки"};
  if(p>0&&p<1)return{status:"classified",phase:p,quadrant:"между MC и DSC",mode:"пророгация в предшествующие и последующие знаки"};
  return{status:"outside-upper-quadrants",phase:p,quadrant:p<0?"ниже горизонта, восточная сторона":"ниже горизонта, западная сторона",mode:"правило главы III.14 не назначено для этого положения"};
 }
 function classifyPtolemaicZodiacalRelation(significatorLongitude,promissorLongitude){
  if(!Number.isFinite(significatorLongitude)||!Number.isFinite(promissorLongitude))
   return{status:"unsupported",distance:null,side:"unknown",relation:"не определено"};
  const distance=wrap(promissorLongitude-significatorLongitude),eps=1e-7;
  if(distance<=eps||360-distance<=eps)
   return{status:"classified",distance:0,side:"same",relation:"соединение"};
  if(Math.abs(distance-180)<=eps)
   return{status:"boundary",distance:180,side:"opposition",relation:"оппозиция: зодиакальная сторона неоднозначна"};
  if(distance<180)
   return{status:"classified",distance,side:"succeeding",relation:"последующие знаки"};
  return{status:"classified",distance,side:"preceding",relation:"предшествующие знаки"};
 }
 function ptolemaicContactEligibility(relation,prorogation,direction){
  if(!relation||relation.status==="unsupported"||!prorogation||prorogation.status==="unsupported"||prorogation.status==="outside-upper-quadrants")
   return{status:"unsupported",reason:"Режим пророгации для этого положения не установлен."};
  if(relation.side==="opposition")return{status:"boundary",reason:"Оппозиция находится ровно на границе двух зодиакальных направлений."};
  if(relation.side==="same")return{status:"boundary",reason:"Соединение совпадает с градусом Хилега и не образует отдельной дуги."};
  const expected=relation.side==="succeeding"?"прямая":"обратная";
  if(direction!==expected)return{status:"excluded",reason:"Для "+(relation.side==="succeeding"?"последующих":"предшествующих")+" знаков требуется "+expected+" пророгация."};
  if(prorogation.mode==="только пророгация в последующие знаки")
   return relation.side==="succeeding"
    ?{status:"eligible",mode:"последующие знаки",reason:"Последующий промиссор достигает положения пророгатора; восточное положение допускает только этот режим."}
    :{status:"excluded",reason:"Пророгация в предшествующие знаки для восточного положения не применяется."};
  if(prorogation.mode==="пророгация в предшествующие и последующие знаки")
   return{status:"eligible",mode:relation.side==="succeeding"?"последующие знаки":"предшествующие знаки",reason:"Западное положение допускает соответствующий режим пророгации."};
  return{status:"unsupported",reason:"Правило пророгации не назначено."};
 }
 function classifyPtolemaicSpecialSignRelation
 function classifyPtolemaicSpecialSignRelation(significatorLongitude,promissorLongitude){
  if(!Number.isFinite(significatorLongitude)||!Number.isFinite(promissorLongitude))
   return{status:"unsupported",relations:[],rule:"долготы знаков не заданы"};
  const sig=wrap(significatorLongitude),prom=wrap(promissorLongitude);
  const a=Math.floor(sig/30),b=Math.floor(prom/30);
  if(a===b)return{status:"none",signs:[a,b],relations:[],rule:"один и тот же знак"};
  const eps=1e-7,sum=wrap(sig+prom),relations=[];
  // Ptolemy, Tetrabiblos I.14: exact zodiacal parts equally distant from an equinoctial point.
  if(Math.min(sum,360-sum)<=eps)relations.push("commanding-obeying");
  // Ptolemy, Tetrabiblos I.15: exact zodiacal parts equally distant from a tropical point.
  if(Math.abs(sum-180)<=eps)relations.push("beholding-equal-power");
  const names=["Овен","Телец","Близнецы","Рак","Лев","Дева","Весы","Скорпион","Стрелец","Козерог","Водолей","Рыбы"];
  return{status:relations.length?"classified":"none",signs:[a,b],signNames:[names[a],names[b]],longitudes:[sig,prom],relations,
   rule:relations.length?relations.map(x=>x==="commanding-obeying"?"точные градусы повелевающего/подчиняющегося отношения":"точные градусы взирающих знаков равной силы").join("; "):"точное равенство расстояний от равноденственной или тропической точки не найдено"};
 }
 function classifyPtolemaicAnareticAspect(promissorKey,aspect,promissorLongitude,latitude,significatorLongitude){
  if(!["MARS","SAT"].includes(promissorKey)||![0,60,90,120,180].includes(aspect)||!Number.isFinite(promissorLongitude)||!Number.isFinite(latitude)||Math.abs(latitude)>90)
   return{status:"not-applicable",rule:"не анаретический кандидат по базовому правилу"};
  if(aspect===0)return{status:"candidate",rule:"телесное соединение Сатурна/Марса"};
  if(aspect===90)return{status:"candidate",rule:"квадрат Сатурна/Марса"};
  if(aspect===180)return{status:"candidate",rule:"оппозиция Сатурна/Марса"};
  const specialRelation=classifyPtolemaicSpecialSignRelation(significatorLongitude,promissorLongitude);
  const isSextilePair=aspect===60&&specialRelation.status==="classified"&&specialRelation.relations.length>0;
  if(isSextilePair)return{status:"candidate",rule:"секстиль в специальных знаках Птолемея: "+specialRelation.rule,specialSignRelation:specialRelation,requiresAffliction:false};
  // At the terrestrial equator the signs have equal ascensional times:
  // do not classify any sign as long- or short-ascending.
  if(Math.abs(latitude)<=1e-9)return{status:"conditional",rule:aspect===60
    ?"на экваторе нет знаков долгого восхождения; для секстиля требуется отдельное подтверждение поражения"
    :"на экваторе нет знаков короткого восхождения; правило тринов короткого восхождения не применяется",
    longAscension:false,shortAscension:false,ascensionClass:"equal",requiresAffliction:aspect===60};
  const sign=Math.floor(wrap(promissorLongitude)/30);
  const northern=latitude>0;
  const longAscension=northern?(sign>=3&&sign<=8):(sign>=9||sign<=2);
  const shortAscension=northern?(sign>=9||sign<=2):(sign>=3&&sign<=8);
  if(aspect===60)return{status:"conditional",rule:longAscension
    ?"секстиль в знаке долгого восхождения: требуется отдельное подтверждение поражения или специального отношения знаков"
    :"секстиль: условие долгого восхождения не выполнено",longAscension,shortAscension,requiresAffliction:longAscension};
  if(aspect===120)return{status:"conditional",rule:shortAscension
    ?"трин в знаке короткого восхождения: кандидат по дополнительному правилу Птолемея"
    :"трин: условие короткого восхождения не выполнено",longAscension,shortAscension};
  return{status:"not-applicable",rule:"не предусмотрено"};
 }
 function assessPtolemaicProtection(chart,hyleg,contact){
  const degree=contact.longitude,term=termRuler(degree);
  const termProtection=term===3||term===5?{status:"protected",ruler:PLANET_NAMES[term],rule:"разрушительный градус находится в терме благодетеля"}:{status:"none",ruler:PLANET_NAMES[term],rule:"терм не принадлежит Юпитеру или Венере"};
  const rays=[];
  for(const [key,orb] of [["JUP",12],["VEN",8]]){
   const body=planet(chart,key);
   if(!body||!Number.isFinite(body.lon)){rays.push({planet:PLANET_NAMES[key],status:"not-assessed",orb});continue;}
   const separation=distance(body.lon,degree),nearest=[90,120,180].map(angle=>({angle,delta:Math.abs(separation-angle)})).sort((a,b)=>a.delta-b.delta)[0];
   rays.push({planet:PLANET_NAMES[key],status:nearest.delta<=orb?"protected":"none",aspect:nearest.angle,orb:nearest.delta,limit:orb,rule:nearest.delta<=orb?"защитный луч благодетеля попадает в заданный орб":"защитный луч в пределах заданного орба не найден"});
  }
  const sigLat=Number.isFinite(hyleg.planet.lat)?hyleg.planet.lat:null,promBody=planet(chart,contact.planet.k),promLat=promBody&&Number.isFinite(promBody.lat)?promBody.lat:null;
  const latitudeImpediment=contact.aspect===0&&sigLat!==null&&promLat!==null?{status:Math.abs(sigLat-promLat)>1e-6?"possible-impediment":"none",significatorLatitude:sigLat,promissorLatitude:promLat,rule:"различие широт при телесном соединении отмечено как возможная помеха, не автоматическая отмена"}:{status:"not-assessed",rule:"сравнение широт применимо только к телесному соединению при наличии обеих широт"};
  return{term:termProtection,beneficRays:rays,latitude:latitudeImpediment};
 }
 function evaluatePtolemaicContact(contact){
  const eligibility=contact.prorogationEligibility||{status:"unsupported"};
  const anaretic=contact.anareticRule||{status:"not-applicable"};
  const protection=contact.protection||null;
  if(eligibility.status==="excluded")return{status:"excluded",reasons:[eligibility.reason||"режим пророгации исключён"]};
  if(eligibility.status!=="eligible")return{status:"not-assessed",reasons:[eligibility.reason||"режим пророгации не установлен"]};
  if(anaretic.status==="not-applicable")return{status:"not-anaretic",reasons:[anaretic.rule||"не анаретический контакт"]};
  if(anaretic.status!=="candidate"&&anaretic.status!=="conditional")return{status:"not-assessed",reasons:[anaretic.rule||"анаретическое условие не установлено"]};
  if(!protection)return{status:"not-assessed",reasons:["защитные условия не рассчитаны"]};
  const protectedBy=[];
  if(protection.term?.status==="protected")protectedBy.push("терм "+protection.term.ruler);
  for(const ray of protection.beneficRays||[])if(ray.status==="protected")protectedBy.push(ray.planet+" "+ray.aspect+"°");
  if(protectedBy.length)return{status:"impeded",reasons:["разрушительное действие ослабляется защитой благодетеля: "+protectedBy.join(", ")]};
  const reasons=[];
  if(anaretic.status==="conditional"){
   if(contact.aspect===120&&anaretic.shortAscension===true){
    reasons.push("трин в знаке короткого восхождения соответствует дополнительному правилу Птолемея");
   }else{
    reasons.push(anaretic.rule||"требуется дополнительное условие");
    if(anaretic.requiresAffliction)reasons.push("поражение или специальное отношение знаков не проверено");
    return{status:"conditional",reasons};
   }
  }
  if(protection.latitude?.status==="possible-impediment")return{status:"conditional",reasons:reasons.concat("различие эклиптических широт может препятствовать телесному контакту")};
  if(protection.latitude?.status==="not-assessed"&&contact.aspect===0)return{status:"not-assessed",reasons:reasons.concat("широты для проверки телесного соединения отсутствуют")};
  return{status:"candidate",reasons:reasons.concat("режим пророгации допустим; анаретическое условие выполнено; защитное препятствие не найдено")};
 }
 function summarizePtolemaicContacts(contacts){
  const counts={candidate:0,impeded:0,excluded:0,conditional:0,"not-assessed":0,"not-anaretic":0};
  for(const contact of contacts||[]){const status=contact.ptolemaicAssessment?.status;if(Object.prototype.hasOwnProperty.call(counts,status))counts[status]++;}
  return{counts,confirmedCandidateCount:counts.candidate,warning:"Это классификация традиционных астрологических правил, не научная оценка продолжительности жизни."};
 }
 function calculatePtolemaicPrimaryDirections(chart,hyleg,options={}){
  if(!chart||!Number.isFinite(chart.lat)||!Number.isFinite(chart.ramc)||!Number.isFinite(chart.obliquity)||!hyleg||hyleg.status!=="candidate"||!Number.isFinite(hyleg.planet.lon))
   return{status:"incomplete",reason:"Нужны географическая широта, RAMC, наклон эклиптики и рассчитанный Хилег.",contacts:[]};
  const maxAge=Number.isFinite(options.maxAge)?Math.max(0,Math.min(120,options.maxAge)):120;
  const latitude=chart.lat,ramc=wrap(chart.ramc),obliquity=chart.obliquity;
  const sig=temporalHourPhase(hyleg.planet.lon,ramc,latitude,obliquity);
  if(!sig)return{status:"unsupported",reason:"Хилег находится в циркумполярной области или не имеет определимой временной полу дуги.",contacts:[]};
  const prorogation=classifyPtolemaicProrogation(sig.phase),contacts=[],aspects=[0,60,90,120,180],unresolved=[];
  for(const key of PLANET_KEYS){
   const body=planet(chart,key);if(!body)continue;
   for(const aspect of aspects){
    const rays=(aspect===0||aspect===180)?[aspect]:[aspect,-aspect];
    for(const ray of rays){
     const promLon=wrap(body.lon+ray),prom=temporalHourPhase(promLon,ramc,latitude,obliquity);
     if(!prom)continue;
     const relation=classifyPtolemaicZodiacalRelation(hyleg.planet.lon,promLon);
     const direction=relation.side==="succeeding"?"прямая":relation.side==="preceding"?"обратная":null;
     if(!direction){unresolved.push({planet:key,aspect,ray,longitude:promLon,relation,reason:relation.side==="same"?"Совпадение с пророгатором не образует отдельной дуги.":"Оппозиция находится на границе двух порядков знаков."});continue;}
     const eligibility=ptolemaicContactEligibility(relation,prorogation,direction);
     if(eligibility.status!=="eligible")continue;
     let arc;
     if(direction==="прямая"){
      const targetHour=equatorialHourAngleForPhase(sig.phase,prom.dsa,prom.nsa);
      arc=wrap(wrap(prom.eq.ra+targetHour)-ramc);
     }else{
      const targetHour=equatorialHourAngleForPhase(prom.phase,sig.dsa,sig.nsa);
      arc=wrap(wrap(sig.eq.ra+targetHour)-ramc);
     }
     if(arc>=1e-7&&arc<=maxAge)contacts.push({planet:body,aspect,ray,longitude:promLon,zodiacalRelation:relation,
      prorogationEligibility:eligibility,anareticRule:classifyPtolemaicAnareticAspect(key,aspect,promLon,latitude,hyleg.planet.lon),
      protection:assessPtolemaicProtection(chart,hyleg,{planet:body,aspect,longitude:promLon}),
      direction,arc,age:arc,key:"Птолемей · 1° экваториальной дуги = 1 год",significator:hyleg.planet.k,
      method:direction==="прямая"?"Птолемей · промиссор в последующих знаках достигает положения пророгатора":"Птолемей · пророгатор движется к промиссору в предшествующих знаках (horimaea)"});
    }
   }
  }
  for(const contact of contacts)contact.ptolemaicAssessment=evaluatePtolemaicContact(contact);
  contacts.sort((a,b)=>a.age-b.age||a.planet.k.localeCompare(b.planet.k)||a.aspect-b.aspect);
  const unique=[],seen=new Set();
  for(const item of contacts){const key=[item.planet.k,item.aspect,item.ray,item.direction,Math.round(item.age*1e6)].join(":");if(!seen.has(key)){seen.add(key);unique.push(item);}}
  return{status:"calculated",method:"Птолемей · Tetrabiblos III.11–15: следующие знаки — проекция лучей; предшествующие знаки — horimaea; дуга вычисляется через одинаковое положение в темпоральных часах и выражается в экваториальных градусах (1° = 1 год).",promissors:PLANET_KEYS.filter(key=>planet(chart,key)),latitude,ramc,obliquity,maxAge,significatorPhase:sig.phase,prorogation,summary:summarizePtolemaicContacts(unique),contacts:unique,unresolved};
 }
 const calculatePlacidusPrimaryDirections=calculatePtolemaicPrimaryDirections;
 const calculatePlacidusPrimaryDirections=calculatePtolemaicPrimaryDirections; // legacy API alias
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
  if(alcocoden&&alcocoden.status==="calculated"&&alcocoden.yearTable&&alcocoden.reliableForDisplay!==false){
   for(const [kind,label] of [["minor","Малые планетарные годы"],["middle","Средние планетарные годы"],["greater","Большие планетарные годы"]]){
    const age=alcocoden.yearTable[kind];
    markers.push({source:"alcocoden-alternative",label,planet:alcocoden.planet.k,age,date:addAgeToBirthDate(birthDate,age),category:kind,selected:kind===alcocoden.yearClass,interpretation:"Альтернативное табличное значение; не отдельное подтверждение."});
   }
   if(Number.isFinite(alcocoden.adjustedYears)&&alcocoden.adjustedYears>0){
    markers.push({source:"alcocoden",label:"Алькокоден: базовые годы с аспектными поправками",planet:alcocoden.planet.k,age:alcocoden.adjustedYears,date:null,category:"adjusted",baseYears:alcocoden.baseYears,adjustmentYears:alcocoden.adjustmentYears,interpretation:"Историческая расчётная сумма; не дата и не прогноз продолжительности жизни."});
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
 function compareTraditionalProfiles(lillyProfile,biruniProfile,lillyDirections,biruniDirections){
  const lillyAlc=lillyProfile?.alcocoden||null,biruniAlc=biruniProfile?.alcocoden||null;
  const lillyHyleg=lillyProfile?.hyleg||null,biruniHyleg=biruniProfile?.hyleg||null;
  const lillyValue=lillyAlc?.status==="calculated"&&lillyAlc.reliableForDisplay!==false&&lillyAlc.selectionMode!=="fallback-no-witness"
   ?{status:"calculated",value:lillyAlc.baseYears,yearClass:lillyAlc.yearClass,planet:lillyAlc.planet?.k||null}
   :{status:"unavailable",reason:lillyAlc?.selectionNote||lillyAlc?.reason||"Надёжный итог по правилам Лилли не получен.",reserveCandidate:lillyAlc?.selectionMode==="fallback-no-witness"?(lillyAlc.planet?.k||null):null};
  const biruniValue=biruniAlc?.status==="calculated"
   ?{status:"calculated",value:biruniAlc.tableNumber??biruniAlc.baseValue,numberClass:biruniAlc.numberClassLabel,house:biruniAlc.kadhkhudaHouse,houseType:biruniAlc.kadhkhudaHouseType,planet:biruniAlc.planet?.k||null,timeUnit:"не определена"}
   :{status:biruniAlc?.status||"unavailable",reason:biruniAlc?.reason||"Итог Кадхкуды не получен; временная единица не назначается."};
  const directionCount=result=>result?.status==="calculated"?(result.contacts||[]).length:0;
  const directionPairs=[];
  if(lillyDirections?.status==="calculated"&&biruniDirections?.status==="calculated"){
   for(const lilly of lillyDirections.contacts||[]){
    for(const biruni of biruniDirections.contacts||[]){
     const difference=Math.abs(lilly.age-biruni.age);
     if(difference<=1)directionPairs.push({lillyAge:lilly.age,biruniAge:biruni.age,difference,
      lillyPlanet:lilly.planet?.n||lilly.planet?.k||null,biruniPlanet:biruni.planet?.n||biruni.planet?.k||null,
      lillyAspect:lilly.aspect,lillyDirection:lilly.direction,biruniAspect:biruni.aspect,biruniDirection:biruni.direction});
    }
   }
  }
  directionPairs.sort((a,b)=>a.difference-b.difference);
  return{
   status:"compared",
   lilly:{hylegStatus:lillyHyleg?.status||"unavailable",hyleg:lillyHyleg?.planet?.k||null,alcocoden:lillyValue,primaryDirectionStatus:lillyDirections?.status||"unavailable",primaryDirectionCount:directionCount(lillyDirections)},
   biruni:{hylegStatus:biruniHyleg?.status||"unavailable",hyleg:biruniHyleg?.planet?.k||null,kadhkhuda:biruniValue,primaryDirectionStatus:biruniDirections?.status||"unavailable",primaryDirectionCount:directionCount(biruniDirections)},
   primaryDirectionConvergences:directionPairs,
   closestPrimaryDirectionConvergence:directionPairs[0]||null,
   commonValue:null,
   summary:"Общий числовой показатель не формируется; табличное число Бируни не получает единицу времени без подтверждённого правила."
  };
 }
 function summarizePrimaryDirections(result,limit=12){
  const status=result?.status||"unavailable";
  const contacts=status==="calculated"&&Array.isArray(result.contacts)?result.contacts:[];
  const safeLimit=Number.isFinite(limit)?Math.max(0,Math.floor(limit)):12;
  return{
   status,total:contacts.length,
   directCount:contacts.filter(item=>item.direction==="прямая").length,
   converseCount:contacts.filter(item=>item.direction==="обратная").length,
   shown:contacts.slice(0,safeLimit),
   truncated:contacts.length>safeLimit,
   limit:safeLimit,
   reason:result?.reason||null
  };
 }
 function calculateLifePotentialSynthesis(timeline,alcocoden){
  if(!timeline||timeline.status!=="calculated")return{status:"incomplete",clusters:[],summary:"Недостаточно данных для сопоставления методов."};
  const relevant=(timeline.markers||[]).filter(m=>m.source==="alcocoden"||m.source==="primary-direction"||m.source==="zodiacal-direction");
  const sorted=relevant.slice().sort((a,b)=>a.age-b.age),clusters=[];
  for(const marker of sorted){
   let cluster=clusters.find(c=>Math.abs(marker.age-c.center)<=1);
   if(!cluster){cluster={center:marker.age,markers:[]};clusters.push(cluster);}
   cluster.markers.push(marker);
   cluster.center=cluster.markers.reduce((sum,x)=>sum+x.age,0)/cluster.markers.length;
  }
  const result=clusters.map(c=>{
   const families=[...new Set(c.markers.map(m=>m.source))];
   return{age:c.center,markers:c.markers,families,methodFamilyCount:families.length,
    convergence:families.length>=2};
  });
  const convergent=result.filter(c=>c.convergence);
  const summary=convergent.length
   ?"Есть близкие возрастные ориентиры из разных расчётных семейств. Это методологическое сопоставление, а не вероятность события."
   :"В пределах допуска ±1 год независимые семейства расчётов не образуют близких групп.";
  return{status:"calculated",clusters:result,convergent,summary,
   method:"Сопоставляются только выбранный итог Алькокодена, первичные дирекции и символические зодиакальные направления. Малые/средние/большие годы — альтернативы одной техники; соляры и транзиты являются проверками дирекций и не считаются отдельными независимыми методами.",
   caveat:"Астрологические методы не являются статистически валидированной моделью жизненной продолжительности. Результат нельзя трактовать как дату смерти или медицинский прогноз."};
 }

 // Independent source-based profiles. These do not alter the legacy Al-Qabisi comparison.
 // Lilly's aphetic places: 1, 10, 11, 7 and 9; 8 and 12 are excluded.
 // A point below the horizon is admitted only within 25 degrees of the Ascendant.
 function lillyAphetic(point,chart){
  const house=point.house||hylegHouseOf(point.lon,chart.houses);
  if([8,12].includes(house))return false;
  if([7,9,10,11].includes(house))return true;
  return house===1&&distance(point.lon,chart.ASC)<=25;
 }
 function dignityCountAt(lon,index,day){
  const sign=Math.floor(wrap(lon)/30);
  let count=0;
  if(SIGN_RULER[sign]===index)count++;
  if(EXALTATION_RULER[sign]===index)count++;
  if(TRIPLICITY[ELEMENTS[sign]][day?0:1]===index)count++;
  if(termRuler(lon)===index)count++;
  if(faceRuler(lon)===index)count++;
  return count;
 }
 function dignityPointsAt(lon,index,day){
  const sign=Math.floor(wrap(lon)/30);
  let score=0;
  if(SIGN_RULER[sign]===index)score+=5;
  if(EXALTATION_RULER[sign]===index)score+=4;
  if(TRIPLICITY[ELEMENTS[sign]][day?0:1]===index)score+=3;
  if(termRuler(lon)===index)score+=2;
  if(faceRuler(lon)===index)score+=1;
  return score;
 }
 function biruniDignityProfile(lon,index,day){
  const sign=Math.floor(wrap(lon)/30),evidence=[];
  if(SIGN_RULER[sign]===index)evidence.push({name:"обитель",rank:5});
  if(EXALTATION_RULER[sign]===index)evidence.push({name:"экзальтация",rank:4});
  if(TRIPLICITY[ELEMENTS[sign]][day?0:1]===index)evidence.push({name:"триплицитет",rank:3});
  if(termRuler(lon)===index)evidence.push({name:"терм",rank:2});
  if(faceRuler(lon)===index)evidence.push({name:"лицо",rank:1});
  return{dignities:evidence.map(x=>x.name),dignityCount:evidence.length,
   strongestDignityRank:evidence.reduce((max,x)=>Math.max(max,x.rank),0)};
 }
 function lillyOppositionLuminary(chart,syzygy){
  if(!syzygy||syzygy.type!=="Полнолуние"||!Number.isFinite(syzygy.jd)||
     !Number.isFinite(chart.jd)||!Number.isFinite(chart.ramc)||
     !Number.isFinite(chart.lat)||!Number.isFinite(chart.obliquity))return null;
  const sunLon=wrap(syzygy.longitude),moonLon=wrap(sunLon+180);
  const lst=wrap(chart.ramc-360.98564736629*(chart.jd-syzygy.jd));
  const altitude=lon=>{
   const eq=equatorialFromEcliptic(lon,chart.obliquity);
   const hour=rad(signed(lst-eq.ra)),phi=rad(chart.lat),dec=rad(eq.dec);
   return deg(Math.asin(clampUnit(Math.sin(phi)*Math.sin(dec)+Math.cos(phi)*Math.cos(dec)*Math.cos(hour))));
  };
  const sunAlt=altitude(sunLon),moonAlt=altitude(moonLon);
  return{longitude:moonAlt>=sunAlt?moonLon:sunLon,aboveHorizon:Math.max(sunAlt,moonAlt)>=0,
   sunAltitude:sunAlt,moonAltitude:moonAlt,selected:moonAlt>=sunAlt?"Луна":"Солнце"};
 }
 function lillyRulerCandidates(chart,places,day){
  const rows=[];
  for(let i=0;i<PLANET_KEYS.length;i++){
   const key=PLANET_KEYS[i],body=planet(chart,key);if(!body)continue;
   const count=places.reduce((n,lon)=>n+dignityCountAt(lon,i,day),0);
   const score=places.reduce((n,lon)=>n+dignityPointsAt(lon,i,day),0);
   rows.push({planet:body,index:i,fortitudeCount:count,score,placeScores:places.map(lon=>dignityPointsAt(lon,i,day)),
    house:hylegHouseOf(body.lon,chart.houses),aphetic:lillyAphetic({lon:body.lon,house:hylegHouseOf(body.lon,chart.houses)},chart)});
  }
  return rows.sort((a,b)=>b.fortitudeCount-a.fortitudeCount||b.score-a.score);
 }
 function calculateLillyHyleg(chart,life,getOrb){
  if(!chart||!life)return{status:"none",method:"William Lilly · Christian Astrology, Book III, ch. CIV",trace:[],reason:"Недостаточно данных карты."};
  const day=life.day,primary=day?planet(chart,"SUN"):planet(chart,"MOON"),secondary=day?planet(chart,"MOON"):planet(chart,"SUN");
  const trace=[],lightRecords=[{kind:day?"Солнце":"Луна",body:primary},{kind:day?"Луна":"Солнце",body:secondary}]
   .filter(x=>x.body).map(x=>{
    const point={k:x.body.k,n:x.body.n||PLANET_NAMES[x.body.k],lon:wrap(x.body.lon),house:hylegHouseOf(x.body.lon,chart.houses)};
    const eligible=lillyAphetic(point,chart);
    trace.push({candidate:x.kind,house:point.house,eligible,reason:eligible?
     "Светило находится в апетическом месте Лилли.":"Светило не находится в допустимом апетическом месте (1, 7, 9, 10, 11; 8 и 12 исключены)."});
    return{...x,point,eligible};
   });
  let selectedLight=lightRecords.find(x=>x.eligible)||null;
  const syzygy=life.syzygy||null;
  if(lightRecords.filter(x=>x.eligible).length===2){
   let properPlaces=null;
   if(day){
    const newMoon=syzygy?.newMoon||(syzygy?.type==="Новолуние"?syzygy:null);
    if(newMoon&&Number.isFinite(newMoon.longitude))properPlaces=[primary.lon,newMoon.longitude,chart.ASC];
   }else{
    const opposition=syzygy?.type==="Полнолуние"?lillyOppositionLuminary(chart,syzygy):null;
    if(opposition)properPlaces=[secondary.lon,opposition.longitude,life.fortune];
   }
   const dispositor=properPlaces?lillyRulerCandidates(chart,properPlaces,day).find(x=>x.aphetic):null;
   if(dispositor){
    const houseRank={1:5,10:4,11:4,7:3,9:2};
    const ranked=lightRecords.filter(x=>x.eligible).map(x=>{
     const aspect=x.body.k===dispositor.planet.k?null:aspectBetween(x.point,dispositor.planet,getOrb);
     return{...x,priority:(houseRank[x.point.house]||0)*100+
      dignityPointsAt(x.point.lon,PLANET_KEYS.indexOf(x.body.k),day)*10+
      (distance(x.point.lon,chart.ASC)<=25?20:0),
      disposerAspect:aspect,goodDisposerAspect:!!aspect&&[0,60,120].includes(aspect.deg)};
    }).sort((a,b)=>b.priority-a.priority||Number(b.goodDisposerAspect)-Number(a.goodDisposerAspect)||
     ((a.disposerAspect?.orb??99)-(b.disposerAspect?.orb??99)));
    selectedLight=ranked[0];
    trace.push({candidate:"Сравнение двух допустимых светил",dispositor:dispositor.planet.k,
     selected:selectedLight.kind,priority:ranked.map(x=>({planet:x.body.k,house:x.point.house,score:x.priority,
      dispositorAspect:x.disposerAspect?.deg??null,goodDispositorAspect:x.goodDisposerAspect})),
     reason:"Оба светила и управитель соответствующих мест находятся в апетических местах; сравниваются пригодность дома, существенные достоинства и добрый аспект управителя. Дома X и XI считаются равными по этому примеру Лилли."});
   }
  }
  if(selectedLight){
   const point=selectedLight.point;
   return{status:"candidate",method:"William Lilly · Christian Astrology, Book III, ch. CIV",kind:selectedLight.kind,planet:point,house:point.house,witnesses:witnessesFor(chart,point,day,getOrb),trace};
  }
  if(day){
   const newMoon=syzygy?.newMoon||(syzygy?.type==="Новолуние"?syzygy:null);
   if(newMoon&&Number.isFinite(newMoon.longitude)){
    const places=[primary.lon,newMoon.longitude,chart.ASC];
    const candidates=lillyRulerCandidates(chart,places,true);
    candidates.forEach(x=>trace.push({candidate:"Управитель трёх дневных мест",planet:x.planet.k,fortitudeCount:x.fortitudeCount,score:x.score,house:x.house,eligible:x.aphetic,
     reason:x.aphetic&&x.fortitudeCount>=3?"Не менее трёх существенных достоинств в трёх местах; планета в апетическом доме.":!x.aphetic?"Планета не в апетическом доме.":"Недостаточно трёх свидетельств существенного достоинства."}));
    const chosen=candidates.find(x=>x.aphetic&&x.fortitudeCount>=3);
    if(chosen)return{status:"candidate",method:"William Lilly · дневной резервный способ, три места",kind:"Управитель места Солнца, новолуния и Асцендента",planet:{...chosen.planet,house:chosen.house},house:chosen.house,witnesses:witnessesFor(chart,{...chosen.planet,house:chosen.house},true,getOrb),trace};
   }else trace.push({candidate:"Предшествующее новолуние",eligible:false,reason:"Не передано отдельное предшествующее новолуние; резервный дневной расчёт не подменяется последним полнолунием."});
  }else{
   const opposition=syzygy?.type==="Полнолуние"?lillyOppositionLuminary(chart,syzygy):null;
   if(opposition){
    const places=[secondary.lon,opposition.longitude,life.fortune];
    const candidates=lillyRulerCandidates(chart,places,false);
    candidates.forEach(x=>trace.push({candidate:"Управитель трёх ночных мест",planet:x.planet.k,fortitudeCount:x.fortitudeCount,score:x.score,house:x.house,eligible:x.aphetic,
     reason:x.aphetic&&x.fortitudeCount>=3?"Не менее трёх существенных достоинств в трёх местах; планета в апетическом доме.":!x.aphetic?"Планета не в апетическом доме.":"Недостаточно трёх свидетельств существенного достоинства."}));
    const chosen=candidates.find(x=>x.aphetic&&x.fortitudeCount>=3);
    if(chosen)return{status:"candidate",method:"William Lilly · ночной резервный способ, три места",kind:"Управитель места Луны, предшествующей оппозиции и Фортуны",planet:{...chosen.planet,house:chosen.house},house:chosen.house,witnesses:witnessesFor(chart,{...chosen.planet,house:chosen.house},false,getOrb),trace,opposition};
    trace.push({candidate:"Луна/Солнце при предшествующей оппозиции",selected:opposition.selected,sunAltitude:opposition.sunAltitude,moonAltitude:opposition.moonAltitude,eligible:true,reason:"Точка светила над горизонтом определена по местному звёздному времени на момент оппозиции."});
   }else trace.push({candidate:"Предшествующая оппозиция",eligible:false,reason:"Для ночного резервного способа нужна предшествующая оппозиция с расчётным положением светила над горизонтом."});
  }
  if(!day&&syzygy?.type==="Полнолуние"){
   const fortune={k:"FORTUNE",n:"Жребий Фортуны",lon:life.fortune,house:hylegHouseOf(life.fortune,chart.houses)};
   if(lillyAphetic(fortune,chart)){
    trace.push({candidate:"Жребий Фортуны",house:fortune.house,eligible:true,reason:"Ночной резерв по Лилли после предшествующей оппозиции."});
    return{status:"candidate",method:"William Lilly · Christian Astrology, Book III, ch. CIV",kind:"Жребий Фортуны (ночной резерв)",planet:fortune,house:fortune.house,witnesses:[],trace};
   }
  }
  const asc={k:"ASC",n:"Асцендент",lon:chart.ASC,house:1};
  trace.push({candidate:"Асцендент",house:1,eligible:true,reason:"Резервный Хилег по последовательности Лилли при отсутствии подходящего управителя."});
  return{status:"candidate",method:"William Lilly · Christian Astrology, Book III, ch. CIV",kind:"Асцендент (резервный)",planet:asc,house:1,witnesses:[],trace};
 }
 function calculateLillyAlcocoden(chart,hyleg,life,getOrb){
  if(!hyleg||hyleg.status!=="candidate")return{status:"none",reason:"Нет Хилега по профилю Лилли."};
  const point=hyleg.planet,day=life?.day,candidates=[];
  const luminary=["SUN","MOON"].includes(point.k),signRulerIndex=SIGN_RULER[Math.floor(wrap(point.lon)/30)];
  let luminaryHasSpecialDignity=false;
  if(luminary){
   const index=PLANET_KEYS.indexOf(point.k);
   const ownDignity=dignityRulers(point.lon,!!day).find(r=>r.index===index&&
    (r.kinds.includes("обитель")||r.kinds.includes("экзальтация")||r.term));
   luminaryHasSpecialDignity=!!ownDignity;
   if(ownDignity){
    const body=planet(chart,point.k);
    if(body)candidates.push({planet:body,score:ownDignity.score,rank:ownDignity.rank,
     kind:"Само светило: "+ownDignity.kind,aspect:null,
     house:hylegHouseOf(body.lon,chart.houses),selfRuler:true});
   }
  }
  if(luminary&&!luminaryHasSpecialDignity){
   // Lilly's special rule: when the Hyleg is a luminary outside its own
   // domicile, exaltation and proper term, its sign ruler is the Alcocoden.
   const body=chart.pos.find(p=>p.k===PLANET_KEYS[signRulerIndex]);
   if(body)candidates.push({planet:body,score:5,rank:5,
    kind:"Управитель знака Хилега (специальное правило Лилли)",aspect:aspectBetween(point,body,getOrb),
    house:hylegHouseOf(body.lon,chart.houses),selfRuler:false,signRuler:true,specialLuminarySignRuler:true});
  }else{
   const rulers=dignityRulers(point.lon,!!day);
   for(const r of rulers){
    const body=chart.pos.find(p=>PLANET_KEYS[r.index]===p.k);
    if(!body||body.k===point.k)continue;
    const aspect=aspectBetween(point,body,getOrb);
    candidates.push({planet:body,score:r.score||r.rank,rank:r.rank,kind:r.kind,aspect,house:hylegHouseOf(body.lon,chart.houses),selfRuler:false,
     signRuler:r.index===signRulerIndex});
   }
   if(!candidates.some(x=>x.planet.k===PLANET_KEYS[signRulerIndex])){
    const body=chart.pos.find(p=>p.k===PLANET_KEYS[signRulerIndex]);
    if(body)candidates.push({planet:body,score:5,rank:5,kind:"Управитель знака Хилега (правило Лилли)",aspect:aspectBetween(point,body,getOrb),house:hylegHouseOf(body.lon,chart.houses),selfRuler:false,signRuler:true});
   }
  }
  // Lilly's definition requires essential dignity at the Hyleg and an aspect
  // to its place. A dignified luminary may itself serve as Alcocoden under
  // the explicit special rule. If no planet witnesses the Hyleg, retain the
  // strongest dignity only as a clearly marked fallback, not as Alcocoden.
  const aspecting=candidates.filter(x=>!!x.aspect);
  const eligible=candidates.filter(x=>!!x.selfRuler||!!x.aspect);
  const selectionPool=[...(eligible.length?eligible:candidates)];
  selectionPool.sort((a,b)=>b.score-a.score||b.rank-a.rank||
   (day?Number(!!b.planet.east)-Number(!!a.planet.east):0)||
   Number([1,4,7,10].includes(b.house))-Number([1,4,7,10].includes(a.house)));
  const chosen=selectionPool[0];
  if(!chosen)return{status:"none",reason:"Не найден управитель знака или планета с существенным достоинством в градусе Хилега.",candidates};
  const selectionMode=chosen.selfRuler?"self-dignity":chosen.aspect?"witnessed":"fallback-no-witness";
  const witnessed=!!chosen.selfRuler||!!chosen.aspect;
  const selectionNote=chosen.selfRuler?
   "Хилег-светило одновременно принято за Алькокоден по собственному достоинству (обитель, экзальтация или терм).":
   witnessed?"Выбран среди планет, аспектирующих Хилег, по существенным достоинствам.":
    "Алькокоден по правилу не найден: ни одна планета с существенным достоинством не аспектирует Хилег; сильнейшая планета показана только как резервный ориентир.";
  const table=YEARS[chosen.planet.k],assessment=yearAssessment(chart,chosen.planet,chosen.house,!!day,getOrb);
  const maleficAffliction=chart.pos.some(other=>["MARS","SAT"].includes(other.k)&&other.k!==chosen.planet.k&&
   aspectBetween(chosen.planet,other,getOrb)&&[0,90,180].includes(aspectBetween(chosen.planet,other,getOrb).deg));
  const strong=assessment.angular&&assessment.dignity>=3&&!assessment.detriment&&!assessment.fall&&
   !assessment.combust&&!assessment.underBeams&&assessment.direct&&!maleficAffliction;
  const weak=assessment.cadent||assessment.detriment||assessment.fall||assessment.combust;
  const yearClass=strong?"greater":weak?"minor":"middle";
  const yearClassNote="Класс лет предварительный: Лилли связывает большие годы с угловым, сильным и благоприятным Алькокоденом (особенно в I или X доме), но не задаёт в главе CIV числового порога для автоматического разделения всех трёх классов. Программа показывает качественную оценку по перечисленным признакам, а не дословное правило автора.";
  return{status:"calculated",method:"William Lilly · Christian Astrology, Book III, ch. CIV",planet:chosen.planet,chosen,candidates,
   selectionMode,witnessed,selectionNote,yearClass,yearClassBasis:"provisional-qualitative",yearClassNote,baseYears:table[yearClass],years:table[yearClass],yearTable:{...table},house:chosen.house,
   strength:{...assessment,strong,weak,maleficAffliction},scale:"years",modifiers:[],
   reliableForDisplay:selectionMode!=="fallback-no-witness"&&reliableSymbolicYearValue(table[yearClass]),
   reliabilityNote:selectionMode==="fallback-no-witness"?"Алькокоден по правилу не найден; планета показана только как резервный ориентир.":(reliableSymbolicYearValue(table[yearClass])?"Табличное значение — исторический символический ориентир; класс лет является предварительной качественной оценкой.":"Значение вне диапазона 0–120; результат метода ненадёжен."),
   note:yearClassNote+" Аспектные поправки не применяются без надёжно установленного масштаба."};
 }
 function calculateLillyLifeAnalysis(chart,syzygy,getOrb){
  const life=calculateLifeContext(chart,syzygy),hyleg=calculateLillyHyleg(chart,life,getOrb),alcocoden=calculateLillyAlcocoden(chart,hyleg,life||{},getOrb);
  return{method:"Lilly",life,hyleg,alcocoden};
 }
 const BIRUNI_ANGLE_ORB=25;
 function biruniAphetic(point,chart){
  const house=point.house||hylegHouseOf(point.lon,chart.houses);
  const dsc=Number.isFinite(chart.DSC)?chart.DSC:chart.houses?.[6];
  // §522's note says "near" the East/West angles but gives no degree limit.
  // Retain 25° as a provisional traditional convention, never as a quoted
  // or numerically specified rule of al-Biruni.
  return [9,10,11].includes(house)||distance(point.lon,chart.ASC)<=BIRUNI_ANGLE_ORB||
   (Number.isFinite(dsc)&&distance(point.lon,dsc)<=BIRUNI_ANGLE_ORB);
 }
 
 function calculatePlanetaryHour(chart){
  if(!chart||!Number.isFinite(chart.jd)||!Number.isFinite(chart.lat)||chart.lat< -90||chart.lat>90||!Number.isFinite(chart.lon)||chart.lon< -180||chart.lon>180||typeof chart.timeZone!=="string"||!chart.timeZone)return{status:"incomplete",reason:"Нужны корректный момент рождения, широта от −90° до 90°, долгота от −180° до 180° и часовой пояс IANA."};
  let parts;
  try{
   parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:chart.timeZone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date((chart.jd-2440587.5)*86400000)).filter(x=>x.type!=="literal").map(x=>[x.type,Number(x.value)]));
  }catch(e){return{status:"incomplete",reason:"Некорректный часовой пояс IANA."};}
  const dateParts=(y,m,d)=>({y,m,d});
  const solarEvents=({y,m,d})=>{
   const dateUTC=Date.UTC(y,m-1,d),dayOfYear=Math.floor((dateUTC-Date.UTC(y,0,0))/86400000);
   const gamma=2*Math.PI/365*(dayOfYear-1);
   const eq=229.18*(0.000075+0.001868*Math.cos(gamma)-0.032077*Math.sin(gamma)-0.014615*Math.cos(2*gamma)-0.040849*Math.sin(2*gamma));
   const decl=0.006918-0.399912*Math.cos(gamma)+0.070257*Math.sin(gamma)-0.006758*Math.cos(2*gamma)+0.000907*Math.sin(2*gamma)-0.002697*Math.cos(3*gamma)+0.00148*Math.sin(3*gamma);
   const lat=rad(chart.lat),cosH=(Math.cos(rad(90.833))/(Math.cos(lat)*Math.cos(decl)))-Math.tan(lat)*Math.tan(decl);
   if(!Number.isFinite(cosH)||cosH < -1||cosH > 1)return null;
   const ha=deg(Math.acos(clampUnit(cosH))),noon=720-4*chart.lon-eq;
   const midnightJD=2440587.5+dateUTC/86400000;
   return{sunrise:midnightJD+(noon-4*ha)/1440,sunset:midnightJD+(noon+4*ha)/1440};
  };
  const date=dateParts(parts.year,parts.month,parts.day),events=solarEvents(date);
  if(!events)return{status:"unavailable",reason:"Для этой даты и широты восход/заход не определяются обычным способом."};
  const shiftDate=(value,delta)=>{
   const d=new Date(Date.UTC(value.y,value.m-1,value.d+delta));
   return{y:d.getUTCFullYear(),m:d.getUTCMonth()+1,d:d.getUTCDate()};
  };
  const previous=solarEvents(shiftDate(date,-1)),next=solarEvents(shiftDate(date,1));
  if(!previous||!next)return{status:"unavailable",reason:"Не удалось определить соседний восход или заход Солнца."};
  const birth=chart.jd,sunrise=events.sunrise,sunset=events.sunset;
  let segment,indexInSegment,start,end,weekdayIndex;
  if(birth>=sunrise&&birth<sunset){
   segment="day";indexInSegment=Math.min(11,Math.floor((birth-sunrise)/(sunset-sunrise)*12));
   start=sunrise+indexInSegment*(sunset-sunrise)/12;end=start+(sunset-sunrise)/12;
   weekdayIndex=new Date(Date.UTC(date.y,date.m-1,date.d)).getUTCDay();
  }else{
   const a=birth<sunrise?previous.sunset:sunset,b=birth<sunrise?sunrise:next.sunrise;
   if(!(birth>=a&&birth<b))return{status:"unavailable",reason:"Момент рождения не попал в рассчитанный интервал местных суток."};
   indexInSegment=Math.min(11,Math.floor((birth-a)/(b-a)*12));
   start=a+indexInSegment*(b-a)/12;end=start+(b-a)/12;
   segment="night";
   const localDay=new Date(Date.UTC(date.y,date.m-1,date.d)).getUTCDay();
   weekdayIndex=birth<sunrise?(localDay+6)%7:localDay;
  }
  const sequence=["SAT","JUP","MARS","SUN","VEN","MERC","MOON"],weekdayLord=["SUN","MOON","MARS","MERC","JUP","VEN","SAT"][weekdayIndex],startIndex=sequence.indexOf(weekdayLord);
  const ordinal=(segment==="night"?12:0)+indexInSegment,key=sequence[(startIndex+ordinal)%7];
  return{status:"calculated",planet:key,weekdayLord,weekdayIndex,segment,hourNumber:indexInSegment+1,planetaryHourNumber:ordinal+1,startJD:start,endJD:end,sunriseJD:sunrise,sunsetJD:sunset,previousSunsetJD:previous.sunset,nextSunriseJD:next.sunrise,timeZone:chart.timeZone,method:"12 неравных дневных и 12 ночных часов; восход/заход рассчитаны для соседних местных дат, часовой пояс используется для календарного дня рождения."};
 }
 function assessBiruniKadhkhudaStrength(chart,body,getOrb,day){
  const house=hylegHouseOf(body.lon,chart.houses);
  const angular=[1,4,7,10].includes(house),succedent=[2,5,8,11].includes(house),cadent=[3,6,9,12].includes(house);
  const sun=planet(chart,"SUN"),moon=planet(chart,"MOON");
  const solarDistance=sun?distance(body.lon,sun.lon):null;
  const solarElongation=sun?signed(body.lon-sun.lon):null;
  const combust=solarDistance!==null&&solarDistance<=8.5;
  const underBeams=solarDistance!==null&&solarDistance<=15;
  const superior=["MARS","JUP","SAT"].includes(body.k);
  const oriental=solarElongation!==null&&solarElongation<0;
  const orientationFavorable=solarElongation===null?null:(superior?oriental:!oriental);
  const speedBefore=Number.isFinite(body.spdBefore)?body.spdBefore:null;
  const speedAfter=Number.isFinite(body.spdAfter)?body.spdAfter:null;
  const speedIncreasing=speedBefore!==null&&speedAfter!==null?Math.abs(speedAfter)>Math.abs(speedBefore):null;
  const latitude=Number.isFinite(body.lat)?body.lat:null;
  const latitudeBefore=Number.isFinite(body.latBefore)?body.latBefore:null;
  const latitudeAfter=Number.isFinite(body.latAfter)?body.latAfter:null;
  const northLatitudeIncreasing=latitude!==null&&latitude>0&&latitudeBefore!==null&&latitudeAfter!==null?latitudeAfter>latitudeBefore:null;
  // §512 distinguishes increasing north latitude (favourable) from decreasing
  // south latitude (unfavourable). A northward change is not automatically
  // adverse merely because north latitude did not increase.
  const southLatitudeDecreasing=latitude!==null&&latitude<0&&latitudeBefore!==null&&latitudeAfter!==null?latitudeAfter>latitudeBefore:null;
  const aboveHorizon=house>=7;
  const diurnalNature=["SUN","MERC","JUP","SAT"].includes(body.k);
  const masculinePlanet=["SUN","MERC","MARS","JUP","SAT"].includes(body.k);
  const inHalb=diurnalNature?(day?aboveHorizon:!aboveHorizon):(day?!aboveHorizon:aboveHorizon);
  const inHayz=inHalb&&(isMasculine(body.lon)===masculinePlanet);
  const condition=signCondition(body),dignityProfile=biruniDignityProfile(body.lon,PLANET_KEYS.indexOf(body.k),day);
  const sunAspect=sun&&body.k!=="SUN"?aspectBetween(body,sun,getOrb):null;
  const moonAspect=moon&&body.k!=="MOON"?aspectBetween(body,moon,getOrb):null;
  // §512 distinguishes hard luminary contacts without reception from contacts
  // where reception is present. Keep the receiving direction explicit:
  // the luminary receives the Kadhkhuda if the latter occupies its dignity.
  const luminaryContacts=[{key:"SUN",point:sun,aspect:sunAspect},{key:"MOON",point:moon,aspect:moonAspect}]
   .filter(x=>x.point&&x.aspect).map(x=>{
    const receptionByLuminary=dignityPointsAt(body.lon,PLANET_KEYS.indexOf(x.key),day)>0;
    const hard=[0,90,180].includes(x.aspect.deg);
    return{planet:x.key,aspect:x.aspect.deg,orb:x.aspect.orb,receptionByLuminary,
     classification:hard&&!receptionByLuminary?"неблагоприятный контакт без рецепции":
      hard&&receptionByLuminary?"жёсткий контакт с рецепцией; итог не автоматический":
      "мягкий контакт; благоприятность светила отдельно не установлена"};
   });
  const beneficContacts=[],beneficReceptions=[],maleficContacts=[];
  for(const other of chart.pos){
   if(!other||other.k===body.k)continue;
   const aspect=aspectBetween(body,other,getOrb);
   if(["VEN","JUP"].includes(other.k)){
    if(aspect)beneficContacts.push({planet:other.k,aspect:aspect.deg,orb:aspect.orb});
    // §522 allows a fortune in reception as well as a friendly aspect.
    // The benefic receives the Kadhkhuda when it occupies a dignity of the Kadhkhuda.
    if(dignityPointsAt(other.lon,PLANET_KEYS.indexOf(body.k),day)>0){
     beneficReceptions.push({planet:other.k,aspect:aspect?.deg??null,orb:aspect?.orb??null,receptionApplicationVerified:false});
    }
   }
   if(!aspect)continue;
   if(["MARS","SAT"].includes(other.k)){
    const relationEvidence=["abul-qasim","hindu","domicile"].map(system=>biruni447Relation(chart,body.k,other.k,system));
    const relationshipHostility=relationEvidence.some(item=>["вражда","взаимный вред","вред со стороны первой планеты"].includes(item.relation));
    const inimical=[90,180].includes(aspect.deg)||(aspect.deg===0&&relationshipHostility);
    if(inimical)maleficContacts.push({planet:other.k,aspect:aspect.deg,orb:aspect.orb,relationshipHostility});
   }
  }
  const positive=[],negative=[],notAssessed=[];
  if(!body.rx)positive.push("прямое движение");else negative.push("ретроградность");
  if(solarDistance!==null&&!underBeams)positive.push("вне лучей Солнца");
  if(combust)negative.push("сожжение");else if(underBeams)negative.push("под лучами Солнца");
  if(angular)positive.push("угловой дом");else if(succedent)positive.push("последующий дом");else if(cadent)negative.push("падающий дом");
  if(dignityProfile.dignityCount>0)positive.push("существенное достоинство: "+dignityProfile.dignities.join(", "));
  if(condition.detriment||condition.fall)negative.push(condition.condition);
  if(orientationFavorable===true)positive.push(superior?"восточное положение высшей планеты":"западное положение низшей планеты");
  else if(orientationFavorable===false)negative.push(superior?"западное положение высшей планеты":"восточное положение низшей планеты");
  if(speedIncreasing===true)positive.push("скорость движения возрастает");
  else if(speedIncreasing===false)negative.push("скорость движения уменьшается");
  if(northLatitudeIncreasing===true)positive.push("северная широта увеличивается");
  if(southLatitudeDecreasing===true)negative.push("южная широта уменьшается по величине");
  if(inHayz)positive.push("планета находится в своём хайзе");
  else notAssessed.push("противный хайз: отсутствие собственного хайза само по себе не доказывает противный хайз");
  if(beneficContacts.length)positive.push("аспектные связи с благоприятными планетами");
  if(beneficReceptions.length)positive.push("рецепция Кадхкуды благоприятными планетами");
  if(maleficContacts.length)negative.push("аспектные связи с неблагоприятными планетами");
  if(luminaryContacts.some(x=>[0,90,180].includes(x.aspect)&&!x.receptionByLuminary))
   negative.push("соединение/жёсткий аспект со светилом без рецепции");
  if(luminaryContacts.some(x=>x.receptionByLuminary))
   notAssessed.push("рецепция светила подтверждена по достоинству; смягчение аспекта не переводится автоматически в положительный показатель");
  if(luminaryContacts.some(x=>[60,120].includes(x.aspect)))
   notAssessed.push("мягкий аспект к светилу найден, но его благоприятное состояние не подтверждено");
  if(!Number.isFinite(body.spd)||speedIncreasing===null)notAssessed.push("скорость и её увеличение");
  notAssessed.push("быстрота относительно средней скорости планеты");
  if(orientationFavorable===null)notAssessed.push("ориентальность/западность с учётом типа планеты");
  if(latitude===null||latitudeBefore===null||latitudeAfter===null)notAssessed.push("широта и её изменение");
  notAssessed.push("связи с неподвижными звёздами","положение относительно других планет по орбите","радости и полная система хайза по §§496, 498");
  return{
   source:"Al-Biruni · §512; supporting context §§486, 496, 498–499",
   house,houseType:angular?"угловой":succedent?"последующий":"падающий",
   direct:!body.rx,solarDistance,solarElongation,combust,underBeams,dignities:dignityProfile.dignities,dignityCount:dignityProfile.dignityCount,
   speed:Number.isFinite(body.spd)?body.spd:null,speedBefore,speedAfter,speedIncreasing,
   orientation:orientationFavorable===null?null:orientationFavorable?"благоприятная":"неблагоприятная",
   oriental,superior,latitude,latitudeBefore,latitudeAfter,northLatitudeIncreasing,southLatitudeDecreasing,aboveHorizon,inHalb,inHayz,
   zodiacalCondition:condition.condition,
   sunAspect:sunAspect?{degree:sunAspect.deg,orb:sunAspect.orb}:null,
   moonAspect:moonAspect?{degree:moonAspect.deg,orb:moonAspect.orb}:null,
   luminaryContacts,beneficContacts,beneficReceptions,maleficContacts,positive,negative,notAssessed,
   thresholdNote:"Пороги сожжения 8,5° и нахождения под лучами 15° — рабочие астрологические критерии программы; они не представлены здесь как точные пороги, установленные самим §512 Аль-Бируни.",
   interpretation:"Проверяемые показатели вычисляются отдельно; §512 не задаёт числовых весов или точных порогов, автоматически переводящих табличное число в годы, месяцы, дни или часы."
  };
 }
 function biruniRelationshipAudit(chart,kadhkhuda,getOrb){
  if(!chart||!Array.isArray(chart.pos)||!kadhkhuda||!PLANET_KEYS.includes(kadhkhuda.k))return[];
  return chart.pos.filter(other=>other&&Number.isFinite(other.lon)&&PLANET_KEYS.includes(other.k)&&other.k!==kadhkhuda.k).map(other=>{
   const aspect=aspectBetween(kadhkhuda,other,getOrb);
   return{planet:other,aspect:aspect?{degree:aspect.deg,orb:aspect.orb}:null,
    systems:["abul-qasim","hindu","domicile"].map(system=>biruni447Relation(chart,kadhkhuda.k,other.k,system)),
    automaticJudgement:false};
  });
 }
 function calculateBiruniLifeAnalysis(chart,syzygy,getOrb){
  const life=calculateLifeContext(chart,syzygy);
  if(!life)return{method:"Biruni",status:"incomplete",reason:"Недостаточно данных карты."};
  const day=life.day,trace=[],candidates=[];
  const suppliedTimeLord=chart.timeLord;
  const timeLord=suppliedTimeLord?(typeof suppliedTimeLord==="string"?suppliedTimeLord:(suppliedTimeLord.k||suppliedTimeLord.planet)):calculatePlanetaryHour(chart);
  const timeLordKey=typeof timeLord==="string"?timeLord:timeLord?.planet;
  const timeLordBody=planet(chart,timeLordKey);
  if(timeLordBody){candidates.push({kind:"Владыка планетарного часа",point:{k:timeLordBody.k,n:timeLordBody.n||PLANET_NAMES[timeLordBody.k],lon:timeLordBody.lon},planetaryHour:typeof timeLord==="object"?timeLord:null});if(typeof timeLord==="object")trace.push({candidate:"Планетарный час",accepted:true,reason:timeLord.segment==="day"?"Дневной час №"+timeLord.hourNumber:"Ночной час №"+timeLord.hourNumber,planet:timeLord.planet,weekdayLord:timeLord.weekdayLord,startJD:timeLord.startJD,endJD:timeLord.endJD,method:timeLord.method});}
  else trace.push({candidate:"Владыка времени (планетарного часа)",accepted:false,reason:timeLord?.reason||"Планетарный час не рассчитан; кандидат не подменяется управителем дня."});
  const opposite=day?planet(chart,"MOON"):planet(chart,"SUN");
  if(opposite)candidates.push({kind:day?"Луна (дневная карта)":"Солнце (ночная карта)",point:{k:opposite.k,n:opposite.n||PLANET_NAMES[opposite.k],lon:opposite.lon}});
  candidates.push({kind:"Асцендент",point:{k:"ASC",n:"Асцендент",lon:chart.ASC}});
  candidates.push({kind:"Жребий Фортуны",point:{k:"FORTUNE",n:"Жребий Фортуны",lon:life.fortune}});
  if(life.syzygy&&Number.isFinite(life.syzygy.longitude)){
   if(life.syzygy.type==="Полнолуние"){
    const opposition=lillyOppositionLuminary(chart,life.syzygy);
    if(opposition)candidates.push({kind:"Предшествующая оппозиция · светило над горизонтом",point:{k:"SYZYGY",n:"Предшествующая оппозиция",lon:opposition.longitude},opposition});
    else trace.push({candidate:"Предшествующая оппозиция",accepted:false,reason:"Невозможно определить, какое светило было над горизонтом в момент оппозиции; точка не подменяется долготой Солнца."});
   }else candidates.push({kind:"Предшествующее новолуние",point:{k:"SYZYGY",n:"Предшествующее новолуние",lon:life.syzygy.longitude}});
  }
  let hyleg=null;
  for(const item of candidates){
   const p={...item.point,house:hylegHouseOf(item.point.lon,chart.houses)};
   const aphetic=biruniAphetic(p,chart);
   const witnesses=aphetic?witnessesFor(chart,p,day,getOrb):[];
   const accepted=aphetic&&witnesses.length>0;
   const record={candidate:item.kind,longitude:p.lon,house:p.house,aphetic,witnesses,accepted,
    reason:!aphetic?"Точка вне допустимых апетических мест.":accepted?
     "Апетическое место и найден аспектирующий управитель существенного достоинства (условие Кадхкуды).":
     "Апетическое место есть, но нет планеты с существенным достоинством, аспектирующей эту точку."};
   if(item.opposition)record.opposition=item.opposition;
   trace.push(record);
   if(record.accepted){hyleg={status:"candidate",method:"Al-Biruni · Kitāb al-Tafhīm §522",kind:item.kind,planet:p,house:p.house,witnesses};break;}
  }
  if(!hyleg){
   const fortunes=chart.pos.filter(p=>p&&["VEN","JUP"].includes(p.k)&&Number.isFinite(p.lon)).map(body=>{
    const house=hylegHouseOf(body.lon,chart.houses),angular=[1,4,7,10].includes(house),succedent=[2,5,8,11].includes(house);
    const yearClass=angular?"greater":succedent?"middle":"minor";
    return{planet:body,house,yearClass,baseValue:BIRUNI_YEARS[body.k][yearClass],unit:"масштаб не определён",dignityScore:essentialDignityScore(body,day)};
   });
   return{method:"Biruni",status:"no-hyleg",life,
    hyleg:{status:"none",trace,reason:"Не найден допустимый Хилег среди доступных кандидатов. Планетарный час требует отдельного расчёта."},
    alcocoden:{status:"fallback",method:"Al-Biruni · Kitāb al-Tafhīm §522",reason:"Бируни предписывает при отсутствии Хилега оценивать числа присутствующих благоприятных планет.",fortunes},
    trace};
  }
  const alcCandidates=[];
  for(const body of chart.pos){
   if(!body||!Number.isFinite(body.lon)||body.k===hyleg.planet.k)continue;
   const index=PLANET_KEYS.indexOf(body.k);
   if(index<0)continue;
   const dignity=biruniDignityProfile(hyleg.planet.lon,index,day);
   if(dignity.dignityCount===0)continue;
   const aspect=aspectBetween(hyleg.planet,body,getOrb);if(!aspect)continue;
   alcCandidates.push({planet:body,...dignity,dignity:"Существенные достоинства в градусе Хилега",aspect,house:hylegHouseOf(body.lon,chart.houses)});
  }
  // §522 supplies no numerical point weights: compare visible testimonies
  // and their traditional dignity order, not a weighted 5–4–3–2–1 sum.
  alcCandidates.sort((a,b)=>b.dignityCount-a.dignityCount||b.strongestDignityRank-a.strongestDignityRank);
  const chosen=alcCandidates[0];
  if(!chosen)return{method:"Biruni",status:"no-alcocoden",life,hyleg:{...hyleg,trace},alcocoden:{status:"none",candidates:[]},trace};
  const table=BIRUNI_YEARS[chosen.planet.k],angular=[1,4,7,10].includes(chosen.house),succedent=[2,5,8,11].includes(chosen.house);
  const yearClass=angular?"greater":succedent?"middle":"minor";
  const friendly=[],inimical=[];
  const relationshipAudit=biruniRelationshipAudit(chart,chosen.planet,getOrb);
  const kadhkhudaIndex=PLANET_KEYS.indexOf(chosen.planet.k);
  for(const other of chart.pos){
   if(!other||other.k===chosen.planet.k)continue;
   const aspect=aspectBetween(chosen.planet,other,getOrb);
   const relationEvidence=relationshipAudit.find(item=>item.planet.k===other.k)?.systems||[];
   const benefic=["VEN","JUP"].includes(other.k),malefic=["MARS","SAT"].includes(other.k);
   // §507: reception is directional. The receiving Kadhkhuda must own a
   // dignity at the benefic's position; application cannot be proven from
   // longitude alone, so this is recorded only as a reception candidate.
   const receptionByDignity=benefic&&dignityPointsAt(other.lon,kadhkhudaIndex,day)>0;
   const friendlyAspectCandidate=!!aspect&&[60,120].includes(aspect.deg);
   const relationshipHostility=relationEvidence.some(item=>["вражда","взаимный вред","вред со стороны первой планеты"].includes(item.relation));
   // Square/opposition are the hostile configurations described in §374.
   // Conjunction is not automatically hostile; it needs separate §447 evidence.
   const inimicalAspectCandidate=!!aspect&&([90,180].includes(aspect.deg)||(aspect.deg===0&&relationshipHostility));
   if(benefic&&(friendlyAspectCandidate||receptionByDignity))friendly.push({
    planet:other,aspect:aspect?.deg??null,orb:aspect?.orb??null,
    reception:receptionByDignity,receptionApplicationVerified:false,
    relationshipStatus:"аспект/рецепция — только кандидат; итоговая дружба зависит от выбранной системы §447",
    relationEvidence,operation:"не применено: единица времени не определена"
   });
   if(malefic&&inimicalAspectCandidate)inimical.push({
    planet:other,aspect:aspect.deg,orb:aspect.orb,
    relationshipStatus:"тип аспекта сам по себе не доказывает вражду; проверены отдельные системы §447",
    relationEvidence,operation:"не применено: единица времени не определена"
   });
  }
  const numberClassLabel={minor:"малое",middle:"среднее",greater:"большое"}[yearClass];
  const kadhkhudaHouseType=angular?"угловой":succedent?"последующий":"падающий";
  const scaleNote="§522 связывает единицу времени с силой или слабостью Кадхкуды, а §394 предупреждает, что табличные числа не следует автоматически читать как годы. В тексте нет воспроизводимого числового порога для выбора между годами, месяцами, неделями, днями и часами; единица не назначается.";
  const strengthAssessment=assessBiruniKadhkhudaStrength(chart,chosen.planet,getOrb,day);
  const alcocoden={status:"calculated",method:"Al-Biruni · Kitāb al-Tafhīm §522",planet:chosen.planet,chosen,candidates:alcCandidates,yearClass,numberClassLabel,kadhkhudaHouse:chosen.house,kadhkhudaHouseType,baseValue:table[yearClass],tableNumber:table[yearClass],unit:null,scaleStatus:"undetermined",scaleNote,yearTable:{...table},friendly,inimical,relationshipAudit,strengthAssessment,
   selectionBasis:"Число различных достоинств в градусе Хилега; при равенстве — старшая категория достоинства. Числовые веса и орб не используются как неподтверждённые правила выбора.",
   note:"Кадхкуда выбран среди планет, аспектирующих Хилег, по числу свидетельств существенного достоинства (обитель, экзальтация, триплицитет, терм, лицо); при равенстве учитывается старшая категория достоинства. Это прозрачное качественное сравнение, а не историческая сумма баллов: §522 не задаёт весов. Угловой/последующий/падающий дом задаёт большое/среднее/малое табличное число. §512 требует учитывать совокупность достоинств и слабостей; факторы показаны раздельно, без выдуманного балла или порога единицы времени."};
  return{method:"Biruni",status:"calculated",life,hyleg:{...hyleg,trace},alcocoden,trace};
 }
 function calculateLifeAnalysis(chart,syzygy,getOrb){
  let profileSyzygy=syzygy||null;
  if(profileSyzygy?.type==="Полнолуние"){
   // Al-Qabisi IV.3 explains the degree of the prevention by the luminary above
   // the earth (following Ptolemy); do not silently keep the Sun's longitude.
   const opposition=lillyOppositionLuminary(chart,profileSyzygy);
   profileSyzygy=opposition?.aboveHorizon?{...profileSyzygy,longitude:opposition.longitude,
    selectedLuminary:opposition.selected,
    selectionNote:"Для предшествующего полнолуния взята долгота светила над горизонтом согласно правилу аль-Кабиси IV.3 (со ссылкой на Птолемея)."}:
    {...profileSyzygy,longitude:NaN,selectedLuminary:null,
     selectionNote:"Степень предшествующего полнолуния не использована: по данным карты нельзя надёжно определить светило над горизонтом."};
  }
  const life=calculateLifeContext(chart,profileSyzygy);
  const hyleg=calculateHyleg(chart,life,getOrb);
  if(life?.syzygy?.selectionNote)hyleg.syzygySelection=life.syzygy.selectionNote;
  const alcocoden=calculateAlcocoden(chart,hyleg,life,getOrb);
  const anareta=calculateZodiacalAnaretaDirections(chart,hyleg);
  const ptolemaicHyleg=calculatePtolemaicHyleg(chart,syzygy||null);
  const ptolemaicDirections=ptolemaicHyleg.status==="candidate"?calculatePtolemaicPrimaryDirections(chart,ptolemaicHyleg):{status:"incomplete",reason:"Пророгатор по правилам Птолемея не определён.",contacts:[]};
  return{life,hyleg,alcocoden,anareta,ptolemy:{hyleg:ptolemaicHyleg,primaryDirections:ptolemaicDirections}};
 }
 const api={PLANET_NAMES,SIGN_RULER,EXALTATION_RULER,TRIPLICITY,EGYPTIAN_BOUNDS,CHALDEAN_FACES,YEARS,BIRUNI_YEARS,reliableSymbolicYearValue,
  houseOf,hylegHouseOf,biruniAphetic,calculatePlanetaryHour,termRuler,faceRuler,dignityRulers,essentialDignityScore,dignityCountAt,calculateLifeContext,calculateLotOfDeath,calculateHyleg,calculatePtolemaicHyleg,ptolemaicProrogativePlaces,ptolemaicPlaceForLongitude,calculateAlcocoden,
  calculateZodiacalAnaretaDirections,classifyPtolemaicProrogation,classifyPtolemaicZodiacalRelation,ptolemaicContactEligibility,classifyPtolemaicSpecialSignRelation,classifyPtolemaicAnareticAspect,assessPtolemaicProtection,evaluatePtolemaicContact,summarizePtolemaicContacts,calculatePtolemaicPrimaryDirections,calculatePlacidusPrimaryDirections,calculateLifeTimeline,calculateLifePotentialSynthesis,compareTraditionalProfiles,summarizePrimaryDirections,addAgeToBirthDate,findNearestSolarReturnJD,calculateLifeAnalysis,calculateLillyHyleg,calculateLillyAlcocoden,calculateLillyLifeAnalysis,calculateBiruniLifeAnalysis,assessBiruniKadhkhudaStrength,biruni447Relation,biruniRelationshipAudit};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 root.AstroLifeCalculations=api;
})(typeof globalThis!=="undefined"?globalThis:this);
