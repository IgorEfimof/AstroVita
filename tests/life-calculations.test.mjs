import test from "node:test";
import assert from "node:assert/strict";
import life from "../astro-engine/life-calculations.js";

const houses=Array.from({length:12},(_,i)=>i*30);
const body=(k,lon,rx=false)=>({k,lon,rx});
const chart=(pos,ASC=0,hs=houses)=>({pos,ASC,houses,jd:2451545});


test("Biruni §512 strength audit uses natal speed, orientation, latitude trend and hayz when supplied",()=>{
 const ch=chart([
  {...body("SUN",120),spd:0.98},
  {...body("MOON",210),spd:12.5},
  {...body("MERC",70),spd:1.2,spdBefore:1.1,spdAfter:1.3,lat:2,latBefore:1.8,latAfter:2.1},
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),undefined,true);
 assert.equal(result.house,3);
 assert.equal(result.orientation,"неблагоприятная");
 assert.equal(result.speedIncreasing,true);
 assert.equal(result.northLatitudeIncreasing,true);
 assert.equal(result.inHayz,false);
 assert.ok(!result.negative.includes("планета вне своего хайза"));
 assert.ok(result.notAssessed.some(x=>x.includes("противный хайз")));
 assert.ok(result.positive.includes("скорость движения возрастает"));
 assert.ok(result.negative.includes("падающий дом"));
});

test("Egyptian term tables match the published Egyptian sequence at every boundary",()=>{
 const expected=[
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
 assert.deepEqual(life.EGYPTIAN_BOUNDS,expected);
 for(let sign=0;sign<12;sign++){
  for(const [start,ruler] of expected[sign]){
   assert.equal(life.termRuler(sign*30+start+0.001),ruler, "term start "+sign+":"+start);
   if(start>0)assert.notEqual(life.termRuler(sign*30+start-0.001),ruler,"previous term "+sign+":"+start);
  }
 }
});

test("house lookup handles the 360/0 zodiac wrap",()=>{
 const hs=[350,20,50,80,110,140,170,200,230,260,290,320];
 assert.equal(life.houseOf(5,hs),1);
 assert.equal(life.houseOf(25,hs),2);
 assert.equal(life.houseOf(340,hs),12);
});

test("Hyleg house assignment includes the five-degree pre-cusp allowance",()=>{
 const hs=[0,30,60,90,120,150,180,210,240,270,300,330];
 assert.equal(life.hylegHouseOf(356,hs),1);
 assert.equal(life.hylegHouseOf(25,hs),2);
 assert.equal(life.hylegHouseOf(340,hs),12);
});

test("Ptolemy III.10 defines five 30-degree prorogative places from the Ascendant arc",()=>{
 const places=life.ptolemaicProrogativePlaces(0);
 assert.deepEqual(places.map(x=>x.key),["MC","ASC","XI","DSC","IX"]);
 assert.equal(places.find(x=>x.key==="ASC").start,355);
 assert.equal(places.find(x=>x.key==="ASC").end,25);
 assert.equal(life.ptolemaicPlaceForLongitude(0,places).key,"ASC");
 assert.equal(life.ptolemaicPlaceForLongitude(190,places).key,"DSC");
 assert.equal(life.ptolemaicPlaceForLongitude(220,places),null);
});
test("Ptolemy selects the luminary in the strongest prorogative place when both qualify",()=>{
 const ch=chart([body("SUN",190),body("MOON",10),body("MERC",60),body("VEN",80),body("MARS",100),body("JUP",130),body("SAT",160)],0);
 const result=life.calculatePtolemaicHyleg(ch,{type:"Новолуние",longitude:120});
 assert.equal(result.status,"candidate");
 assert.equal(result.planet.k,"MOON");
 assert.equal(result.place,"ASC");
 assert.match(result.selectionRule,/наивысшего авторитета/);
});
test("Ptolemy does not invent a tie-break when both luminaries occupy equal-rank places",()=>{
 const ch=chart([body("SUN",5),body("MOON",15),body("MERC",60),body("VEN",80),body("MARS",100),body("JUP",130),body("SAT",160)],0);
 const result=life.calculatePtolemaicHyleg(ch,{type:"Новолуние",longitude:120});
 assert.equal(result.status,"ambiguous");
 assert.equal(result.tiedLuminaries.length,2);
});
test("Ptolemy assigns the horizon boundaries to their documented prorogation modes",()=>{
 const asc=life.classifyPtolemaicProrogation(-1);
 assert.equal(asc.status,"classified");
 assert.equal(asc.quadrant,"ASC");
 assert.equal(asc.mode,"только пророгация в последующие знаки");
 const dsc=life.classifyPtolemaicProrogation(1);
 assert.equal(dsc.status,"classified");
 assert.equal(dsc.quadrant,"DSC");
 assert.equal(dsc.mode,"пророгация в предшествующие и последующие знаки");
 assert.equal(life.classifyPtolemaicProrogation(0).status,"boundary");
});

test("Ptolemy keeps succeeding-sign projection distinct from leading-sign horimaea",()=>{
 const east=life.classifyPtolemaicProrogation(-0.5);
 const west=life.classifyPtolemaicProrogation(0.5);
 const succeeding=life.classifyPtolemaicZodiacalRelation(10,70);
 const preceding=life.classifyPtolemaicZodiacalRelation(10,310);
 assert.equal(life.ptolemaicContactEligibility(succeeding,east,"прямая").status,"eligible");
 assert.equal(life.ptolemaicContactEligibility(succeeding,east,"обратная").status,"excluded");
 assert.equal(life.ptolemaicContactEligibility(preceding,east,"обратная").status,"excluded");
 assert.equal(life.ptolemaicContactEligibility(succeeding,west,"прямая").status,"eligible");
 assert.equal(life.ptolemaicContactEligibility(preceding,west,"обратная").status,"eligible");
 assert.equal(life.ptolemaicContactEligibility(preceding,west,"прямая").status,"excluded");
});

test("Ptolemy night fallback distinguishes preceding new moon from full moon",()=>{
 const ch=chart([body("SUN",100),body("MOON",105),body("MERC",50),body("VEN",70),body("MARS",145),body("JUP",130),body("SAT",160)],0);
 const newMoon=life.calculatePtolemaicHyleg(ch,{type:"Новолуние",longitude:140});
 const fullMoon=life.calculatePtolemaicHyleg(ch,{type:"Полнолуние",longitude:140});
 assert.equal(newMoon.life.day,false);
 assert.equal(newMoon.life.fortune,5); // Ptolemy uses Sun-to-Moon distance in the following-sign order at night too.
 assert.equal(newMoon.planet.k,"ASC");
 assert.equal(fullMoon.planet.k,"FORTUNE");
 assert.equal(fullMoon.place,"ASC");
});
test("Lot of Death exposes the two independently attributed historical formulas",()=>{
 const ch=chart([body("MOON",30),body("SAT",210)],10,[0,30,60,90,120,150,180,210,240,270,300,330]);
 const result=life.calculateLotOfDeath(ch);
 assert.equal(result.variants.length,2);
 assert.equal(result.variants[0].lon,190);
 assert.equal(result.variants[0].formula,"ASC + куспид VIII дома − Луна");
 assert.equal(result.variants[0].source,"Rhetorius, chapter 77");
 assert.equal(result.variants[1].lon,30);
 assert.equal(result.variants[1].formula,"Сатурн + куспид VIII дома − Луна");
 assert.equal(result.variants[1].source,"Al-Biruni, Kitāb al-Tafhīm, §50");
});
test("Lot of Death rejects incomplete chart data and permits missing Saturn",()=>{
 assert.equal(life.calculateLotOfDeath(null),null);
 assert.equal(life.calculateLotOfDeath(chart([body("SUN",10)])),null);
 const result=life.calculateLotOfDeath(chart([body("MOON",350)],20));
 assert.equal(result.variants.length,1);
 assert.equal(result.lon,240);
});
 
test("day chart calculates Fortune and Spirit with opposite formulas",()=>{
 const ch=chart([body("SUN",200),body("MOON",30)]);
 const result=life.calculateLifeContext(ch,null);
 assert.equal(result.sect,"Дневная");
 assert.equal(result.fortune,190);
 assert.equal(result.daimon,170);
 assert.equal(result.fortuneHouse,7);
 assert.equal(result.daimonHouse,6);
});

test("night chart reverses the Fortune and Spirit formulas",()=>{
 const ch=chart([body("SUN",40),body("MOON",10)]);
 const result=life.calculateLifeContext(ch,null);
 assert.equal(result.sect,"Ночная");
 assert.equal(result.fortune,30);
 assert.equal(result.daimon,330);
 assert.equal(result.fortuneHouse,2);
 assert.equal(result.daimonHouse,12);
});

test("Al-Qabisi day method selects the Sun in a qualified place with a dignity ruler's aspect",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("JUP",80),body("VEN",10),body("MARS",300),body("SAT",250),body("MERC",20)]);
 const ctx=life.calculateLifeContext(ch,null);
 const h=life.calculateHyleg(ch,ctx);
 assert.equal(h.status,"candidate");
 assert.equal(h.method,"Al-Qabisi IV.4 (adapted to the chart's Placidus cusps)");
 assert.equal(h.planet.k,"SUN");
 assert.equal(h.kind,"Солнце");
 assert.ok(h.witnesses.some(x=>x.planet.k==="JUP"&&x.dignity.includes("терм")&&x.aspect===120));
});

test("night method requires the Moon to be free of the Sun's beams and aspected by a ruler",()=>{
 const ch=chart([body("SUN",40),body("MOON",10),body("VEN",70),body("MARS",200),body("JUP",150),body("SAT",250),body("MERC",300)]);
 const ctx=life.calculateLifeContext(ch,null);
 const h=life.calculateHyleg(ch,ctx);
 assert.equal(ctx.sect,"Ночная");
 assert.equal(h.status,"candidate");
 assert.equal(h.planet.k,"MOON");
 assert.ok(h.witnesses.some(x=>x.planet.k==="VEN"));
});

test("Alcocoden selects the aspecting planet with the strongest combined dignity score",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("JUP",80),body("VEN",10),body("MARS",300),body("SAT",250),body("MERC",20)]);
 const ctx=life.calculateLifeContext(ch,null),h=life.calculateHyleg(ch,ctx);
 const a=life.calculateAlcocoden(ch,h,ctx);
 assert.equal(a.status,"calculated");
 assert.equal(a.planet.k,"JUP");
 assert.ok(a.dignity.includes("терм"));
 assert.equal(a.yearClass,"minor");
 assert.equal(a.baseYears,12);
 assert.deepEqual(a.yearTable,{minor:12,middle:45.5,greater:79});
});

test("Lilly keeps a dignified Hyleg luminary eligible and ranks essential dignity before aspect",()=>{
 const ch=chart([body("SUN",130),body("MOON",200),body("VEN",10)]);
 const h={status:"candidate",planet:{k:"SUN",lon:130}};
 const a=life.calculateLillyAlcocoden(ch,h,{day:true});
 assert.equal(a.status,"calculated");
 assert.equal(a.planet.k,"SUN");
 assert.equal(a.selectionMode,"self-dignity");
 assert.equal(a.witnessed,true);
 assert.equal(a.chosen.score,8);
 assert.ok(a.candidates.some(x=>x.planet.k==="VEN"&&x.aspect));
 assert.equal(a.yearClassBasis,"provisional-qualitative");
 assert.match(a.yearClassNote,/не задаёт в главе CIV числового порога/);
});

test("Lilly assigns a luminary Hyleg without domicile, exaltation or proper term to its sign ruler",()=>{
 const ch=chart([
  body("SUN",100),body("MOON",190),body("JUP",10),body("VEN",220),
  body("MARS",300),body("SAT",250),body("MERC",280)
 ]);
 const h={status:"candidate",planet:{k:"SUN",lon:100}};
 const a=life.calculateLillyAlcocoden(ch,h,{day:true});
 assert.equal(a.status,"calculated");
 assert.equal(a.planet.k,"MOON");
 assert.equal(a.chosen.specialLuminarySignRuler,true);
 assert.equal(a.candidates.length,1);
 assert.equal(a.chosen.aspect.deg,90);
});

test("planetary year tables preserve the traditional lesser, middle and greater values",()=>{
 assert.deepEqual(life.YEARS.SAT,{minor:30,middle:43.5,greater:57});
 assert.deepEqual(life.YEARS.JUP,{minor:12,middle:45.5,greater:79});
 assert.deepEqual(life.YEARS.MARS,{minor:15,middle:40.5,greater:66});
 assert.deepEqual(life.YEARS.SUN,{minor:19,middle:69.5,greater:120});
 assert.deepEqual(life.YEARS.VEN,{minor:8,middle:45,greater:82});
 assert.deepEqual(life.YEARS.MERC,{minor:20,middle:48,greater:76});
 assert.deepEqual(life.YEARS.MOON,{minor:25,middle:66.5,greater:108});
 // Al-Biruni §437 / Wright: independent planetary values, distinct from YEARS.
 assert.deepEqual(life.BIRUNI_YEARS.SAT,{minor:25,middle:33.5,greater:108});
 assert.deepEqual(life.BIRUNI_YEARS.JUP,{minor:50,middle:43,greater:57});
 assert.deepEqual(life.BIRUNI_YEARS.MARS,{minor:12,middle:45,greater:79});
 assert.deepEqual(life.BIRUNI_YEARS.SUN,{minor:13,middle:40,greater:66});
 assert.deepEqual(life.BIRUNI_YEARS.VEN,{minor:19,middle:39,greater:120});
 assert.deepEqual(life.BIRUNI_YEARS.MERC,{minor:8,middle:45,greater:82});
 assert.deepEqual(life.BIRUNI_YEARS.MOON,{minor:20,middle:48,greater:76});
});

test("zodiacal directions find direct and converse Mars/Saturn conjunctions across 0 degrees",()=>{
 const ch=chart([body("SUN",359),body("MOON",20),body("MARS",1),body("SAT",357)]);
 const h={status:"candidate",planet:{k:"SUN",lon:359}};
 const result=life.calculateZodiacalAnaretaDirections(ch,h,10);
 assert.equal(result.status,"calculated");
 assert.deepEqual(result.contacts.map(x=>[x.planet.k,x.direction,x.age]),[
  ["MARS","прямая",2],["SAT","обратная",2]
 ]);
 assert.match(result.method,/не является первичной дирекцией/);
});

