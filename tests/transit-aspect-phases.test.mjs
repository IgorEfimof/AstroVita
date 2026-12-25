import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { aspectMotion } from "../astro-engine/aspects.js";

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing ${name}`);
  const open = source.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}" && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`unclosed function ${name}`);
}

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const aspectFunction = extractFunction(html, "aspectsOf");
const phaseGroupsFunction = extractFunction(html, "transitPhaseGroups");
const areaFocusFunction = extractFunction(html, "clientAreaFocus");

function runAspects(A, B, selectedMode = "transit") {
  B.timing = selectedMode;
  const context = {
    AstroAspects: { aspectMotion },
    nodeAspectsEnabled: true,
    DEF_ASPECTS: [{ deg: 90, sym: "□" }],
    orbFor: () => 10
  };
  vm.runInNewContext(aspectFunction, context);
  return context.aspectsOf(A, B);
}

test("transit phase treats the natal point as stationary, regardless of birth speed", () => {
  const natal = { pos: [{ k: "MARS", lon: 0, spd: 13 }] };
  const transit = { timing: "transit", pos: [{ k: "SUN", lon: 87, spd: 1 }] };
  const [actual] = runAspects(natal, transit);
  const expected = aspectMotion({ lon: 0, spd: 0 }, { lon: 87, spd: 1 }, 90);
  assert.equal(actual.motion, "applying");
  assert.equal(actual.motion, expected.motion);
  assert.equal(actual.applying, true);
});

test("near-peak flag does not overwrite the applying phase or claim exactness", () => {
  const natal = { pos: [{ k: "MARS", lon: 0, spd: -9 }] };
  const transit = { timing: "transit", pos: [{ k: "SUN", lon: 89.2, spd: 1 }] };
  const [actual] = runAspects(natal, transit);
  assert.equal(actual.motion, "applying");
  assert.equal(actual.nearExact, true);
});

test("separating phase remains separating when the peak is close behind", () => {
  const natal = { pos: [{ k: "MARS", lon: 0, spd: 20 }] };
  const transit = { timing: "transit", pos: [{ k: "SUN", lon: 90.8, spd: 1 }] };
  const [actual] = runAspects(natal, transit);
  assert.equal(actual.motion, "separating");
  assert.equal(actual.nearExact, true);
});

test("natal chart still uses both natal planetary speeds", () => {
  const natal = { pos: [{ k: "MARS", lon: 0, spd: 13 }] };
  const second = { pos: [{ k: "SUN", lon: 87, spd: 1 }] };
  const [actual] = runAspects(natal, second, "natal");
  assert.equal(actual.motion, aspectMotion(natal.pos[0], second.pos[0], 90).motion);
  assert.equal(actual.nearExact, false);
});


function runPhaseGroups(found) {
  const context = {};
  vm.runInNewContext(phaseGroupsFunction, context);
  return JSON.parse(JSON.stringify(context.transitPhaseGroups(found)));
}

test("near-peak applying and separating aspects move into current attention without losing phase", () => {
  const groups = runPhaseGroups([
    { motion: "separating", nearExact: false, id: "past" },
    { motion: "separating", nearExact: true, id: "peak-past" },
    { motion: "exact", nearExact: false, id: "exact" },
    { motion: "applying", nearExact: true, id: "peak-next" },
    { motion: "applying", nearExact: false, id: "future" }
  ]);
  assert.deepEqual(groups.map(g => g.items.map(x => x.id)), [
    ["past"], ["peak-past", "exact", "peak-next"], ["future"]
  ]);
});


test("transit narrative separates the occupied life area from additionally ruled areas", () => {
  const context = {
    area: "личный заработок и бюджет",
    managed: ["профессия и репутация", "личный заработок и бюджет"]
  };
  const sandbox = { clientJoinAreas: items => [...new Set(items.filter(Boolean))].join(" и ") };
  vm.runInNewContext(areaFocusFunction, sandbox);
  const result = sandbox.clientAreaFocus(context);
  assert.match(result, /в первую очередь — личный заработок и бюджет/);
  assert.match(result, /дополнительно связаны профессия и репутация/);
  assert.equal((result.match(/личный заработок и бюджет/g) || []).length, 1);
});

test("transit narrative does not invent a secondary life area when none is ruled", () => {
  const sandbox = { clientJoinAreas: items => items.join(" и ") };
  vm.runInNewContext(areaFocusFunction, sandbox);
  assert.equal(
    sandbox.clientAreaFocus({ area: "отношения и договоры", managed: [] }),
    "в первую очередь — отношения и договоры"
  );
});

const transitAdviceFunction = extractFunction(html, "clientTransitAdvice");

test("transit advice gives concrete steps for money and career", () => {
  const sandbox = {};
  vm.runInNewContext(transitAdviceFunction, sandbox);
  const advice = sandbox.clientTransitAdvice({ house: 2 }, { house: 10 }, 90);
  assert.match(advice, /ожидаемый доход/);
  assert.match(advice, /оплату/);
  assert.match(advice, /полномочия/);
  assert.match(advice, /сроки/);
});

test("transit advice gives concrete steps for work and home", () => {
  const sandbox = {};
  vm.runInNewContext(transitAdviceFunction, sandbox);
  const advice = sandbox.clientTransitAdvice({ house: 6 }, { house: 4 }, 180);
  assert.match(advice, /рабочий график/);
  assert.match(advice, /домашними обязанностями/);
  assert.match(advice, /нагрузку/);
});

test("transit advice uses a grounded fallback for an unmapped pair", () => {
  const sandbox = {};
  vm.runInNewContext(transitAdviceFunction, sandbox);
  const advice = sandbox.clientTransitAdvice({ house: 1 }, { house: 11 }, 90);
  assert.match(advice, /приоритетно/);
  assert.match(advice, /сроки/);
  assert.match(advice, /обязанности/);
});

const natalConclusionFunction = extractFunction(html, "clientNatalConclusion");

function runNatalConclusion(planets) {
  const sandbox = {
    clientHouse: p => p.house,
    clientJoinAreas: items => [...new Set(items.filter(Boolean))].join(" и "),
    CLIENT_LIFE_AREAS: [
      "личные решения", "личный заработок и бюджет", "документы и обучение",
      "дом и семья", "дети и творчество", "работа и обязанности",
      "отношения и договоры", "общие деньги и долги", "образование и право",
      "профессия и репутация", "коллективы и планы", "завершение дел и ограничения"
    ],
    clientSign: () => 0,
    PLANETS: {},
    MOD_SIGN_RULER: []
  };
  vm.runInNewContext(natalConclusionFunction, sandbox);
  return sandbox.clientNatalConclusion({ pos: planets, ASC: 0 });
}

test("natal conclusion identifies the life area with the strongest planetary concentration", () => {
  const result = runNatalConclusion([
    { k: "SUN", house: 2 }, { k: "MOON", house: 2 },
    { k: "MARS", house: 10 }, { k: "VEN", house: 7 }
  ]);
  assert.match(result, /личный заработок и бюджет/);
  assert.match(result, /учёт доходов, расходов/);
  assert.doesNotMatch(result, /профессия и репутация/);
});

test("natal conclusion changes when the chart's strongest house changes", () => {
  const money = runNatalConclusion([
    { k: "SUN", house: 2 }, { k: "MOON", house: 2 }, { k: "MARS", house: 10 }
  ]);
  const career = runNatalConclusion([
    { k: "SUN", house: 10 }, { k: "MOON", house: 10 }, { k: "MARS", house: 2 }
  ]);
  assert.match(money, /личный заработок и бюджет/);
  assert.match(career, /профессия и репутация/);
  assert.notEqual(money, career);
});

const natalHouseStepFunction = extractFunction(html, "clientNatalHouseStep");

test("natal house guidance gives concrete actions for money, work and relationships", () => {
  const sandbox = {};
  vm.runInNewContext(natalHouseStepFunction, sandbox);
  assert.match(sandbox.clientNatalHouseStep(2), /личный бюджет/);
  assert.match(sandbox.clientNatalHouseStep(6), /объём задач/);
  assert.match(sandbox.clientNatalHouseStep(7), /ожидания, границы/);
});

test("natal house guidance covers all twelve life areas", () => {
  const sandbox = {};
  vm.runInNewContext(natalHouseStepFunction, sandbox);
  for (let house = 1; house <= 12; house++) {
    assert.ok(sandbox.clientNatalHouseStep(house).length > 40, `missing practical guidance for house ${house}`);
  }
});

const natalPlanetConditionFunction = extractFunction(html, "clientNatalPlanetCondition");

test("natal planet condition explains both essential dignity and house strength", () => {
  const sandbox = {
    traditionalLifeContext: () => ({ sect: "Дневная" }),
    essentialDignityScore: () => 5,
    clientHouse: () => 10
  };
  vm.runInNewContext(natalPlanetConditionFunction, sandbox);
  const text = sandbox.clientNatalPlanetCondition({ k: "SUN", rx: false }, {});
  assert.match(text, /в обители/);
  assert.match(text, /угловом доме/);
  assert.doesNotMatch(text, /ретроградна/);
});

test("natal planet condition describes retrograde motion as a need to review", () => {
  const sandbox = {
    traditionalLifeContext: () => ({ sect: "Ночная" }),
    essentialDignityScore: () => 0,
    clientHouse: () => 6
  };
  vm.runInNewContext(natalPlanetConditionFunction, sandbox);
  const text = sandbox.clientNatalPlanetCondition({ k: "MERC", rx: true }, {});
  assert.match(text, /не стоит считать автоматически сильными или слабыми/);
  assert.match(text, /падающем доме/);
  assert.match(text, /пересмотра/);
});


const natalAspectStoryFunction = extractFunction(html, "clientNatalAspectStory");

function runNatalAspectStory({ degree = 90, motion = "applying", dignityA = 5, dignityB = 0 } = {}) {
  const contexts = {
    SUN: { area: "личный заработок и бюджет", role: { subject: "воля и решения", action: "определять личные цели" }, style: "последовательно" },
    MARS: { area: "работа и обязанности", role: { subject: "способ действовать", action: "выполнять конкретные задачи" }, style: "быстро и прямо" }
  };
  const sandbox = {
    clientPlanetContext: p => contexts[p.k],
    traditionalLifeContext: () => ({ sect: "Дневная" }),
    essentialDignityScore: p => p.k === "SUN" ? dignityA : dignityB,
    clientAspectLink: () => "Аспект связывает две темы.",
  };
  vm.runInNewContext(natalAspectStoryFunction, sandbox);
  return sandbox.clientNatalAspectStory(
    { a: { k: "SUN" }, b: { k: "MARS" }, asp: { deg: degree }, motion },
    {}
  );
}

test("natal aspect story explains concrete tension between money and work", () => {
  const story = runNatalAspectStory({ degree: 90 });
  assert.match(story, /«личный заработок и бюджет» и «работа и обязанности»/);
  assert.match(story, /нехватка времени, сил или ресурсов/);
  assert.match(story, /распределение обязанностей/);
  assert.match(story, /более выраженную опору имеет первая планета/);
  assert.match(story, /аспект был сходящимся/);
});

test("natal aspect story does not invent a stronger planet when neither has dignity", () => {
  const story = runNatalAspectStory({ degree: 180, dignityA: 0, dignityB: 0, motion: "separating" });
  assert.match(story, /нельзя заранее объявить одну из тем сильной/);
  assert.match(story, /аспект был расходящимся/);
  assert.match(story, /необходимость согласовать две стороны жизни/);
});

test("natal aspect story describes supportive aspects as usable opportunities", () => {
  const story = runNatalAspectStory({ degree: 60, dignityA: 3, dignityB: 3, motion: "exact" });
  assert.match(story, /возможность наладить сотрудничество/);
  assert.match(story, /Обе планеты имеют собственную астрологическую опору/);
  assert.match(story, /близок к точному/);
});

const transitChartBuilder = extractFunction(html, "buildTransitChart");

test("transit chart is calculated for the selected date, local time and city coordinates", () => {
  const calls = [];
  const sandbox = {
    localJD: (...args) => { calls.push({type: "time", args}); return 2461400.25; },
    placidus: (...args) => { calls.push({type: "houses", args}); return { jd: args[0], lat: args[1], lon: args[2], houses: [] }; }
  };
  vm.runInNewContext(transitChartBuilder, sandbox);
  const result = sandbox.buildTransitChart({
    city: "Санкт-Петербург", date: "2027-03-15", time: "18:45",
    timeZone: "Europe/Moscow", lat: 59.93428, lon: 30.33510
  });
  assert.equal(result.error, undefined);
  assert.equal(result.jd, 2461400.25);
  assert.deepEqual(calls[0], {type: "time", args: [2027, 3, 15, 18, 45, "Europe/Moscow"]});
  assert.deepEqual(calls[1], {type: "houses", args: [2461400.25, 59.93428, 30.33510]});
  assert.equal(result.chart.timing, "transit");
});

test("transit chart rejects missing city and invalid coordinates before calculation", () => {
  const sandbox = { localJD: () => { throw new Error("should not calculate"); }, placidus: () => { throw new Error("should not calculate"); } };
  vm.runInNewContext(transitChartBuilder, sandbox);
  const base = { city: "Иваново", date: "2027-03-15", time: "12:00", timeZone: "Europe/Moscow", lat: 56.9, lon: 40.9 };
  assert.match(sandbox.buildTransitChart({...base, city: ""}).error, /город транзита/);
  assert.match(sandbox.buildTransitChart({...base, lat: 91}).error, /Широта транзита/);
  assert.match(sandbox.buildTransitChart({...base, lon: 181}).error, /Долгота транзита/);
});

test("transit panel has independent date, time, city, timezone and coordinate fields", () => {
  for (const id of ["transitDate", "transitTime", "transitCity", "transitTimeZone", "transitLat", "transitLon"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /placidus\(jd,tr\.lat,tr\.lon\)/);
  assert.match(html, /chart\.timing='transit'/);
});

const clientPhaseFunction = extractFunction(html, "clientPhase");

test("transit phase wording is relative to the selected date, not the current day", () => {
  const sandbox = {};
  vm.runInNewContext(clientPhaseFunction, sandbox);
  assert.match(sandbox.clientPhase("applying"), /На выбранную дату/);
  assert.match(sandbox.clientPhase("exact"), /В выбранный момент/);
  assert.match(sandbox.clientPhase("separating"), /К выбранному моменту/);
  assert.doesNotMatch(sandbox.clientPhase("applying"), /сейчас/i);
});

const preciseEventsFunction = extractFunction(html, "preciseEvents");

test("transit event calendar starts at the selected transit Julian date", () => {
  const calls = [];
  const sandbox = {
    PLANETS: [{ k: "SUN" }],
    DEF_ASPECTS: [{ deg: 0, sym: "☌", name: "Соединение" }],
    AstroAspectEvents: { findExactAspectEvents: args => { calls.push(args); return []; } },
    planetPos: () => ({ lon: 12, spd: 0 }),
    localTimeAtJD: () => ({ date: "2027-01-01", time: "12:00" })
  };
  vm.runInNewContext(preciseEventsFunction, sandbox);
  sandbox.preciseEvents({ pos: [{ k: "MOON", lon: 12 }] }, 59.9, 30.3, "Europe/Moscow", 2, 2461400.25);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].startJD, 2461400.25);
  assert.equal(calls[0].endJD, 2461402.25);
});

const natalAspectStoryFunction = extractFunction(html, "clientNatalAspectStory");

function runNatalAspectStory(degree, motion, dignityA, dignityB) {
  const sandbox = {
    clientPlanetContext: p => p.k === "MARS"
      ? {area:"работа и повседневные обязанности",role:{subject:"инициатива и защита интересов",action:"отстаивать границы и решать отложенный вопрос"},style:"прямо и быстро"}
      : {area:"личные деньги и имущество",role:{subject:"доходы и личные ценности",action:"проверить доходы, расходы и условия оплаты"},style:"основательно и осторожно"},
    traditionalLifeContext: () => ({sect:"Дневная"}),
    essentialDignityScore: p => p.k === "MARS" ? dignityA : dignityB
  };
  vm.runInNewContext(natalAspectStoryFunction, sandbox);
  return sandbox.clientNatalAspectStory({
    a:{k:"MARS"}, b:{k:"VEN"}, asp:{deg:degree}, motion
  }, {});
}

test("natal aspect story connects concrete life areas, planet roles and actions", () => {
  const text = runNatalAspectStory(90, "applying", 5, 0);
  assert.match(text, /работа и повседневные обязанности/);
  assert.match(text, /личные деньги и имущество/);
  assert.match(text, /отстаивать границы и решать отложенный вопрос/);
  assert.match(text, /проверить доходы, расходы и условия оплаты/);
  assert.match(text, /больше выраженную опору имеет первая планета/);
  assert.match(text, /сходящимся/);
});

test("natal aspect story distinguishes conjunction, opposition and supportive aspects", () => {
  assert.match(runNatalAspectStory(0, "exact", 3, 3), /тесно переплетёнными/);
  assert.match(runNatalAspectStory(180, "separating", 0, 0), /согласовать две стороны жизни/);
  assert.match(runNatalAspectStory(120, "separating", 3, 3), /естественную поддержку/);
  assert.match(runNatalAspectStory(60, "applying", 0, 2), /используете эту возможность/);
});

test("natal aspect story does not label unsupported planets as inherently strong", () => {
  const text = runNatalAspectStory(90, "exact", 0, 0);
  assert.match(text, /нельзя заранее объявить одну из тем сильной/);
  assert.match(text, /реальные обстоятельства и ваши решения/);
});
