import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

// Загружаем настоящие функции из index.html, чтобы проверять то, что видит пользователь.
const read = path => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const html = read("../index.html");
const between = (from, to) => {
  const start = html.indexOf(from), end = html.indexOf(to, start);
  assert.ok(start >= 0 && end > start, "не найден фрагмент: " + from);
  return html.slice(start, end);
};
const context = { localStorage: { getItem: () => null, setItem() {} } };
vm.createContext(context);
vm.runInContext(read("../astro-engine/aspects-browser.js"), context);
vm.runInContext(between("const DEF_ASPECTS=[", "const fmt="), context);
vm.runInContext(between("function orbFor(", "const aspectColor="), context);
vm.runInContext(between("let nodeAspectsEnabled=", "/* ================= 📈"), context);

const natal = (lon, spd) => ({ pos: [{ k: "MARS", lon, spd }] });
const overlay = (lon, spd, timing) => ({ timing, pos: [{ k: "SUN", lon, spd }] });
const motion = (a, b) => context.aspectsOf(a, b)[0].motion;

test("транзит: скорость натальной планеты не влияет на фазу", () => {
  for (const birthSpeed of [13, 0.6, -0.4]) {
    assert.equal(motion(natal(0, birthSpeed), overlay(87, 1, "transit")), "applying");
    assert.equal(motion(natal(0, birthSpeed), overlay(93, 1, "transit")), "separating");
    assert.equal(motion(natal(0, birthSpeed), overlay(93, -1, "transit")), "applying");
  }
});

test("транзит: окно точной фазы — сутки, но не более 1 градуса", () => {
  assert.equal(motion(natal(0, 1), overlay(89.2, 1, "transit")), "exact");
  assert.equal(motion(natal(0, 1), overlay(90.8, 1, "transit")), "exact");
  assert.equal(motion(natal(0, 1), overlay(88.5, 1, "transit")), "applying");
  assert.equal(motion(natal(0, 1), overlay(88.5, 13, "transit")), "applying");
  assert.equal(motion(natal(0, 1), overlay(89.5, 0.03, "transit")), "applying");
});

test("солнечная дуга движется вперёд независимо от скоростей рождения", () => {
  assert.equal(motion(natal(0, 13), overlay(89, -0.4, "solar")), "applying");
  assert.equal(motion(natal(0, 13), overlay(91, -0.4, "solar")), "separating");
});

test("синастрия не получает фазу", () => {
  assert.equal(motion(natal(0, 1), overlay(87, 1, "synastry")), "none");
});

test("натальная карта по-прежнему учитывает обе скорости", () => {
  const chart = { pos: [{ k: "MARS", lon: 0, spd: 0.6 }, { k: "SUN", lon: 87, spd: 1 }] };
  assert.equal(context.aspectsOf(chart)[0].motion, "applying");
});

test("run() помечает тип каждой накладываемой карты", () => {
  for (const timing of ["transit", "progression", "solar", "synastry"]) {
    assert.match(html, new RegExp("timing[=:]'" + timing + "'"));
  }
});