test("invalid or incomplete chart inputs fail safely",()=>{
 assert.equal(life.calculateLifeContext(null,null),null);
 assert.equal(life.calculateHyleg({},null).status,"none");
 assert.equal(life.calculateAlcocoden({},null,null).status,"none");
 assert.equal(life.calculateZodiacalAnaretaDirections({},null).status,"none");
});

test("life timeline converts all planetary-year alternatives and symbolic directions to calendar dates",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("JUP",80),body("VEN",10),body("MARS",300),body("SAT",250),body("MERC",20)]);
 ch.birth="2000-01-01";
 const lifeContext=life.calculateLifeContext(ch,null);
 const hyleg=life.calculateHyleg(ch,lifeContext);
 const alcocoden=life.calculateAlcocoden(ch,hyleg,lifeContext);
 const anareta=life.calculateZodiacalAnaretaDirections(ch,hyleg,120);
 const timeline=life.calculateLifeTimeline(ch,lifeContext,hyleg,alcocoden,anareta);
 assert.equal(timeline.status,"calculated");
 assert.deepEqual(timeline.markers.filter(x=>x.source==="alcocoden-alternative").map(x=>x.age),[12,45.5,79]);
  assert.equal(timeline.markers.filter(x=>x.source==="alcocoden").length,1);
  assert.equal(timeline.markers.find(x=>x.source==="alcocoden").age,12);
 assert.ok(timeline.markers.filter(x=>x.source==="alcocoden-alternative"||x.source==="zodiacal-direction").every(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date)));
  assert.equal(timeline.markers.find(x=>x.source==="alcocoden").date,null);
 assert.equal(life.addAgeToBirthDate("2000-01-01",12),"2012-01-01");
 assert.equal(life.addAgeToBirthDate("2000-01-01",0.5),"2000-07-01");
});
test("primary direction timeline dates use the same age-to-calendar conversion as the report",()=>{
 const birthDate="2000-01-01";
 const directions={status:"calculated",contacts:[
  {age:12.5,planet:{k:"SUN"},direction:"прямая",aspect:0,method:"Плацидус"}
 ]};
 const timeline=life.calculateLifeTimeline(
  {birth:birthDate},{}, {status:"candidate",planet:{k:"SUN"}},null,null,directions
 );
 const marker=timeline.markers.find(item=>item.source==="primary-direction");
 assert.ok(marker);
 assert.equal(marker.age,12.5);
 assert.equal(marker.date,life.addAgeToBirthDate(birthDate,12.5));
 assert.equal(marker.date,"2012-07-01");
});
test("age-to-calendar conversion rejects negative and non-finite ages but accepts zero",()=>{
 assert.equal(life.addAgeToBirthDate("2000-01-01",0),"2000-01-01");
 assert.equal(life.addAgeToBirthDate("2000-01-01",-0.1),null);
 assert.equal(life.addAgeToBirthDate("2000-01-01",NaN),null);
 assert.equal(life.addAgeToBirthDate("2000-01-01",Infinity),null);
});
test("life timeline does not invent calendar dates when birth date is invalid",()=>{
 assert.equal(life.addAgeToBirthDate("2000-02-30",12),null);
 assert.equal(life.addAgeToBirthDate("not-a-date",12),null);
});

test("Ptolemy prorogation mode follows the significator's quadrant and leaves boundaries explicit",()=>{
 const classify=life.classifyPtolemaicProrogation;
 assert.deepEqual(classify(-0.5),{status:"classified",phase:-0.5,quadrant:"между MC и ASC",mode:"только пророгация в последующие знаки"});
 assert.deepEqual(classify(0.5),{status:"classified",phase:0.5,quadrant:"между MC и DSC",mode:"пророгация в предшествующие и последующие знаки"});
 assert.equal(classify(1).status,"boundary");
 assert.equal(classify(-1).status,"boundary");
 assert.equal(classify(0).status,"boundary");
 assert.equal(classify(1.5).status,"outside-upper-quadrants");
 assert.equal(classify(-1.5).status,"outside-upper-quadrants");
 assert.equal(classify(NaN).status,"unsupported");
});
test("Ptolemy engine derives the eastern quadrant from negative hour angle",()=>{
 const ch=chart([body("SUN",225)]);
 ch.lat=0;ch.ramc=180;ch.obliquity=0;
 const result=life.calculatePtolemaicPrimaryDirections(ch,{status:"candidate",planet:{k:"SUN",lon:225}});
 assert.equal(result.status,"calculated");
 assert.ok(Math.abs(result.significatorPhase+0.5)<1e-8);
 assert.equal(result.prorogation.quadrant,"между MC и ASC");
 assert.equal(result.prorogation.mode,"только пророгация в последующие знаки");
});
test("Ptolemy distinguishes succeeding and preceding zodiacal signs independently of direct or converse motion",()=>{
 const classify=life.classifyPtolemaicZodiacalRelation;
 assert.deepEqual(classify(225,285),{status:"classified",distance:60,side:"succeeding",relation:"последующие знаки"});
 assert.deepEqual(classify(225,165),{status:"classified",distance:300,side:"preceding",relation:"предшествующие знаки"});
 assert.equal(classify(225,45).status,"boundary");
 assert.equal(classify(225,225).relation,"соединение");
 assert.equal(classify(NaN,10).status,"unsupported");
 const ch=chart([body("SUN",225),body("MARS",285),body("VEN",165)]);
 ch.lat=0;ch.ramc=180;ch.obliquity=0;
 const result=life.calculatePtolemaicPrimaryDirections(ch,{status:"candidate",planet:{k:"SUN",lon:225}});
 assert.ok(result.contacts.length>0);
 assert.ok(result.contacts.every(x=>x.zodiacalRelation&&["последующие знаки","предшествующие знаки","соединение","оппозиция: зодиакальная сторона неоднозначна"].includes(x.zodiacalRelation.relation)));
});
test("Ptolemy contact eligibility follows the significator's prorogation mode",()=>{
 const classify=life.classifyPtolemaicZodiacalRelation;
 const eligible=life.ptolemaicContactEligibility;
 const east=life.classifyPtolemaicProrogation(-0.5);
 const west=life.classifyPtolemaicProrogation(0.5);
 assert.equal(eligible(classify(225,285),east).status,"eligible");
 assert.equal(eligible(classify(225,165),east).status,"excluded");
 assert.equal(eligible(classify(225,285),west).status,"eligible");
 assert.equal(eligible(classify(225,165),west).status,"eligible");
 assert.equal(eligible(classify(225,45),east).status,"boundary");
 assert.equal(eligible(classify(225,225),east).status,"boundary");
});
test("Ptolemy final evaluator separates eligible, protected, excluded and conditional contacts",()=>{
 const base={prorogationEligibility:{status:"eligible"},anareticRule:{status:"candidate",rule:"square"},protection:{term:{status:"none"},beneficRays:[{status:"none"},{status:"none"}],latitude:{status:"not-assessed"}}};
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:90}).status,"candidate");
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:90,protection:{...base.protection,term:{status:"protected",ruler:"Юпитер"}}}).status,"impeded");
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:90,prorogationEligibility:{status:"excluded",reason:"wrong direction"}}).status,"excluded");
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:60,anareticRule:{status:"conditional",requiresAffliction:true,rule:"sextile needs affliction"}}).status,"conditional");
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:120,anareticRule:{status:"conditional",shortAscension:true,rule:"short ascension trine"}}).status,"candidate");
 assert.deepEqual(life.summarizePtolemaicContacts([{ptolemaicAssessment:{status:"candidate"}},{ptolemaicAssessment:{status:"impeded"}}]).counts,{candidate:1,impeded:1,excluded:0,conditional:0,"not-assessed":0,"not-anaretic":0});
});
test("Ptolemy protection assessment separates benefic rays, terms and latitude",()=>{
 const chart={pos:[{k:"JUP",lon:104,lat:1},{k:"VEN",lon:104,lat:0},{k:"MARS",lon:14,lat:3}]};
 const hyleg={planet:{k:"SUN",lon:14,lat:1}},contact={planet:chart.pos[2],aspect:0,longitude:14};
 const result=life.assessPtolemaicProtection(chart,hyleg,contact);
 assert.equal(result.term.status,"none");
 assert.equal(result.beneficRays[0].status,"protected");
 assert.equal(result.beneficRays[1].status,"protected");
 assert.equal(result.latitude.status,"possible-impediment");
 const missing=life.assessPtolemaicProtection({pos:[]},hyleg,contact);
 assert.equal(missing.beneficRays[0].status,"not-assessed");
 assert.equal(missing.latitude.status,"not-assessed");
});
test("Ptolemy special sign relationships require exact equal distances from equinoctial or tropical points",()=>{
 const classify=life.classifyPtolemaicSpecialSignRelation;
 // 0° Taurus and 0° Pisces are both 30° from the Aries equinox.
 assert.deepEqual(classify(30,330).relations,["commanding-obeying"]);
 // 0° Gemini and 0° Leo are both 30° from the Cancer tropic.
 assert.deepEqual(classify(60,120).relations,["beholding-equal-power"]);
 // Same signs are not a special relation; matching sign names alone is insufficient.
 assert.equal(classify(35,65).status,"none");
 assert.equal(classify(35,335).status,"none");
 assert.equal(classify(65,125).status,"none");
 const sextile=life.classifyPtolemaicAnareticAspect("MARS",60,120,50,60);
 assert.equal(sextile.status,"candidate");
 assert.equal(sextile.requiresAffliction,false);
 assert.equal(sextile.specialSignRelation.relations[0],"beholding-equal-power");
 const ordinary=life.classifyPtolemaicAnareticAspect("MARS",60,155,50,95);
 assert.equal(ordinary.status,"conditional");
 assert.equal(ordinary.requiresAffliction,true);
});
test("Ptolemy does not assign long or short ascension at the equator",()=>{
 const classify=life.classifyPtolemaicAnareticAspect;
 const sextile=classify("MARS",60,155,0,95);
 assert.equal(sextile.status,"conditional");
 assert.equal(sextile.ascensionClass,"equal");
 assert.equal(sextile.longAscension,false);
 assert.equal(sextile.shortAscension,false);
 assert.equal(sextile.requiresAffliction,true);
 const trine=classify("SAT",120,300,0,180);
 assert.equal(trine.status,"conditional");
 assert.equal(trine.ascensionClass,"equal");
 assert.equal(trine.longAscension,false);
 assert.equal(trine.shortAscension,false);
});
test("Ptolemy anaretic aspects distinguish primary and conditional Saturn-Mars contacts",()=>{
 const classify=life.classifyPtolemaicAnareticAspect;
 assert.equal(classify("SAT",0,10,40).status,"candidate");
 assert.equal(classify("MARS",90,10,40).status,"candidate");
 assert.equal(classify("SAT",180,10,40).status,"candidate");
 const longSextile=classify("MARS",60,120,40);
 assert.equal(longSextile.status,"conditional");
 assert.equal(longSextile.longAscension,true);
 assert.equal(longSextile.requiresAffliction,true);
 const shortTrine=classify("SAT",120,300,40);
 assert.equal(shortTrine.status,"conditional");
 assert.equal(shortTrine.shortAscension,true);
 assert.equal(classify("VEN",90,10,40).status,"not-applicable");
});
test("Ptolemy API exposes the explicit name while preserving the legacy alias",()=>{
 assert.equal(life.calculatePtolemaicPrimaryDirections,life.calculatePlacidusPrimaryDirections);
 const result=life.calculatePtolemaicPrimaryDirections({lat:0,ramc:123,obliquity:23.4393,pos:[body("SUN",200)]},{status:"candidate",planet:{k:"SUN",lon:200}});
 assert.match(result.method,/Tetrabiblos III\.11/);
 assert.match(result.method,/1° = 1 солнечный год/);
});

test("Ptolemy Book III worked example reproduces the Alexandria Aries-to-Gemini arc",()=>{
 // Ashmand, Book III, Chapter XV: latitude 30°22′ N, obliquity 23°51′,
 // Aries on the Ascendant, Gemini as the succeeding place.
 // The tabular result is 45°05′ (45.0833°) of equatorial arc.
 const ch=chart([body("MERC",0)]);
 ch.lat=30+22/60;ch.ramc=270;ch.obliquity=23+51/60;
 const h={status:"candidate",planet:{k:"SUN",lon:0}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 const contact=result.contacts.find(x=>x.planet.k==="MERC"&&x.aspect===60&&x.ray===60&&x.direction==="прямая");
 assert.ok(contact,"the Aries-to-Gemini direct sextile must be found");
 assert.ok(Math.abs(contact.age-(45+5/60))<0.02,
  `Ptolemy's tabular arc 45°05′: received ${contact.age}°`);
});

test("Ptolemaic primary directions include all seven traditional promissors and return finite direct and converse arcs",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),body("JUP",80),body("VEN",10),body("MERC",20)]);
 ch.lat=0;ch.ramc=123;ch.obliquity=23.4393;
 const h={status:"candidate",planet:{k:"SUN",lon:200}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 assert.equal(result.status,"calculated");
 assert.ok(result.contacts.length>0);
 assert.ok(result.contacts.every(x=>Number.isFinite(x.age)&&x.age>0&&x.age<=120&&Number.isFinite(x.arc)));
 assert.ok(result.contacts.every(x=>["прямая","обратная"].includes(x.direction)));
 assert.deepEqual(result.promissors,["MOON","MERC","SUN","VEN","MARS","JUP","SAT"]);
 assert.ok(result.contacts.every(x=>result.promissors.includes(x.planet.k)));
 const contactKeys=result.contacts.map(x=>[x.planet.k,x.aspect,x.ray,x.direction,Math.round(x.age*1e6)].join(":"));
 assert.equal(new Set(contactKeys).size,contactKeys.length,"duplicate primary direction contacts must be removed");
 assert.match(result.method,/Птолемей/);
});
test("Ptolemaic primary directions reject missing geographic data",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("MARS",120)]);
 const result=life.calculatePtolemaicPrimaryDirections(ch,{status:"candidate",planet:{k:"SUN",lon:200}});
 assert.equal(result.status,"incomplete");
});

test("life timeline keeps primary directions distinct and converts their arcs to dates",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("JUP",80),body("VEN",10),body("MARS",120),body("SAT",250),body("MERC",20)]);
 ch.birth="1980-06-15";ch.lat=0;ch.ramc=123;ch.obliquity=23.4393;
 const ctx=life.calculateLifeContext(ch,null),h={status:"candidate",planet:{k:"SUN",lon:200}};
 const alc=life.calculateAlcocoden(ch,h,ctx),z=life.calculateZodiacalAnaretaDirections(ch,h,120);
 const primary=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 const timeline=life.calculateLifeTimeline(ch,ctx,h,alc,z,primary);
 const directed=timeline.markers.filter(x=>x.source==="primary-direction");
 assert.ok(directed.length>0);
 assert.ok(directed.every(x=>x.date&&x.category==="primary-direction"));
 assert.ok(timeline.convergences.every(x=>x.contacts.some(y=>y.startsWith("Первичная дирекция"))));
});

test("solar return search finds the nearest annual return even when the event is months from the birthday",()=>{
 const natal=100,birthJD=2450000,year=365.2422;
 const sunLonAtJD=jd=>((natal+360*(jd-birthJD)/year)%360+360)%360;
 const eventJD=birthJD+year*0.72;
 const found=life.findNearestSolarReturnJD(natal,eventJD,sunLonAtJD,185);
 assert.ok(Number.isFinite(found));
 assert.ok(Math.abs(found-birthJD-year)<0.001);
 assert.ok(Math.abs(found-eventJD)<185);
});
test("solar return search safely rejects invalid inputs and missing roots",()=>{
 assert.equal(life.findNearestSolarReturnJD(NaN,2450000,()=>0),null);
 assert.equal(life.findNearestSolarReturnJD(10,2450000,null),null);
 assert.equal(life.findNearestSolarReturnJD(10,2450000,()=>NaN),null);
});

test("Ptolemy opposition directions are not duplicated by the equivalent +180 and -180 rays",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),body("JUP",80),body("VEN",10),body("MERC",20)]);
 ch.lat=0;ch.ramc=123;ch.obliquity=23.4393;
 const h={status:"candidate",planet:{k:"SUN",lon:200}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 const opposition=result.contacts.filter(x=>x.aspect===180);
 const keys=opposition.map(x=>[x.planet.k,x.direction,x.age.toFixed(7)].join(":"));
 assert.equal(new Set(keys).size,keys.length);
});


test("cadent Alcocoden without detriment or fall receives middle years",()=>{
  const ch=chart([body("SUN",200),body("MOON",30),body("MARS",153.47),body("SAT",300),body("JUP",100),body("VEN",33),body("MERC",20)]);
  const ctx={day:true};
  const h={status:"candidate",planet:{k:"FORTUNE",lon:268.37}};
  const a=life.calculateAlcocoden(ch,h,ctx);
  assert.equal(a.status,"calculated");
  assert.equal(a.planet.k,"MARS");
  assert.equal(a.yearClass,"middle");
  assert.equal(a.baseYears,40.5);
  assert.equal(a.detriment,false);
  assert.equal(a.fall,false);
  assert.equal(a.cadent,true);
});

test("mixed-profile Alcocoden disables unverified aspect-to-time adjustments",()=>{
  const ch=chart([body("SUN",200),body("MOON",30),body("MARS",153.47),body("SAT",300),body("JUP",100),body("VEN",33),body("MERC",20)]);
  const h={status:"candidate",planet:{k:"FORTUNE",lon:268.37}};
  const a=life.calculateAlcocoden(ch,h,{day:true});
  assert.deepEqual(a.modifiers,[]);
  assert.equal(a.adjustmentYears,0);
  assert.equal(a.adjustedYears,a.baseYears);
  assert.equal(a.reliableForDisplay,true);
  assert.match(a.method,/аспектные поправки отключены/);
});

test("mixed-profile aspect scaling does not invent months for a benefic witness",()=>{
  const ch=chart([
    body("SUN",100),body("MOON",50),body("JUP",213.88),body("VEN",211.88),
    body("MARS",153.47),body("SAT",20),body("MERC",10)
  ]);
  const h={status:"candidate",planet:{k:"FORTUNE",lon:268.37}};
  const a=life.calculateAlcocoden(ch,h,{day:true});
  assert.equal(a.planet.k,"JUP");
  assert.equal(a.baseYears,79);
  assert.deepEqual(a.modifiers,[]);
  assert.equal(a.adjustedYears,79);
  assert.equal(a.adjustmentYears,0);
});

test("primary direction report summary keeps counts, order and truncation in one source",()=>{
 const contacts=[
  {age:2,direction:"прямая"},
  {age:3,direction:"обратная"},
  {age:4,direction:"прямая"},
  {age:5,direction:"обратная"},
  {age:6,direction:"прямая"}
 ];
 const summary=life.summarizePrimaryDirections({status:"calculated",contacts},3);
 assert.equal(summary.total,5);
 assert.equal(summary.directCount,3);
 assert.equal(summary.converseCount,2);
 assert.deepEqual(summary.shown,contacts.slice(0,3));
 assert.equal(summary.truncated,true);
 assert.equal(summary.limit,3);
});
test("primary direction report summary preserves non-calculated statuses without fake contacts",()=>{
 for(const status of ["incomplete","unsupported","none"]){
  const summary=life.summarizePrimaryDirections({status,reason:"Тест",contacts:[{direction:"прямая"}]});
  assert.equal(summary.status,status);
  assert.equal(summary.total,0);
  assert.equal(summary.directCount,0);
  assert.equal(summary.converseCount,0);
  assert.equal(summary.shown.length,0);
  assert.equal(summary.truncated,false);
  assert.equal(summary.reason,"Тест");
 }
});
test("traditional profile comparison preserves Lilly and Biruni outputs without a combined value",()=>{
 const lilly={hyleg:{status:"candidate",planet:{k:"SUN"}},alcocoden:{status:"calculated",reliableForDisplay:true,selectionMode:"witnessed",baseYears:40.5,yearClass:"middle",planet:{k:"JUP"}}};
 const biruni={hyleg:{status:"candidate",planet:{k:"MOON"}},alcocoden:{status:"calculated",tableNumber:39.5,numberClassLabel:"среднее",kadhkhudaHouse:5,kadhkhudaHouseType:"последующий",planet:{k:"VEN"}}};
 const directions={status:"calculated",contacts:[{},{}]};
 const result=life.compareTraditionalProfiles(lilly,biruni,directions,{status:"calculated",contacts:[{}]});
 assert.equal(result.status,"compared");
 assert.equal(result.lilly.hyleg,"SUN");
 assert.equal(result.lilly.alcocoden.value,40.5);
 assert.equal(result.biruni.hyleg,"MOON");
 assert.equal(result.biruni.kadhkhuda.value,39.5);
 assert.equal(result.biruni.kadhkhuda.timeUnit,"не определена");
 assert.equal(result.lilly.primaryDirectionCount,2);
 assert.equal(result.biruni.primaryDirectionCount,1);
 assert.equal(result.commonValue,null);
});
test("traditional profile comparison does not expose Lilly fallback as a valid year result",()=>{
 const result=life.compareTraditionalProfiles(
  {hyleg:{status:"candidate",planet:{k:"SUN"}},alcocoden:{status:"calculated",selectionMode:"fallback-no-witness",reliableForDisplay:false,selectionNote:"Аспектного свидетеля нет."}},
  {hyleg:{status:"none"},alcocoden:{status:"fallback",reason:"Хилег не найден."}},
  {status:"none",contacts:[]},{status:"none",contacts:[]}
 );
 assert.equal(result.lilly.alcocoden.status,"unavailable");
 assert.equal(result.biruni.kadhkhuda.status,"fallback");
 assert.equal(result.lilly.primaryDirectionStatus,"none");
 assert.equal(result.biruni.primaryDirectionStatus,"none");
 assert.equal(result.lilly.primaryDirectionCount,0);
 assert.equal(result.biruni.primaryDirectionCount,0);
 assert.equal(result.commonValue,null);
});
test("life-potential synthesis counts independent method families, not repeated markers",()=>{
  const timeline={status:"calculated",markers:[
    {source:"alcocoden-alternative",age:15,label:"minor"},
    {source:"alcocoden",age:40.5,label:"alcocoden"},
    {source:"primary-direction",age:40.9,label:"primary"},
    {source:"zodiacal-direction",age:41.2,label:"symbolic"},
    {source:"primary-direction",age:60,label:"primary2"}
  ]};
  const result=life.calculateLifePotentialSynthesis(timeline,{});
  assert.equal(result.status,"calculated");
  assert.equal(result.convergent.length,1);
  assert.equal(result.convergent[0].methodFamilyCount,3);
  assert.deepEqual(new Set(result.convergent[0].families),new Set(["alcocoden","primary-direction","zodiacal-direction"]));
});


test("combined dignity score adds rulership, exaltation and term points",()=>{
  const mercury=life.dignityRulers(153.47,true).find(x=>x.index===1);
  assert.equal(mercury.rank,5);
  assert.equal(mercury.score,11);
  assert.ok(mercury.kind.includes("обитель"));
  assert.ok(mercury.kind.includes("экзальтация"));
  assert.ok(mercury.kind.includes("терм"));
});


test("mixed-profile Full Moon Hyleg uses the luminary above the horizon",()=>{
 const ch=chart([body("SUN",0),body("MOON",180),body("MARS",80),body("SAT",250),body("JUP",100),body("VEN",30),body("MERC",20)],0);
 ch.ramc=180;ch.lat=0;ch.obliquity=0;
 const result=life.calculateLifeAnalysis(ch,{jd:ch.jd,type:"Полнолуние",longitude:0},()=>2);
 assert.equal(result.life.syzygy.longitude,180);
 assert.equal(result.life.syzygy.selectedLuminary,"Луна");
 assert.match(result.life.syzygy.selectionNote,/светила над горизонтом/);
});

test("symbolic year display rejects zero and values above 120",()=>{
 assert.equal(life.reliableSymbolicYearValue(0),false);
 assert.equal(life.reliableSymbolicYearValue(-1),false);
 assert.equal(life.reliableSymbolicYearValue(120),true);
 assert.equal(life.reliableSymbolicYearValue(120.01),false);
});

test("Ptolemy semi-arc directions agree with an independent signed semi-arc reference",()=>{
 const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
 const wrap=x=>(x%360+360)%360;
 const signed=x=>((x+180)%360+360)%360-180;
 const eq=(lon,eps)=>{
  const l=rad(wrap(lon)),e=rad(eps);
  return{
   ra:wrap(deg(Math.atan2(Math.sin(l)*Math.cos(e),Math.cos(l)))),
   dec:deg(Math.asin(Math.max(-1,Math.min(1,Math.sin(e)*Math.sin(l)))))
  };
 };
 const referenceArc=(promLon,sigLon,ramc,latitude,obliquity)=>{
  const p=eq(promLon,obliquity),s=eq(sigLon,obliquity);
  const ad=dec=>deg(Math.asin(Math.tan(rad(dec))*Math.tan(rad(latitude))));
  const pDsa=90+ad(p.dec),pNsa=90-ad(p.dec);
  const sDsa=90+ad(s.dec),sNsa=90-ad(s.dec);
  const sigAbove=Math.abs(signed(ramc-s.ra))<=sDsa;
  const meridian=sigAbove?ramc:wrap(ramc+180);
  const pSemi=sigAbove?pDsa:pNsa,sSemi=sigAbove?sDsa:sNsa;
  let pDistance=signed(p.ra-meridian);
  const sDistance=signed(s.ra-meridian);
  if(pDistance<sDistance)pDistance+=360;
  return wrap((pDistance/pSemi-sDistance/sSemi)*pSemi);
 };
 const fixtures=[
  {lat:0,ramc:123,obliquity:23.4393},
  {lat:23.5,ramc:211,obliquity:23.4393},
  {lat:47.5,ramc:123,obliquity:23.4393},
  {lat:-35,ramc:287,obliquity:23.4393},
  {lat:60,ramc:42,obliquity:23.4393}
 ];
 for(const fixture of fixtures){
  const ch=chart([
   body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),
   body("JUP",80),body("VEN",10),body("MERC",20)
  ]);
  Object.assign(ch,fixture);
  const h={status:"candidate",planet:{k:"SUN",lon:200}};
  const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
  assert.equal(result.status,"calculated");
  assert.ok(result.contacts.length>0,`no contacts at latitude ${fixture.lat}`);
  for(const contact of result.contacts){
   const expected=contact.direction==="прямая"
    ?referenceArc(contact.longitude,h.planet.lon,ch.ramc,ch.lat,ch.obliquity)
    :referenceArc(h.planet.lon,contact.longitude,ch.ramc,ch.lat,ch.obliquity);
   assert.ok(Math.abs(contact.age-expected)<1e-7,
    `lat ${fixture.lat}: ${contact.planet.k} ${contact.aspect}° ${contact.direction}: ${contact.age} != ${expected}`);
  }
 }
});

test("Ptolemy direct and classical converse directions coincide at the equator",()=>{
 const ch=chart([
  body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),
  body("JUP",80),body("VEN",10),body("MERC",20)
 ]);
 ch.lat=0;ch.ramc=123;ch.obliquity=23.4393;
 const h={status:"candidate",planet:{k:"SUN",lon:200}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 assert.ok(result.contacts.length>0);
 for(const direct of result.contacts.filter(x=>x.direction==="прямая")){
  const converse=result.contacts.find(x=>x.planet.k===direct.planet.k&&x.aspect===direct.aspect&&x.ray===direct.ray&&x.direction==="обратная");
  if(converse)assert.ok(Math.abs(direct.age-converse.age)<1e-7,
   `${direct.planet.k} ${direct.aspect}°: direct ${direct.age} != classical converse ${converse.age}`);
 }
});

test("Ptolemy direct and classical converse preserve their own semi-arc phases away from the equator",()=>{
 const ch=chart([
  body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),
  body("JUP",80),body("VEN",10),body("MERC",20)
 ]);
 ch.lat=47.5;ch.ramc=123;ch.obliquity=23.4393;
 const h={status:"candidate",planet:{k:"SUN",lon:200}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
 const wrap=x=>(x%360+360)%360;
 const signed=x=>((x+180)%360+360)%360-180;
 const phase=(lon,ramc)=>{
  const l=rad(wrap(lon)),e=rad(ch.obliquity),phi=rad(ch.lat);
  const ra=wrap(deg(Math.atan2(Math.sin(l)*Math.cos(e),Math.cos(l))));
  const dec=deg(Math.asin(Math.max(-1,Math.min(1,Math.sin(e)*Math.sin(l)))));
  const ad=deg(Math.asin(Math.tan(rad(dec))*Math.tan(phi)));
  const dsa=90+ad,nsa=90-ad,hour=signed(ramc-ra);
  if(Math.abs(hour)<=dsa)return hour/dsa;
  return Math.sign(hour)*(1+(Math.abs(hour)-dsa)/nsa);
 };
 const sigPhase=phase(h.planet.lon,ch.ramc);
 assert.ok(result.contacts.length>0);
 for(const contact of result.contacts){
  const targetRAMC=wrap(ch.ramc+contact.arc);
  if(contact.direction==="прямая"){
   const targetPhase=phase(contact.longitude,targetRAMC);
   assert.ok(Math.abs(targetPhase-sigPhase)<1e-7,
    `${contact.planet.k} ${contact.aspect}° direct: ${targetPhase} != ${sigPhase}`);
  }else{
   const promPhase=phase(contact.longitude,ch.ramc);
   const targetSigPhase=phase(h.planet.lon,targetRAMC);
   assert.ok(Math.abs(targetSigPhase-promPhase)<1e-7,
    `${contact.planet.k} ${contact.aspect}° converse: ${targetSigPhase} != ${promPhase}`);
  }
 }
});

test("Biruni near-angle allowance is marked provisional while aphetic houses remain explicit",()=>{
 const ch=chart([body("SUN",10),body("MOON",190)],0);
 assert.equal(life.biruniAphetic({lon:0,house:1},ch),true);
 assert.equal(life.biruniAphetic({lon:180,house:7},ch),true);
 assert.equal(life.biruniAphetic({lon:24,house:1},ch),true);
 assert.equal(life.biruniAphetic({lon:156,house:7},ch),true);
 assert.equal(life.biruniAphetic({lon:250,house:9},ch),true);
 assert.equal(life.biruniAphetic({lon:310,house:11},ch),true);
});

test("Biruni profile returns an explicit incomplete status when the chart lacks required data",()=>{
 assert.equal(life.calculateBiruniLifeAnalysis(null,null).status,"incomplete");
 assert.equal(life.calculateBiruniLifeAnalysis({pos:[],houses,ASC:0},null).status,"incomplete");
});
test("Biruni checks the lord of the time first and accepts it only with an aphetic place and a dignity witness",()=>{
 const ch=chart([
  body("SUN",200),body("MOON",30),body("VEN",280),body("SAT",100),
  body("JUP",150),body("MARS",250),body("MERC",180)
 ],0);
 ch.timeLord="VEN";
 const result=life.calculateBiruniLifeAnalysis(ch,null);
 assert.equal(result.status,"calculated");
 assert.equal(result.hyleg.kind,"Владыка планетарного часа");
 assert.equal(result.hyleg.planet.k,"VEN");
 assert.equal(result.trace.find(x=>x.candidate==="Владыка планетарного часа").accepted,true);
 assert.ok(result.hyleg.witnesses.some(x=>x.planet.k==="SAT"));
 assert.ok(result.alcocoden.friendly.every(x=>x.operation==="не применено: единица времени не определена"));
 assert.ok(result.alcocoden.inimical.every(x=>x.operation==="не применено: единица времени не определена"));
});

test("Biruni profile does not invent a Kadhkhuda or tabular number when no Hyleg is found",()=>{
 const ch=chart([body("SUN",10),body("MOON",190)],0);
 const result=life.calculateBiruniLifeAnalysis(ch,null);
 assert.equal(result.status,"no-hyleg");
 assert.equal(result.hyleg.status,"none");
 assert.equal(result.alcocoden.status,"fallback");
 assert.deepEqual(result.alcocoden.fortunes,[]);
 assert.equal(result.alcocoden.baseValue,undefined);
 assert.equal(result.alcocoden.tableNumber,undefined);
});
test("Biruni planetary hour requires a valid IANA timezone and geographic coordinates",()=>{
 const base={jd:2451545,lat:50.11,lon:8.68,timeZone:"Europe/Berlin"};
 for(const chartInput of [
  {...base,timeZone:""},
  {...base,timeZone:"Not/A_Timezone"},
  {...base,lat:90.1},
  {...base,lat:-90.1},
  {...base,lon:180.1},
  {...base,lon:-180.1}
 ]){
  assert.equal(life.calculatePlanetaryHour(chartInput).status,"incomplete");
 }
});
test("Biruni planetary hour uses the local calendar weekday across UTC midnight",()=>{
 const jd=2440587.5+Date.parse("2024-06-20T23:30:00Z")/86400000;
 const result=life.calculatePlanetaryHour({jd,lat:50.11,lon:8.68,timeZone:"Europe/Berlin"});
 assert.equal(result.status,"calculated");
 assert.equal(result.weekdayIndex,4);
 assert.equal(result.weekdayLord,"JUP");
 assert.equal(result.timeZone,"Europe/Berlin");
 assert.equal(result.segment,"night");
 assert.ok(result.hourNumber>=1&&result.hourNumber<=12);
 assert.ok(result.endJD>result.startJD);
});
test("Biruni planetary hour distinguishes day and night planetary-hour numbering",()=>{
 const make=iso=>2440587.5+Date.parse(iso)/86400000;
 const base={lat:50.11,lon:8.68,timeZone:"Europe/Berlin"};
 const day=life.calculatePlanetaryHour({...base,jd:make("2024-06-21T10:00:00Z")});
 const night=life.calculatePlanetaryHour({...base,jd:make("2024-06-21T00:00:00Z")});
 assert.equal(day.status,"calculated");
 assert.equal(day.segment,"day");
 assert.equal(day.weekdayLord,"VEN");
 assert.ok(day.planetaryHourNumber>=1&&day.planetaryHourNumber<=12);
 assert.equal(night.status,"calculated");
 assert.equal(night.segment,"night");
 assert.equal(night.weekdayLord,"JUP");
 assert.ok(night.planetaryHourNumber>=13&&night.planetaryHourNumber<=24);
 assert.ok(day.endJD>day.startJD);
 assert.ok(night.endJD>night.startJD);
});
test("Biruni planetary hour handles the local daylight-saving transition without changing the pre-sunrise weekday",()=>{
 const jd=2440587.5+Date.parse("2024-03-31T02:30:00Z")/86400000;
 const result=life.calculatePlanetaryHour({jd,lat:50.11,lon:8.68,timeZone:"Europe/Berlin"});
 assert.equal(result.status,"calculated");
 assert.equal(result.timeZone,"Europe/Berlin");
 assert.equal(result.segment,"night");
 assert.equal(result.weekdayIndex,6);
 assert.equal(result.weekdayLord,"SAT");
 assert.ok(result.hourNumber>=1&&result.hourNumber<=12);
});
test("Biruni planetary hour reports unavailable at a latitude with no ordinary sunrise or sunset",()=>{
 const jd=2440587.5+Date.parse("2024-06-21T12:00:00Z")/86400000;
 const result=life.calculatePlanetaryHour({jd,lat:89.9,lon:0,timeZone:"UTC"});
 assert.equal(result.status,"unavailable");
 assert.match(result.reason,/восход\/заход не определяются/);
});

test("Biruni Kadhkhuda strength assessment reports source-based factors without inventing a score",()=>{
 const ch=chart([body("SUN",10),body("MOON",230),body("MERC",165,true),body("JUP",45),body("VEN",300),body("MARS",90),body("SAT",270)]);
 const assessment=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),null,true);
 assert.equal(assessment.house,6);
 assert.equal(assessment.houseType,"падающий");
 assert.equal(assessment.direct,false);
 assert.equal(assessment.underBeams,false);
 assert.ok(assessment.positive.includes("вне лучей Солнца"));
 assert.ok(assessment.negative.includes("ретроградность"));
 assert.ok(assessment.negative.includes("падающий дом"));
 assert.equal(assessment.score,undefined);
 assert.ok(assessment.notAssessed.includes("скорость и её увеличение"));
 assert.match(assessment.interpretation,/не задаёт числовых весов/);
 assert.match(assessment.thresholdNote,/рабочие астрологические критерии/);
});


test("Biruni §447 keeps Abu al-Qasim and Hindu friendship tables distinct and directional",()=>{
 const aq=life.biruni447Relation(null,"SAT","VEN","abul-qasim");
 assert.equal(aq.relation,"первая ищет дружбу");
 const aqReverse=life.biruni447Relation(null,"VEN","SAT","abul-qasim");
 assert.equal(aqReverse.relation,"первая предлагает дружбу");
 const hindu=life.biruni447Relation(null,"SAT","VEN","hindu");
 assert.equal(hindu.relation,"дружба");
 const hinduOpposite=life.biruni447Relation(null,"SUN","VEN","hindu");
 assert.equal(hinduOpposite.relation,"вражда");
});

test("Biruni relationship audit keeps three §447 systems separate and never auto-judges an aspect",()=>{
 const ch=chart([body("SUN",120),body("MOON",20),body("MERC",165),body("VEN",200),body("MARS",90),body("JUP",45),body("SAT",270)]);
 const audit=life.biruniRelationshipAudit(ch,ch.pos.find(p=>p.k==="SAT"),null);
 assert.equal(audit.length,6);
 const venus=audit.find(x=>x.planet.k==="VEN");
 assert.equal(venus.systems.length,3);
 assert.deepEqual(venus.systems.map(x=>x.system),["abul-qasim","hindu","domicile"]);
 assert.equal(venus.automaticJudgement,false);
 assert.equal(venus.systems[0].relation,"первая ищет дружбу");
 assert.equal(venus.systems[1].relation,"дружба");
 assert.equal(venus.systems[2].relation,"не установлена");
});

test("Biruni §447 domicile enmity uses the directed twelfth-sign rule",()=>{
 const ch=chart([body("SUN",120),body("MOON",20),body("MERC",165),body("VEN",200),body("MARS",90),body("JUP",45),body("SAT",270)]);
 const hostile=life.biruni447Relation(ch,"SUN","MERC","domicile");
 assert.equal(hostile.relation,"вражда");
 assert.deepEqual(hostile.evidence,[5]);
 const neutral=life.biruni447Relation(ch,"SAT","MERC","domicile");
 assert.equal(neutral.relation,"не установлена");
});


test("Biruni §447 relationship audit excludes lunar nodes from planetary friendship tables",()=>{
 const ch=chart([body("SUN",120),body("MOON",20),body("MERC",165),body("VEN",200),body("MARS",90),body("JUP",45),body("SAT",270),body("NORTH_NODE",15),body("SOUTH_NODE",195)]);
 const audit=life.biruniRelationshipAudit(ch,ch.pos.find(p=>p.k==="SAT"),null);
 assert.equal(audit.some(x=>x.planet.k==="NORTH_NODE"||x.planet.k==="SOUTH_NODE"),false);
 assert.equal(audit.length,6);
});

test("Biruni Hyleg responds to a one-minute Ascendant shift at the provisional near-angle boundary",()=>{
 const makeChart=minutes=>{
  const asc=minutes*0.25;
  const cusps=houses.map(x=>(x+asc)%360);
  const ch=chart([
   body("SUN",145.1),body("MOON",190),body("VEN",25.1),
   body("MARS",220),body("JUP",300),body("SAT",80),body("MERC",250)
  ],asc,cusps);
  ch.timeLord="VEN";
  return ch;
 };
 const before=life.calculateBiruniLifeAnalysis(makeChart(0),null,()=>8);
 const after=life.calculateBiruniLifeAnalysis(makeChart(1),null,()=>8);
 assert.equal(before.status,"calculated");
 assert.equal(before.trace[0].candidate,"Владыка планетарного часа");
 assert.equal(before.trace[0].aphetic,false);
 assert.equal(before.hyleg.kind,"Асцендент");
 assert.equal(after.status,"calculated");
 assert.equal(after.hyleg.kind,"Владыка планетарного часа");
 assert.equal(after.hyleg.planet.k,"VEN");
 assert.equal(after.trace[0].aphetic,true);
 assert.ok(after.hyleg.witnesses.some(w=>w.planet.k==="SUN"&&w.aspect===120));
});


test("Biruni §437 uses its own least, mean and great planetary numbers, not the generic years table",()=>{
 assert.deepEqual(life.BIRUNI_YEARS,{
  SAT:{minor:25,middle:33.5,greater:108},
  JUP:{minor:50,middle:43,greater:57},
  MARS:{minor:12,middle:45,greater:79},
  SUN:{minor:13,middle:40,greater:66},
  VEN:{minor:19,middle:39,greater:120},
  MERC:{minor:8,middle:45,greater:82},
  MOON:{minor:20,middle:48,greater:76}
 });
 assert.equal(life.BIRUNI_YEARS.MERC.minor,8);
 assert.equal(life.BIRUNI_YEARS.MOON.minor,20);
});


test("Biruni §512 does not mark a non-increasing northern latitude as adverse",()=>{
 const ch=chart([
  {...body("SUN",120),spd:0.98},body("MOON",210),
  {...body("MERC",70),spd:1.2,spdBefore:1.1,spdAfter:1.0,lat:2,latBefore:2.1,latAfter:2.0},
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),undefined,true);
 assert.equal(result.northLatitudeIncreasing,false);
 assert.equal(result.southLatitudeDecreasing,null);
 assert.ok(!result.negative.includes("северная широта не увеличивается"));
});

test("Biruni §512 includes a benefic receiving the Kadhkhuda by dignity",()=>{
 const ch=chart([
  {...body("SUN",120),spd:0.98},body("MOON",210),
  {...body("MERC",70),spd:1.2,spdBefore:1.1,spdAfter:1.2,lat:1,latBefore:1,latAfter:1},
  body("VEN",80),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),undefined,true);
 assert.equal(result.beneficReceptions.length,1);
 assert.equal(result.beneficReceptions[0].planet,"VEN");
 assert.equal(result.beneficReceptions[0].receptionApplicationVerified,false);
 assert.ok(result.positive.includes("рецепция Кадхкуды благоприятными планетами"));
});

test("Biruni §512 records decreasing south latitude as an adverse testimony",()=>{
 const ch=chart([
  {...body("SUN",120),spd:0.98},body("MOON",210),
  {...body("MERC",70),spd:1.2,spdBefore:1.1,spdAfter:1.0,lat:-2,latBefore:-1.9,latAfter:-1.8},
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),undefined,true);
 assert.equal(result.southLatitudeDecreasing,true);
 assert.ok(result.negative.includes("южная широта уменьшается по величине"));
});

test("Biruni §512 marks a hard luminary aspect adverse only when the luminary does not receive the Kadhkhuda",()=>{
 const ch=chart([
  body("SUN",160),body("MOON",210),body("MERC",70),
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),null,true);
 assert.equal(result.luminaryContacts.length,1);
 assert.equal(result.luminaryContacts[0].planet,"SUN");
 assert.equal(result.luminaryContacts[0].aspect,90);
 assert.equal(result.luminaryContacts[0].receptionByLuminary,false);
 assert.ok(result.negative.includes("соединение/жёсткий аспект со светилом без рецепции"));
});

test("Biruni §512 records luminary reception without automatically calling the hard aspect favourable",()=>{
 const ch=chart([
  body("SUN",220),body("MOON",210),body("MERC",130),
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),null,true);
 const contact=result.luminaryContacts.find(x=>x.planet==="SUN");
 assert.equal(contact.aspect,90);
 assert.equal(contact.receptionByLuminary,true);
 assert.ok(!result.negative.includes("соединение/жёсткий аспект со светилом без рецепции"));
 assert.ok(result.notAssessed.some(x=>x.includes("рецепция светила подтверждена")));
});


test("Lilly and Biruni primary directions expose their closest age convergence without merging methods",()=>{
 const contact=(age,planet,aspect,direction)=>({age,planet:{k:planet,n:planet},aspect,direction});
 const lilly={status:"calculated",contacts:[contact(8.39,"SUN",90,"обратная"),contact(18,"VEN",60,"прямая")]};
 const biruni={status:"calculated",contacts:[contact(7.88,"MARS",0,"обратная"),contact(25,"SAT",120,"прямая")]};
 const compared=life.compareTraditionalProfiles(
  {hyleg:{status:"candidate",planet:{k:"JUP"}},alcocoden:{status:"unavailable"}},
  {hyleg:{status:"candidate",planet:{k:"SAT"}},alcocoden:{status:"unavailable"}},
  lilly,biruni
 );
 assert.equal(Number(compared.closestPrimaryDirectionConvergence.difference.toFixed(2)),0.51);
 assert.equal(compared.closestPrimaryDirectionConvergence.lillyAge,8.39);
 assert.equal(compared.closestPrimaryDirectionConvergence.biruniAge,7.88);
 assert.equal(compared.primaryDirectionConvergences.length,1);
 assert.equal(compared.commonValue,null);
});

test("Ptolemy does not promote a ruler without three verified testimonies and all reference points",()=>{
 const ch=chart([body("SUN",234),body("MOON",100),body("MERC",50),body("VEN",70),body("MARS",145),body("JUP",10),body("SAT",160)],0);
 const result=life.calculatePtolemaicHyleg(ch,{type:"Новолуние",longitude:130});
 assert.equal(result.status,"candidate");
 assert.equal(result.planet.k,"ASC");
 const rulerTrace=result.trace.find(x=>x.key==="JUP");
 assert.ok(rulerTrace);
 assert.equal(rulerTrace.eligible,false);
 assert.ok(rulerTrace.relations<3 || !rulerTrace.referencePointsComplete || !rulerTrace.place);
 const noSyzygy=life.calculatePtolemaicHyleg(ch,null);
 assert.equal(noSyzygy.status,"candidate");
 assert.equal(noSyzygy.planet.k,"ASC");
 assert.ok(noSyzygy.trace.some(x=>x.reason&&x.reason.includes("Нет всех трёх исходных точек")));
});
test("Ptolemy night fallback distinguishes preceding new moon from full moon",()=>{
 const ch=chart([body("SUN",100),body("MOON",105),body("MERC",50),body("VEN",70),body("MARS",145),body("JUP",130),body("SAT",160)],0);
 const newMoon=life.calculatePtolemaicHyleg(ch,{type:"Новолуние",longitude:140});
 const fullMoon=life.calculatePtolemaicHyleg(ch,{type:"Полнолуние",longitude:140});
 assert.equal(newMoon.life.day,false);
 assert.equal(newMoon.planet.k,"ASC");
 assert.equal(fullMoon.planet.k,"FORTUNE");
 assert.equal(fullMoon.place,"ASC");
});
test("Lot of Death exposes the two independently attributed historical formulas",()=>{
 const ch=chart([body("MOON",30),body("SAT",210)],10,[0,30,60,90,120,150,180,210,240,270,300,330]);
 const result=life.calculateLotOfDeath(ch);
 assert.equal(result.variants.length,2);
 assert.equal(result.variants[0].lon,190);
 assert.equal(result.variants[0].formula,"ASC + куспид VIII дома − Луна");
 assert.equal(result.variants[0].source,"Rhetorius, chapter 77");
 assert.equal(result.variants[1].lon,30);
 assert.equal(result.variants[1].formula,"Сатурн + куспид VIII дома − Луна");
 assert.equal(result.variants[1].source,"Al-Biruni, Kitāb al-Tafhīm, §50");
});
test("Lot of Death rejects incomplete chart data and permits missing Saturn",()=>{
 assert.equal(life.calculateLotOfDeath(null),null);
 assert.equal(life.calculateLotOfDeath(chart([body("SUN",10)])),null);
 const result=life.calculateLotOfDeath(chart([body("MOON",350)],20));
 assert.equal(result.variants.length,1);
 assert.equal(result.lon,240);
});
 
test("day chart calculates Fortune and Spirit with opposite formulas",()=>{
 const ch=chart([body("SUN",200),body("MOON",30)]);
 const result=life.calculateLifeContext(ch,null);
 assert.equal(result.sect,"Дневная");
 assert.equal(result.fortune,190);
 assert.equal(result.daimon,170);
 assert.equal(result.fortuneHouse,7);
 assert.equal(result.daimonHouse,6);
});

test("night chart reverses the Fortune and Spirit formulas",()=>{
 const ch=chart([body("SUN",40),body("MOON",10)]);
 const result=life.calculateLifeContext(ch,null);
 assert.equal(result.sect,"Ночная");
 assert.equal(result.fortune,30);
 assert.equal(result.daimon,330);
 assert.equal(result.fortuneHouse,2);
 assert.equal(result.daimonHouse,12);
});

test("Al-Qabisi day method selects the Sun in a qualified place with a dignity ruler's aspect",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("JUP",80),body("VEN",10),body("MARS",300),body("SAT",250),body("MERC",20)]);
 const ctx=life.calculateLifeContext(ch,null);
 const h=life.calculateHyleg(ch,ctx);
 assert.equal(h.status,"candidate");
 assert.equal(h.method,"Al-Qabisi IV.4 (adapted to the chart's Placidus cusps)");
 assert.equal(h.planet.k,"SUN");
 assert.equal(h.kind,"Солнце");
 assert.ok(h.witnesses.some(x=>x.planet.k==="JUP"&&x.dignity.includes("терм")&&x.aspect===120));
});

test("night method requires the Moon to be free of the Sun's beams and aspected by a ruler",()=>{
 const ch=chart([body("SUN",40),body("MOON",10),body("VEN",70),body("MARS",200),body("JUP",150),body("SAT",250),body("MERC",300)]);
 const ctx=life.calculateLifeContext(ch,null);
 const h=life.calculateHyleg(ch,ctx);
 assert.equal(ctx.sect,"Ночная");
 assert.equal(h.status,"candidate");
 assert.equal(h.planet.k,"MOON");
 assert.ok(h.witnesses.some(x=>x.planet.k==="VEN"));
});

test("Alcocoden selects the aspecting planet with the strongest combined dignity score",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("JUP",80),body("VEN",10),body("MARS",300),body("SAT",250),body("MERC",20)]);
 const ctx=life.calculateLifeContext(ch,null),h=life.calculateHyleg(ch,ctx);
 const a=life.calculateAlcocoden(ch,h,ctx);
 assert.equal(a.status,"calculated");
 assert.equal(a.planet.k,"JUP");
 assert.ok(a.dignity.includes("терм"));
 assert.equal(a.yearClass,"minor");
 assert.equal(a.baseYears,12);
 assert.deepEqual(a.yearTable,{minor:12,middle:45.5,greater:79});
});

test("Lilly keeps a dignified Hyleg luminary eligible and ranks essential dignity before aspect",()=>{
 const ch=chart([body("SUN",130),body("MOON",200),body("VEN",10)]);
 const h={status:"candidate",planet:{k:"SUN",lon:130}};
 const a=life.calculateLillyAlcocoden(ch,h,{day:true});
 assert.equal(a.status,"calculated");
 assert.equal(a.planet.k,"SUN");
 assert.equal(a.selectionMode,"self-dignity");
 assert.equal(a.witnessed,true);
 assert.equal(a.chosen.score,8);
 assert.ok(a.candidates.some(x=>x.planet.k==="VEN"&&x.aspect));
 assert.equal(a.yearClassBasis,"provisional-qualitative");
 assert.match(a.yearClassNote,/не задаёт в главе CIV числового порога/);
});

test("Lilly assigns a luminary Hyleg without domicile, exaltation or proper term to its sign ruler",()=>{
 const ch=chart([
  body("SUN",100),body("MOON",190),body("JUP",10),body("VEN",220),
  body("MARS",300),body("SAT",250),body("MERC",280)
 ]);
 const h={status:"candidate",planet:{k:"SUN",lon:100}};
 const a=life.calculateLillyAlcocoden(ch,h,{day:true});
 assert.equal(a.status,"calculated");
 assert.equal(a.planet.k,"MOON");
 assert.equal(a.chosen.specialLuminarySignRuler,true);
 assert.equal(a.candidates.length,1);
 assert.equal(a.chosen.aspect.deg,90);
});

test("planetary year tables preserve the traditional lesser, middle and greater values",()=>{
 assert.deepEqual(life.YEARS.SAT,{minor:30,middle:43.5,greater:57});
 assert.deepEqual(life.YEARS.JUP,{minor:12,middle:45.5,greater:79});
 assert.deepEqual(life.YEARS.MARS,{minor:15,middle:40.5,greater:66});
 assert.deepEqual(life.YEARS.SUN,{minor:19,middle:69.5,greater:120});
 assert.deepEqual(life.YEARS.VEN,{minor:8,middle:45,greater:82});
 assert.deepEqual(life.YEARS.MERC,{minor:20,middle:48,greater:76});
 assert.deepEqual(life.YEARS.MOON,{minor:25,middle:66.5,greater:108});
 // Al-Biruni §437 / Wright: independent planetary values, distinct from YEARS.
 assert.deepEqual(life.BIRUNI_YEARS.SAT,{minor:25,middle:33.5,greater:108});
 assert.deepEqual(life.BIRUNI_YEARS.JUP,{minor:50,middle:43,greater:57});
 assert.deepEqual(life.BIRUNI_YEARS.MARS,{minor:12,middle:45,greater:79});
 assert.deepEqual(life.BIRUNI_YEARS.SUN,{minor:13,middle:40,greater:66});
 assert.deepEqual(life.BIRUNI_YEARS.VEN,{minor:19,middle:39,greater:120});
 assert.deepEqual(life.BIRUNI_YEARS.MERC,{minor:8,middle:45,greater:82});
 assert.deepEqual(life.BIRUNI_YEARS.MOON,{minor:20,middle:48,greater:76});
});

test("zodiacal directions find direct and converse Mars/Saturn conjunctions across 0 degrees",()=>{
 const ch=chart([body("SUN",359),body("MOON",20),body("MARS",1),body("SAT",357)]);
 const h={status:"candidate",planet:{k:"SUN",lon:359}};
 const result=life.calculateZodiacalAnaretaDirections(ch,h,10);
 assert.equal(result.status,"calculated");
 assert.deepEqual(result.contacts.map(x=>[x.planet.k,x.direction,x.age]),[
  ["MARS","прямая",2],["SAT","обратная",2]
 ]);
 assert.match(result.method,/не является первичной дирекцией/);
});

test("invalid or incomplete chart inputs fail safely",()=>{
 assert.equal(life.calculateLifeContext(null,null),null);
 assert.equal(life.calculateHyleg({},null).status,"none");
 assert.equal(life.calculateAlcocoden({},null,null).status,"none");
 assert.equal(life.calculateZodiacalAnaretaDirections({},null).status,"none");
});

test("life timeline converts all planetary-year alternatives and symbolic directions to calendar dates",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("JUP",80),body("VEN",10),body("MARS",300),body("SAT",250),body("MERC",20)]);
 ch.birth="2000-01-01";
 const lifeContext=life.calculateLifeContext(ch,null);
 const hyleg=life.calculateHyleg(ch,lifeContext);
 const alcocoden=life.calculateAlcocoden(ch,hyleg,lifeContext);
 const anareta=life.calculateZodiacalAnaretaDirections(ch,hyleg,120);
 const timeline=life.calculateLifeTimeline(ch,lifeContext,hyleg,alcocoden,anareta);
 assert.equal(timeline.status,"calculated");
 assert.deepEqual(timeline.markers.filter(x=>x.source==="alcocoden-alternative").map(x=>x.age),[12,45.5,79]);
  assert.equal(timeline.markers.filter(x=>x.source==="alcocoden").length,1);
  assert.equal(timeline.markers.find(x=>x.source==="alcocoden").age,12);
 assert.ok(timeline.markers.filter(x=>x.source==="alcocoden-alternative"||x.source==="zodiacal-direction").every(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date)));
  assert.equal(timeline.markers.find(x=>x.source==="alcocoden").date,null);
 assert.equal(life.addAgeToBirthDate("2000-01-01",12),"2012-01-01");
 assert.equal(life.addAgeToBirthDate("2000-01-01",0.5),"2000-07-01");
});
test("primary direction timeline dates use the same age-to-calendar conversion as the report",()=>{
 const birthDate="2000-01-01";
 const directions={status:"calculated",contacts:[
  {age:12.5,planet:{k:"SUN"},direction:"прямая",aspect:0,method:"Плацидус"}
 ]};
 const timeline=life.calculateLifeTimeline(
  {birth:birthDate},{}, {status:"candidate",planet:{k:"SUN"}},null,null,directions
 );
 const marker=timeline.markers.find(item=>item.source==="primary-direction");
 assert.ok(marker);
 assert.equal(marker.age,12.5);
 assert.equal(marker.date,life.addAgeToBirthDate(birthDate,12.5));
 assert.equal(marker.date,"2012-07-01");
});
test("age-to-calendar conversion rejects negative and non-finite ages but accepts zero",()=>{
 assert.equal(life.addAgeToBirthDate("2000-01-01",0),"2000-01-01");
 assert.equal(life.addAgeToBirthDate("2000-01-01",-0.1),null);
 assert.equal(life.addAgeToBirthDate("2000-01-01",NaN),null);
 assert.equal(life.addAgeToBirthDate("2000-01-01",Infinity),null);
});
test("life timeline does not invent calendar dates when birth date is invalid",()=>{
 assert.equal(life.addAgeToBirthDate("2000-02-30",12),null);
 assert.equal(life.addAgeToBirthDate("not-a-date",12),null);
});

test("Ptolemy prorogation mode follows the significator's quadrant and leaves boundaries explicit",()=>{
 const classify=life.classifyPtolemaicProrogation;
 assert.deepEqual(classify(-0.5),{status:"classified",phase:-0.5,quadrant:"между MC и ASC",mode:"только пророгация в последующие знаки"});
 assert.deepEqual(classify(0.5),{status:"classified",phase:0.5,quadrant:"между MC и DSC",mode:"пророгация в предшествующие и последующие знаки"});
 assert.equal(classify(1).status,"boundary");
 assert.equal(classify(-1).status,"boundary");
 assert.equal(classify(0).status,"boundary");
 assert.equal(classify(1.5).status,"outside-upper-quadrants");
 assert.equal(classify(-1.5).status,"outside-upper-quadrants");
 assert.equal(classify(NaN).status,"unsupported");
});
test("Ptolemy engine derives the eastern quadrant from negative hour angle",()=>{
 const ch=chart([body("SUN",225)]);
 ch.lat=0;ch.ramc=180;ch.obliquity=0;
 const result=life.calculatePtolemaicPrimaryDirections(ch,{status:"candidate",planet:{k:"SUN",lon:225}});
 assert.equal(result.status,"calculated");
 assert.ok(Math.abs(result.significatorPhase+0.5)<1e-8);
 assert.equal(result.prorogation.quadrant,"между MC и ASC");
 assert.equal(result.prorogation.mode,"только пророгация в последующие знаки");
});
test("Ptolemy distinguishes succeeding and preceding zodiacal signs independently of direct or converse motion",()=>{
 const classify=life.classifyPtolemaicZodiacalRelation;
 assert.deepEqual(classify(225,285),{status:"classified",distance:60,side:"succeeding",relation:"последующие знаки"});
 assert.deepEqual(classify(225,165),{status:"classified",distance:300,side:"preceding",relation:"предшествующие знаки"});
 assert.equal(classify(225,45).status,"boundary");
 assert.equal(classify(225,225).relation,"соединение");
 assert.equal(classify(NaN,10).status,"unsupported");
 const ch=chart([body("SUN",225),body("MARS",285),body("VEN",165)]);
 ch.lat=0;ch.ramc=180;ch.obliquity=0;
 const result=life.calculatePtolemaicPrimaryDirections(ch,{status:"candidate",planet:{k:"SUN",lon:225}});
 assert.ok(result.contacts.length>0);
 assert.ok(result.contacts.every(x=>x.zodiacalRelation&&["последующие знаки","предшествующие знаки","соединение","оппозиция: зодиакальная сторона неоднозначна"].includes(x.zodiacalRelation.relation)));
});
test("Ptolemy contact eligibility follows the significator's prorogation mode",()=>{
 const classify=life.classifyPtolemaicZodiacalRelation;
 const eligible=life.ptolemaicContactEligibility;
 const east=life.classifyPtolemaicProrogation(-0.5);
 const west=life.classifyPtolemaicProrogation(0.5);
 assert.equal(eligible(classify(225,285),east).status,"eligible");
 assert.equal(eligible(classify(225,165),east).status,"excluded");
 assert.equal(eligible(classify(225,285),west).status,"eligible");
 assert.equal(eligible(classify(225,165),west).status,"eligible");
 assert.equal(eligible(classify(225,45),east).status,"boundary");
 assert.equal(eligible(classify(225,225),east).status,"boundary");
});
test("Ptolemy final evaluator separates eligible, protected, excluded and conditional contacts",()=>{
 const base={prorogationEligibility:{status:"eligible"},anareticRule:{status:"candidate",rule:"square"},protection:{term:{status:"none"},beneficRays:[{status:"none"},{status:"none"}],latitude:{status:"not-assessed"}}};
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:90}).status,"candidate");
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:90,protection:{...base.protection,term:{status:"protected",ruler:"Юпитер"}}}).status,"impeded");
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:90,prorogationEligibility:{status:"excluded",reason:"wrong direction"}}).status,"excluded");
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:60,anareticRule:{status:"conditional",requiresAffliction:true,rule:"sextile needs affliction"}}).status,"conditional");
 assert.equal(life.evaluatePtolemaicContact({...base,aspect:120,anareticRule:{status:"conditional",shortAscension:true,rule:"short ascension trine"}}).status,"candidate");
 assert.deepEqual(life.summarizePtolemaicContacts([{ptolemaicAssessment:{status:"candidate"}},{ptolemaicAssessment:{status:"impeded"}}]).counts,{candidate:1,impeded:1,excluded:0,conditional:0,"not-assessed":0,"not-anaretic":0});
});
test("Ptolemy protection assessment separates benefic rays, terms and latitude",()=>{
 const chart={pos:[{k:"JUP",lon:104,lat:1},{k:"VEN",lon:104,lat:0},{k:"MARS",lon:14,lat:3}]};
 const hyleg={planet:{k:"SUN",lon:14,lat:1}},contact={planet:chart.pos[2],aspect:0,longitude:14};
 const result=life.assessPtolemaicProtection(chart,hyleg,contact);
 assert.equal(result.term.status,"none");
 assert.equal(result.beneficRays[0].status,"protected");
 assert.equal(result.beneficRays[1].status,"protected");
 assert.equal(result.latitude.status,"possible-impediment");
 const missing=life.assessPtolemaicProtection({pos:[]},hyleg,contact);
 assert.equal(missing.beneficRays[0].status,"not-assessed");
 assert.equal(missing.latitude.status,"not-assessed");
});
test("Ptolemy special sign relationships require exact equal distances from equinoctial or tropical points",()=>{
 const classify=life.classifyPtolemaicSpecialSignRelation;
 // 0° Taurus and 0° Pisces are both 30° from the Aries equinox.
 assert.deepEqual(classify(30,330).relations,["commanding-obeying"]);
 // 0° Gemini and 0° Leo are both 30° from the Cancer tropic.
 assert.deepEqual(classify(60,120).relations,["beholding-equal-power"]);
 // Same signs are not a special relation; matching sign names alone is insufficient.
 assert.equal(classify(35,65).status,"none");
 assert.equal(classify(35,335).status,"none");
 assert.equal(classify(65,125).status,"none");
 const sextile=life.classifyPtolemaicAnareticAspect("MARS",60,120,50,60);
 assert.equal(sextile.status,"candidate");
 assert.equal(sextile.requiresAffliction,false);
 assert.equal(sextile.specialSignRelation.relations[0],"beholding-equal-power");
 const ordinary=life.classifyPtolemaicAnareticAspect("MARS",60,155,50,95);
 assert.equal(ordinary.status,"conditional");
 assert.equal(ordinary.requiresAffliction,true);
});
test("Ptolemy does not assign long or short ascension at the equator",()=>{
 const classify=life.classifyPtolemaicAnareticAspect;
 const sextile=classify("MARS",60,155,0,95);
 assert.equal(sextile.status,"conditional");
 assert.equal(sextile.ascensionClass,"equal");
 assert.equal(sextile.longAscension,false);
 assert.equal(sextile.shortAscension,false);
 assert.equal(sextile.requiresAffliction,true);
 const trine=classify("SAT",120,300,0,180);
 assert.equal(trine.status,"conditional");
 assert.equal(trine.ascensionClass,"equal");
 assert.equal(trine.longAscension,false);
 assert.equal(trine.shortAscension,false);
});
test("Ptolemy anaretic aspects distinguish primary and conditional Saturn-Mars contacts",()=>{
 const classify=life.classifyPtolemaicAnareticAspect;
 assert.equal(classify("SAT",0,10,40).status,"candidate");
 assert.equal(classify("MARS",90,10,40).status,"candidate");
 assert.equal(classify("SAT",180,10,40).status,"candidate");
 const longSextile=classify("MARS",60,120,40);
 assert.equal(longSextile.status,"conditional");
 assert.equal(longSextile.longAscension,true);
 assert.equal(longSextile.requiresAffliction,true);
 const shortTrine=classify("SAT",120,300,40);
 assert.equal(shortTrine.status,"conditional");
 assert.equal(shortTrine.shortAscension,true);
 assert.equal(classify("VEN",90,10,40).status,"not-applicable");
});
test("Ptolemy API exposes the explicit name while preserving the legacy alias",()=>{
 assert.equal(life.calculatePtolemaicPrimaryDirections,life.calculatePlacidusPrimaryDirections);
 const result=life.calculatePtolemaicPrimaryDirections({lat:0,ramc:123,obliquity:23.4393,pos:[body("SUN",200)]},{status:"candidate",planet:{k:"SUN",lon:200}});
 assert.match(result.method,/Tetrabiblos III\.11/);
 assert.match(result.method,/1° = 1 солнечный год/);
});

test("Ptolemy Book III worked example reproduces the Alexandria Aries-to-Gemini arc",()=>{
 // Ashmand, Book III, Chapter XV: latitude 30°22′ N, obliquity 23°51′,
 // Aries on the Ascendant, Gemini as the succeeding place.
 // The tabular result is 45°05′ (45.0833°) of equatorial arc.
 const ch=chart([body("MERC",0)]);
 ch.lat=30+22/60;ch.ramc=270;ch.obliquity=23+51/60;
 const h={status:"candidate",planet:{k:"SUN",lon:0}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 const contact=result.contacts.find(x=>x.planet.k==="MERC"&&x.aspect===60&&x.ray===60&&x.direction==="прямая");
 assert.ok(contact,"the Aries-to-Gemini direct sextile must be found");
 assert.ok(Math.abs(contact.age-(45+5/60))<0.02,
  `Ptolemy's tabular arc 45°05′: received ${contact.age}°`);
});

test("Ptolemaic primary directions include all seven traditional promissors and return finite direct and converse arcs",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),body("JUP",80),body("VEN",10),body("MERC",20)]);
 ch.lat=0;ch.ramc=123;ch.obliquity=23.4393;
 const h={status:"candidate",planet:{k:"SUN",lon:200}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 assert.equal(result.status,"calculated");
 assert.ok(result.contacts.length>0);
 assert.ok(result.contacts.every(x=>Number.isFinite(x.age)&&x.age>0&&x.age<=120&&Number.isFinite(x.arc)));
 assert.ok(result.contacts.every(x=>["прямая","обратная"].includes(x.direction)));
 assert.deepEqual(result.promissors,["MOON","MERC","SUN","VEN","MARS","JUP","SAT"]);
 assert.ok(result.contacts.every(x=>result.promissors.includes(x.planet.k)));
 const contactKeys=result.contacts.map(x=>[x.planet.k,x.aspect,x.ray,x.direction,Math.round(x.age*1e6)].join(":"));
 assert.equal(new Set(contactKeys).size,contactKeys.length,"duplicate primary direction contacts must be removed");
 assert.match(result.method,/Птолемей/);
});
test("Ptolemaic primary directions reject missing geographic data",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("MARS",120)]);
 const result=life.calculatePtolemaicPrimaryDirections(ch,{status:"candidate",planet:{k:"SUN",lon:200}});
 assert.equal(result.status,"incomplete");
});

test("life timeline keeps primary directions distinct and converts their arcs to dates",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("JUP",80),body("VEN",10),body("MARS",120),body("SAT",250),body("MERC",20)]);
 ch.birth="1980-06-15";ch.lat=0;ch.ramc=123;ch.obliquity=23.4393;
 const ctx=life.calculateLifeContext(ch,null),h={status:"candidate",planet:{k:"SUN",lon:200}};
 const alc=life.calculateAlcocoden(ch,h,ctx),z=life.calculateZodiacalAnaretaDirections(ch,h,120);
 const primary=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 const timeline=life.calculateLifeTimeline(ch,ctx,h,alc,z,primary);
 const directed=timeline.markers.filter(x=>x.source==="primary-direction");
 assert.ok(directed.length>0);
 assert.ok(directed.every(x=>x.date&&x.category==="primary-direction"));
 assert.ok(timeline.convergences.every(x=>x.contacts.some(y=>y.startsWith("Первичная дирекция"))));
});

test("solar return search finds the nearest annual return even when the event is months from the birthday",()=>{
 const natal=100,birthJD=2450000,year=365.2422;
 const sunLonAtJD=jd=>((natal+360*(jd-birthJD)/year)%360+360)%360;
 const eventJD=birthJD+year*0.72;
 const found=life.findNearestSolarReturnJD(natal,eventJD,sunLonAtJD,185);
 assert.ok(Number.isFinite(found));
 assert.ok(Math.abs(found-birthJD-year)<0.001);
 assert.ok(Math.abs(found-eventJD)<185);
});
test("solar return search safely rejects invalid inputs and missing roots",()=>{
 assert.equal(life.findNearestSolarReturnJD(NaN,2450000,()=>0),null);
 assert.equal(life.findNearestSolarReturnJD(10,2450000,null),null);
 assert.equal(life.findNearestSolarReturnJD(10,2450000,()=>NaN),null);
});

test("Ptolemy opposition directions are not duplicated by the equivalent +180 and -180 rays",()=>{
 const ch=chart([body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),body("JUP",80),body("VEN",10),body("MERC",20)]);
 ch.lat=0;ch.ramc=123;ch.obliquity=23.4393;
 const h={status:"candidate",planet:{k:"SUN",lon:200}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 const opposition=result.contacts.filter(x=>x.aspect===180);
 const keys=opposition.map(x=>[x.planet.k,x.direction,x.age.toFixed(7)].join(":"));
 assert.equal(new Set(keys).size,keys.length);
});


test("cadent Alcocoden without detriment or fall receives middle years",()=>{
  const ch=chart([body("SUN",200),body("MOON",30),body("MARS",153.47),body("SAT",300),body("JUP",100),body("VEN",33),body("MERC",20)]);
  const ctx={day:true};
  const h={status:"candidate",planet:{k:"FORTUNE",lon:268.37}};
  const a=life.calculateAlcocoden(ch,h,ctx);
  assert.equal(a.status,"calculated");
  assert.equal(a.planet.k,"MARS");
  assert.equal(a.yearClass,"middle");
  assert.equal(a.baseYears,40.5);
  assert.equal(a.detriment,false);
  assert.equal(a.fall,false);
  assert.equal(a.cadent,true);
});

test("mixed-profile Alcocoden disables unverified aspect-to-time adjustments",()=>{
  const ch=chart([body("SUN",200),body("MOON",30),body("MARS",153.47),body("SAT",300),body("JUP",100),body("VEN",33),body("MERC",20)]);
  const h={status:"candidate",planet:{k:"FORTUNE",lon:268.37}};
  const a=life.calculateAlcocoden(ch,h,{day:true});
  assert.deepEqual(a.modifiers,[]);
  assert.equal(a.adjustmentYears,0);
  assert.equal(a.adjustedYears,a.baseYears);
  assert.equal(a.reliableForDisplay,true);
  assert.match(a.method,/аспектные поправки отключены/);
});

test("mixed-profile aspect scaling does not invent months for a benefic witness",()=>{
  const ch=chart([
    body("SUN",100),body("MOON",50),body("JUP",213.88),body("VEN",211.88),
    body("MARS",153.47),body("SAT",20),body("MERC",10)
  ]);
  const h={status:"candidate",planet:{k:"FORTUNE",lon:268.37}};
  const a=life.calculateAlcocoden(ch,h,{day:true});
  assert.equal(a.planet.k,"JUP");
  assert.equal(a.baseYears,79);
  assert.deepEqual(a.modifiers,[]);
  assert.equal(a.adjustedYears,79);
  assert.equal(a.adjustmentYears,0);
});

test("primary direction report summary keeps counts, order and truncation in one source",()=>{
 const contacts=[
  {age:2,direction:"прямая"},
  {age:3,direction:"обратная"},
  {age:4,direction:"прямая"},
  {age:5,direction:"обратная"},
  {age:6,direction:"прямая"}
 ];
 const summary=life.summarizePrimaryDirections({status:"calculated",contacts},3);
 assert.equal(summary.total,5);
 assert.equal(summary.directCount,3);
 assert.equal(summary.converseCount,2);
 assert.deepEqual(summary.shown,contacts.slice(0,3));
 assert.equal(summary.truncated,true);
 assert.equal(summary.limit,3);
});
test("primary direction report summary preserves non-calculated statuses without fake contacts",()=>{
 for(const status of ["incomplete","unsupported","none"]){
  const summary=life.summarizePrimaryDirections({status,reason:"Тест",contacts:[{direction:"прямая"}]});
  assert.equal(summary.status,status);
  assert.equal(summary.total,0);
  assert.equal(summary.directCount,0);
  assert.equal(summary.converseCount,0);
  assert.equal(summary.shown.length,0);
  assert.equal(summary.truncated,false);
  assert.equal(summary.reason,"Тест");
 }
});
test("traditional profile comparison preserves Lilly and Biruni outputs without a combined value",()=>{
 const lilly={hyleg:{status:"candidate",planet:{k:"SUN"}},alcocoden:{status:"calculated",reliableForDisplay:true,selectionMode:"witnessed",baseYears:40.5,yearClass:"middle",planet:{k:"JUP"}}};
 const biruni={hyleg:{status:"candidate",planet:{k:"MOON"}},alcocoden:{status:"calculated",tableNumber:39.5,numberClassLabel:"среднее",kadhkhudaHouse:5,kadhkhudaHouseType:"последующий",planet:{k:"VEN"}}};
 const directions={status:"calculated",contacts:[{},{}]};
 const result=life.compareTraditionalProfiles(lilly,biruni,directions,{status:"calculated",contacts:[{}]});
 assert.equal(result.status,"compared");
 assert.equal(result.lilly.hyleg,"SUN");
 assert.equal(result.lilly.alcocoden.value,40.5);
 assert.equal(result.biruni.hyleg,"MOON");
 assert.equal(result.biruni.kadhkhuda.value,39.5);
 assert.equal(result.biruni.kadhkhuda.timeUnit,"не определена");
 assert.equal(result.lilly.primaryDirectionCount,2);
 assert.equal(result.biruni.primaryDirectionCount,1);
 assert.equal(result.commonValue,null);
});
test("traditional profile comparison does not expose Lilly fallback as a valid year result",()=>{
 const result=life.compareTraditionalProfiles(
  {hyleg:{status:"candidate",planet:{k:"SUN"}},alcocoden:{status:"calculated",selectionMode:"fallback-no-witness",reliableForDisplay:false,selectionNote:"Аспектного свидетеля нет."}},
  {hyleg:{status:"none"},alcocoden:{status:"fallback",reason:"Хилег не найден."}},
  {status:"none",contacts:[]},{status:"none",contacts:[]}
 );
 assert.equal(result.lilly.alcocoden.status,"unavailable");
 assert.equal(result.biruni.kadhkhuda.status,"fallback");
 assert.equal(result.lilly.primaryDirectionStatus,"none");
 assert.equal(result.biruni.primaryDirectionStatus,"none");
 assert.equal(result.lilly.primaryDirectionCount,0);
 assert.equal(result.biruni.primaryDirectionCount,0);
 assert.equal(result.commonValue,null);
});
test("life-potential synthesis counts independent method families, not repeated markers",()=>{
  const timeline={status:"calculated",markers:[
    {source:"alcocoden-alternative",age:15,label:"minor"},
    {source:"alcocoden",age:40.5,label:"alcocoden"},
    {source:"primary-direction",age:40.9,label:"primary"},
    {source:"zodiacal-direction",age:41.2,label:"symbolic"},
    {source:"primary-direction",age:60,label:"primary2"}
  ]};
  const result=life.calculateLifePotentialSynthesis(timeline,{});
  assert.equal(result.status,"calculated");
  assert.equal(result.convergent.length,1);
  assert.equal(result.convergent[0].methodFamilyCount,3);
  assert.deepEqual(new Set(result.convergent[0].families),new Set(["alcocoden","primary-direction","zodiacal-direction"]));
});


test("combined dignity score adds rulership, exaltation and term points",()=>{
  const mercury=life.dignityRulers(153.47,true).find(x=>x.index===1);
  assert.equal(mercury.rank,5);
  assert.equal(mercury.score,11);
  assert.ok(mercury.kind.includes("обитель"));
  assert.ok(mercury.kind.includes("экзальтация"));
  assert.ok(mercury.kind.includes("терм"));
});


test("mixed-profile Full Moon Hyleg uses the luminary above the horizon",()=>{
 const ch=chart([body("SUN",0),body("MOON",180),body("MARS",80),body("SAT",250),body("JUP",100),body("VEN",30),body("MERC",20)],0);
 ch.ramc=180;ch.lat=0;ch.obliquity=0;
 const result=life.calculateLifeAnalysis(ch,{jd:ch.jd,type:"Полнолуние",longitude:0},()=>2);
 assert.equal(result.life.syzygy.longitude,180);
 assert.equal(result.life.syzygy.selectedLuminary,"Луна");
 assert.match(result.life.syzygy.selectionNote,/светила над горизонтом/);
});

test("symbolic year display rejects zero and values above 120",()=>{
 assert.equal(life.reliableSymbolicYearValue(0),false);
 assert.equal(life.reliableSymbolicYearValue(-1),false);
 assert.equal(life.reliableSymbolicYearValue(120),true);
 assert.equal(life.reliableSymbolicYearValue(120.01),false);
});

test("Ptolemy semi-arc directions agree with an independent signed semi-arc reference",()=>{
 const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
 const wrap=x=>(x%360+360)%360;
 const signed=x=>((x+180)%360+360)%360-180;
 const eq=(lon,eps)=>{
  const l=rad(wrap(lon)),e=rad(eps);
  return{
   ra:wrap(deg(Math.atan2(Math.sin(l)*Math.cos(e),Math.cos(l)))),
   dec:deg(Math.asin(Math.max(-1,Math.min(1,Math.sin(e)*Math.sin(l)))))
  };
 };
 const referenceArc=(promLon,sigLon,ramc,latitude,obliquity)=>{
  const p=eq(promLon,obliquity),s=eq(sigLon,obliquity);
  const ad=dec=>deg(Math.asin(Math.tan(rad(dec))*Math.tan(rad(latitude))));
  const pDsa=90+ad(p.dec),pNsa=90-ad(p.dec);
  const sDsa=90+ad(s.dec),sNsa=90-ad(s.dec);
  const sigAbove=Math.abs(signed(ramc-s.ra))<=sDsa;
  const meridian=sigAbove?ramc:wrap(ramc+180);
  const pSemi=sigAbove?pDsa:pNsa,sSemi=sigAbove?sDsa:sNsa;
  let pDistance=signed(p.ra-meridian);
  const sDistance=signed(s.ra-meridian);
  if(pDistance<sDistance)pDistance+=360;
  return wrap((pDistance/pSemi-sDistance/sSemi)*pSemi);
 };
 const fixtures=[
  {lat:0,ramc:123,obliquity:23.4393},
  {lat:23.5,ramc:211,obliquity:23.4393},
  {lat:47.5,ramc:123,obliquity:23.4393},
  {lat:-35,ramc:287,obliquity:23.4393},
  {lat:60,ramc:42,obliquity:23.4393}
 ];
 for(const fixture of fixtures){
  const ch=chart([
   body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),
   body("JUP",80),body("VEN",10),body("MERC",20)
  ]);
  Object.assign(ch,fixture);
  const h={status:"candidate",planet:{k:"SUN",lon:200}};
  const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
  assert.equal(result.status,"calculated");
  assert.ok(result.contacts.length>0,`no contacts at latitude ${fixture.lat}`);
  for(const contact of result.contacts){
   const expected=contact.direction==="прямая"
    ?referenceArc(contact.longitude,h.planet.lon,ch.ramc,ch.lat,ch.obliquity)
    :referenceArc(h.planet.lon,contact.longitude,ch.ramc,ch.lat,ch.obliquity);
   assert.ok(Math.abs(contact.age-expected)<1e-7,
    `lat ${fixture.lat}: ${contact.planet.k} ${contact.aspect}° ${contact.direction}: ${contact.age} != ${expected}`);
  }
 }
});

test("Ptolemy direct and classical converse directions coincide at the equator",()=>{
 const ch=chart([
  body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),
  body("JUP",80),body("VEN",10),body("MERC",20)
 ]);
 ch.lat=0;ch.ramc=123;ch.obliquity=23.4393;
 const h={status:"candidate",planet:{k:"SUN",lon:200}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 assert.ok(result.contacts.length>0);
 for(const direct of result.contacts.filter(x=>x.direction==="прямая")){
  const converse=result.contacts.find(x=>x.planet.k===direct.planet.k&&x.aspect===direct.aspect&&x.ray===direct.ray&&x.direction==="обратная");
  if(converse)assert.ok(Math.abs(direct.age-converse.age)<1e-7,
   `${direct.planet.k} ${direct.aspect}°: direct ${direct.age} != classical converse ${converse.age}`);
 }
});

test("Ptolemy direct and classical converse preserve their own semi-arc phases away from the equator",()=>{
 const ch=chart([
  body("SUN",200),body("MOON",30),body("MARS",120),body("SAT",250),
  body("JUP",80),body("VEN",10),body("MERC",20)
 ]);
 ch.lat=47.5;ch.ramc=123;ch.obliquity=23.4393;
 const h={status:"candidate",planet:{k:"SUN",lon:200}};
 const result=life.calculatePtolemaicPrimaryDirections(ch,h,{maxAge:120});
 const rad=x=>x*Math.PI/180,deg=x=>x*180/Math.PI;
 const wrap=x=>(x%360+360)%360;
 const signed=x=>((x+180)%360+360)%360-180;
 const phase=(lon,ramc)=>{
  const l=rad(wrap(lon)),e=rad(ch.obliquity),phi=rad(ch.lat);
  const ra=wrap(deg(Math.atan2(Math.sin(l)*Math.cos(e),Math.cos(l))));
  const dec=deg(Math.asin(Math.max(-1,Math.min(1,Math.sin(e)*Math.sin(l)))));
  const ad=deg(Math.asin(Math.tan(rad(dec))*Math.tan(phi)));
  const dsa=90+ad,nsa=90-ad,hour=signed(ramc-ra);
  if(Math.abs(hour)<=dsa)return hour/dsa;
  return Math.sign(hour)*(1+(Math.abs(hour)-dsa)/nsa);
 };
 const sigPhase=phase(h.planet.lon,ch.ramc);
 assert.ok(result.contacts.length>0);
 for(const contact of result.contacts){
  const targetRAMC=wrap(ch.ramc+contact.arc);
  if(contact.direction==="прямая"){
   const targetPhase=phase(contact.longitude,targetRAMC);
   assert.ok(Math.abs(targetPhase-sigPhase)<1e-7,
    `${contact.planet.k} ${contact.aspect}° direct: ${targetPhase} != ${sigPhase}`);
  }else{
   const promPhase=phase(contact.longitude,ch.ramc);
   const targetSigPhase=phase(h.planet.lon,targetRAMC);
   assert.ok(Math.abs(targetSigPhase-promPhase)<1e-7,
    `${contact.planet.k} ${contact.aspect}° converse: ${targetSigPhase} != ${promPhase}`);
  }
 }
});

test("Biruni near-angle allowance is marked provisional while aphetic houses remain explicit",()=>{
 const ch=chart([body("SUN",10),body("MOON",190)],0);
 assert.equal(life.biruniAphetic({lon:0,house:1},ch),true);
 assert.equal(life.biruniAphetic({lon:180,house:7},ch),true);
 assert.equal(life.biruniAphetic({lon:24,house:1},ch),true);
 assert.equal(life.biruniAphetic({lon:156,house:7},ch),true);
 assert.equal(life.biruniAphetic({lon:250,house:9},ch),true);
 assert.equal(life.biruniAphetic({lon:310,house:11},ch),true);
});

test("Biruni profile returns an explicit incomplete status when the chart lacks required data",()=>{
 assert.equal(life.calculateBiruniLifeAnalysis(null,null).status,"incomplete");
 assert.equal(life.calculateBiruniLifeAnalysis({pos:[],houses,ASC:0},null).status,"incomplete");
});
test("Biruni checks the lord of the time first and accepts it only with an aphetic place and a dignity witness",()=>{
 const ch=chart([
  body("SUN",200),body("MOON",30),body("VEN",280),body("SAT",100),
  body("JUP",150),body("MARS",250),body("MERC",180)
 ],0);
 ch.timeLord="VEN";
 const result=life.calculateBiruniLifeAnalysis(ch,null);
 assert.equal(result.status,"calculated");
 assert.equal(result.hyleg.kind,"Владыка планетарного часа");
 assert.equal(result.hyleg.planet.k,"VEN");
 assert.equal(result.trace.find(x=>x.candidate==="Владыка планетарного часа").accepted,true);
 assert.ok(result.hyleg.witnesses.some(x=>x.planet.k==="SAT"));
 assert.ok(result.alcocoden.friendly.every(x=>x.operation==="не применено: единица времени не определена"));
 assert.ok(result.alcocoden.inimical.every(x=>x.operation==="не применено: единица времени не определена"));
});

test("Biruni profile does not invent a Kadhkhuda or tabular number when no Hyleg is found",()=>{
 const ch=chart([body("SUN",10),body("MOON",190)],0);
 const result=life.calculateBiruniLifeAnalysis(ch,null);
 assert.equal(result.status,"no-hyleg");
 assert.equal(result.hyleg.status,"none");
 assert.equal(result.alcocoden.status,"fallback");
 assert.deepEqual(result.alcocoden.fortunes,[]);
 assert.equal(result.alcocoden.baseValue,undefined);
 assert.equal(result.alcocoden.tableNumber,undefined);
});
test("Biruni planetary hour requires a valid IANA timezone and geographic coordinates",()=>{
 const base={jd:2451545,lat:50.11,lon:8.68,timeZone:"Europe/Berlin"};
 for(const chartInput of [
  {...base,timeZone:""},
  {...base,timeZone:"Not/A_Timezone"},
  {...base,lat:90.1},
  {...base,lat:-90.1},
  {...base,lon:180.1},
  {...base,lon:-180.1}
 ]){
  assert.equal(life.calculatePlanetaryHour(chartInput).status,"incomplete");
 }
});
test("Biruni planetary hour uses the local calendar weekday across UTC midnight",()=>{
 const jd=2440587.5+Date.parse("2024-06-20T23:30:00Z")/86400000;
 const result=life.calculatePlanetaryHour({jd,lat:50.11,lon:8.68,timeZone:"Europe/Berlin"});
 assert.equal(result.status,"calculated");
 assert.equal(result.weekdayIndex,4);
 assert.equal(result.weekdayLord,"JUP");
 assert.equal(result.timeZone,"Europe/Berlin");
 assert.equal(result.segment,"night");
 assert.ok(result.hourNumber>=1&&result.hourNumber<=12);
 assert.ok(result.endJD>result.startJD);
});
test("Biruni planetary hour distinguishes day and night planetary-hour numbering",()=>{
 const make=iso=>2440587.5+Date.parse(iso)/86400000;
 const base={lat:50.11,lon:8.68,timeZone:"Europe/Berlin"};
 const day=life.calculatePlanetaryHour({...base,jd:make("2024-06-21T10:00:00Z")});
 const night=life.calculatePlanetaryHour({...base,jd:make("2024-06-21T00:00:00Z")});
 assert.equal(day.status,"calculated");
 assert.equal(day.segment,"day");
 assert.equal(day.weekdayLord,"VEN");
 assert.ok(day.planetaryHourNumber>=1&&day.planetaryHourNumber<=12);
 assert.equal(night.status,"calculated");
 assert.equal(night.segment,"night");
 assert.equal(night.weekdayLord,"JUP");
 assert.ok(night.planetaryHourNumber>=13&&night.planetaryHourNumber<=24);
 assert.ok(day.endJD>day.startJD);
 assert.ok(night.endJD>night.startJD);
});
test("Biruni planetary hour handles the local daylight-saving transition without changing the pre-sunrise weekday",()=>{
 const jd=2440587.5+Date.parse("2024-03-31T02:30:00Z")/86400000;
 const result=life.calculatePlanetaryHour({jd,lat:50.11,lon:8.68,timeZone:"Europe/Berlin"});
 assert.equal(result.status,"calculated");
 assert.equal(result.timeZone,"Europe/Berlin");
 assert.equal(result.segment,"night");
 assert.equal(result.weekdayIndex,6);
 assert.equal(result.weekdayLord,"SAT");
 assert.ok(result.hourNumber>=1&&result.hourNumber<=12);
});
test("Biruni planetary hour reports unavailable at a latitude with no ordinary sunrise or sunset",()=>{
 const jd=2440587.5+Date.parse("2024-06-21T12:00:00Z")/86400000;
 const result=life.calculatePlanetaryHour({jd,lat:89.9,lon:0,timeZone:"UTC"});
 assert.equal(result.status,"unavailable");
 assert.match(result.reason,/восход\/заход не определяются/);
});

test("Biruni Kadhkhuda strength assessment reports source-based factors without inventing a score",()=>{
 const ch=chart([body("SUN",10),body("MOON",230),body("MERC",165,true),body("JUP",45),body("VEN",300),body("MARS",90),body("SAT",270)]);
 const assessment=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),null,true);
 assert.equal(assessment.house,6);
 assert.equal(assessment.houseType,"падающий");
 assert.equal(assessment.direct,false);
 assert.equal(assessment.underBeams,false);
 assert.ok(assessment.positive.includes("вне лучей Солнца"));
 assert.ok(assessment.negative.includes("ретроградность"));
 assert.ok(assessment.negative.includes("падающий дом"));
 assert.equal(assessment.score,undefined);
 assert.ok(assessment.notAssessed.includes("скорость и её увеличение"));
 assert.match(assessment.interpretation,/не задаёт числовых весов/);
 assert.match(assessment.thresholdNote,/рабочие астрологические критерии/);
});


test("Biruni §447 keeps Abu al-Qasim and Hindu friendship tables distinct and directional",()=>{
 const aq=life.biruni447Relation(null,"SAT","VEN","abul-qasim");
 assert.equal(aq.relation,"первая ищет дружбу");
 const aqReverse=life.biruni447Relation(null,"VEN","SAT","abul-qasim");
 assert.equal(aqReverse.relation,"первая предлагает дружбу");
 const hindu=life.biruni447Relation(null,"SAT","VEN","hindu");
 assert.equal(hindu.relation,"дружба");
 const hinduOpposite=life.biruni447Relation(null,"SUN","VEN","hindu");
 assert.equal(hinduOpposite.relation,"вражда");
});

test("Biruni relationship audit keeps three §447 systems separate and never auto-judges an aspect",()=>{
 const ch=chart([body("SUN",120),body("MOON",20),body("MERC",165),body("VEN",200),body("MARS",90),body("JUP",45),body("SAT",270)]);
 const audit=life.biruniRelationshipAudit(ch,ch.pos.find(p=>p.k==="SAT"),null);
 assert.equal(audit.length,6);
 const venus=audit.find(x=>x.planet.k==="VEN");
 assert.equal(venus.systems.length,3);
 assert.deepEqual(venus.systems.map(x=>x.system),["abul-qasim","hindu","domicile"]);
 assert.equal(venus.automaticJudgement,false);
 assert.equal(venus.systems[0].relation,"первая ищет дружбу");
 assert.equal(venus.systems[1].relation,"дружба");
 assert.equal(venus.systems[2].relation,"не установлена");
});

test("Biruni §447 domicile enmity uses the directed twelfth-sign rule",()=>{
 const ch=chart([body("SUN",120),body("MOON",20),body("MERC",165),body("VEN",200),body("MARS",90),body("JUP",45),body("SAT",270)]);
 const hostile=life.biruni447Relation(ch,"SUN","MERC","domicile");
 assert.equal(hostile.relation,"вражда");
 assert.deepEqual(hostile.evidence,[5]);
 const neutral=life.biruni447Relation(ch,"SAT","MERC","domicile");
 assert.equal(neutral.relation,"не установлена");
});


test("Biruni §447 relationship audit excludes lunar nodes from planetary friendship tables",()=>{
 const ch=chart([body("SUN",120),body("MOON",20),body("MERC",165),body("VEN",200),body("MARS",90),body("JUP",45),body("SAT",270),body("NORTH_NODE",15),body("SOUTH_NODE",195)]);
 const audit=life.biruniRelationshipAudit(ch,ch.pos.find(p=>p.k==="SAT"),null);
 assert.equal(audit.some(x=>x.planet.k==="NORTH_NODE"||x.planet.k==="SOUTH_NODE"),false);
 assert.equal(audit.length,6);
});

test("Biruni Hyleg responds to a one-minute Ascendant shift at the provisional near-angle boundary",()=>{
 const makeChart=minutes=>{
  const asc=minutes*0.25;
  const cusps=houses.map(x=>(x+asc)%360);
  const ch=chart([
   body("SUN",145.1),body("MOON",190),body("VEN",25.1),
   body("MARS",220),body("JUP",300),body("SAT",80),body("MERC",250)
  ],asc,cusps);
  ch.timeLord="VEN";
  return ch;
 };
 const before=life.calculateBiruniLifeAnalysis(makeChart(0),null,()=>8);
 const after=life.calculateBiruniLifeAnalysis(makeChart(1),null,()=>8);
 assert.equal(before.status,"calculated");
 assert.equal(before.trace[0].candidate,"Владыка планетарного часа");
 assert.equal(before.trace[0].aphetic,false);
 assert.equal(before.hyleg.kind,"Асцендент");
 assert.equal(after.status,"calculated");
 assert.equal(after.hyleg.kind,"Владыка планетарного часа");
 assert.equal(after.hyleg.planet.k,"VEN");
 assert.equal(after.trace[0].aphetic,true);
 assert.ok(after.hyleg.witnesses.some(w=>w.planet.k==="SUN"&&w.aspect===120));
});


test("Biruni §437 uses its own least, mean and great planetary numbers, not the generic years table",()=>{
 assert.deepEqual(life.BIRUNI_YEARS,{
  SAT:{minor:25,middle:33.5,greater:108},
  JUP:{minor:50,middle:43,greater:57},
  MARS:{minor:12,middle:45,greater:79},
  SUN:{minor:13,middle:40,greater:66},
  VEN:{minor:19,middle:39,greater:120},
  MERC:{minor:8,middle:45,greater:82},
  MOON:{minor:20,middle:48,greater:76}
 });
 assert.equal(life.BIRUNI_YEARS.MERC.minor,8);
 assert.equal(life.BIRUNI_YEARS.MOON.minor,20);
});


test("Biruni §512 does not mark a non-increasing northern latitude as adverse",()=>{
 const ch=chart([
  {...body("SUN",120),spd:0.98},body("MOON",210),
  {...body("MERC",70),spd:1.2,spdBefore:1.1,spdAfter:1.0,lat:2,latBefore:2.1,latAfter:2.0},
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),undefined,true);
 assert.equal(result.northLatitudeIncreasing,false);
 assert.equal(result.southLatitudeDecreasing,null);
 assert.ok(!result.negative.includes("северная широта не увеличивается"));
});

test("Biruni §512 includes a benefic receiving the Kadhkhuda by dignity",()=>{
 const ch=chart([
  {...body("SUN",120),spd:0.98},body("MOON",210),
  {...body("MERC",70),spd:1.2,spdBefore:1.1,spdAfter:1.2,lat:1,latBefore:1,latAfter:1},
  body("VEN",80),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),undefined,true);
 assert.equal(result.beneficReceptions.length,1);
 assert.equal(result.beneficReceptions[0].planet,"VEN");
 assert.equal(result.beneficReceptions[0].receptionApplicationVerified,false);
 assert.ok(result.positive.includes("рецепция Кадхкуды благоприятными планетами"));
});

test("Biruni §512 records decreasing south latitude as an adverse testimony",()=>{
 const ch=chart([
  {...body("SUN",120),spd:0.98},body("MOON",210),
  {...body("MERC",70),spd:1.2,spdBefore:1.1,spdAfter:1.0,lat:-2,latBefore:-1.9,latAfter:-1.8},
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),undefined,true);
 assert.equal(result.southLatitudeDecreasing,true);
 assert.ok(result.negative.includes("южная широта уменьшается по величине"));
});

test("Biruni §512 marks a hard luminary aspect adverse only when the luminary does not receive the Kadhkhuda",()=>{
 const ch=chart([
  body("SUN",160),body("MOON",210),body("MERC",70),
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),null,true);
 assert.equal(result.luminaryContacts.length,1);
 assert.equal(result.luminaryContacts[0].planet,"SUN");
 assert.equal(result.luminaryContacts[0].aspect,90);
 assert.equal(result.luminaryContacts[0].receptionByLuminary,false);
 assert.ok(result.negative.includes("соединение/жёсткий аспект со светилом без рецепции"));
});

test("Biruni §512 records luminary reception without automatically calling the hard aspect favourable",()=>{
 const ch=chart([
  body("SUN",220),body("MOON",210),body("MERC",130),
  body("VEN",250),body("MARS",300),body("JUP",180),body("SAT",240)
 ]);
 const result=life.assessBiruniKadhkhudaStrength(ch,ch.pos.find(p=>p.k==="MERC"),null,true);
 const contact=result.luminaryContacts.find(x=>x.planet==="SUN");
 assert.equal(contact.aspect,90);
 assert.equal(contact.receptionByLuminary,true);
 assert.ok(!result.negative.includes("соединение/жёсткий аспект со светилом без рецепции"));
 assert.ok(result.notAssessed.some(x=>x.includes("рецепция светила подтверждена")));
});


test("Lilly and Biruni primary directions expose their closest age convergence without merging methods",()=>{
 const contact=(age,planet,aspect,direction)=>({age,planet:{k:planet,n:planet},aspect,direction});
 const lilly={status:"calculated",contacts:[contact(8.39,"SUN",90,"обратная"),contact(18,"VEN",60,"прямая")]};
 const biruni={status:"calculated",contacts:[contact(7.88,"MARS",0,"обратная"),contact(25,"SAT",120,"прямая")]};
 const compared=life.compareTraditionalProfiles(
  {hyleg:{status:"candidate",planet:{k:"JUP"}},alcocoden:{status:"unavailable"}},
  {hyleg:{status:"candidate",planet:{k:"SAT"}},alcocoden:{status:"unavailable"}},
  lilly,biruni
 );
 assert.equal(Number(compared.closestPrimaryDirectionConvergence.difference.toFixed(2)),0.51);
 assert.equal(compared.closestPrimaryDirectionConvergence.lillyAge,8.39);
 assert.equal(compared.closestPrimaryDirectionConvergence.biruniAge,7.88);
 assert.equal(compared.primaryDirectionConvergences.length,1);
 assert.equal(compared.commonValue,null);
});
