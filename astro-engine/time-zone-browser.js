/* AstroVita browser bundle: generated from time-zone.js + city-timezones.js.
   Keep the tested conversion algorithm in sync with the source modules. */
(function(global){
"use strict";
/**
 * IANA time-zone conversion for historical civil birth times.
 *
 * Converts a wall-clock date/time in an explicit IANA zone to a UTC instant.
 * Ambiguous autumn DST times default to the earlier occurrence; callers may
 * request "later" or "reject". Nonexistent spring-gap times always throw:
 * silently shifting a recorded birth time would be unsafe.
 */
const formatterCache = new Map();

function utcMillis(parts) {
  const d = new Date(0);
  d.setUTCFullYear(parts.year, parts.month - 1, parts.day);
  d.setUTCHours(parts.hour || 0, parts.minute || 0, parts.second || 0, parts.millisecond || 0);
  return d.getTime();
}

function validateCivil(parts) {
  const values = [parts.year,parts.month,parts.day,parts.hour,parts.minute,parts.second ?? 0];
  if (!values.every(Number.isInteger)) throw new TypeError("Civil date/time fields must be integers");
  if (parts.year < 1 || parts.year > 9999 || parts.month < 1 || parts.month > 12 ||
      parts.day < 1 || parts.day > 31 || parts.hour < 0 || parts.hour > 23 ||
      parts.minute < 0 || parts.minute > 59 || (parts.second ?? 0) < 0 || (parts.second ?? 0) > 59) {
    throw new RangeError("Civil date/time is outside the supported range");
  }
  const ms = utcMillis(parts);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== parts.year || d.getUTCMonth() + 1 !== parts.month ||
      d.getUTCDate() !== parts.day || d.getUTCHours() !== parts.hour ||
      d.getUTCMinutes() !== parts.minute || d.getUTCSeconds() !== (parts.second ?? 0)) {
    throw new RangeError("Invalid calendar date");
  }
  return ms;
}

function formatterFor(timeZone) {
  if (typeof timeZone !== "string" || !timeZone.trim()) {
    throw new TypeError("An IANA time-zone identifier is required");
  }
  if (!formatterCache.has(timeZone)) {
    formatterCache.set(timeZone,new Intl.DateTimeFormat("en-GB",{
      timeZone,calendar:"gregory",numberingSystem:"latn",
      year:"numeric",month:"2-digit",day:"2-digit",
      hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"
    }));
  }
  return formatterCache.get(timeZone);
}

function fieldsAt(epochMs, formatter) {
  const parts=formatter.formatToParts(new Date(epochMs));
  const out={};
  for(const p of parts) {
    if(p.type!=="literal") out[p.type]=Number(p.value);
  }
  return {year:out.year,month:out.month,day:out.day,hour:out.hour,minute:out.minute,second:out.second};
}

function sameCivil(a,b) {
  return a.year===b.year && a.month===b.month && a.day===b.day &&
    a.hour===b.hour && a.minute===b.minute && a.second===b.second;
}

function offsetAt(epochMs, formatter) {
  const wholeSecond=Math.floor(epochMs/1000)*1000;
  return utcMillis(fieldsAt(wholeSecond,formatter))-wholeSecond;
}

/**
 * @param {{year:number,month:number,day:number,hour:number,minute:number,second?:number}} civil
 * @param {string} timeZone IANA zone, e.g. "Europe/Moscow"
 * @param {"earlier"|"later"|"reject"} disambiguation for repeated autumn times
 */
function localDateTimeToUTC(civil,timeZone,disambiguation="earlier") {
  if(!civil || typeof civil!=="object") throw new TypeError("Civil date/time is required");
  if(!["earlier","later","reject"].includes(disambiguation)) {
    throw new RangeError("disambiguation must be earlier, later or reject");
  }
  const normalized={...civil,second:civil.second ?? 0};
  const wallMs=validateCivil(normalized);
  const formatter=formatterFor(timeZone); // validates the IANA identifier
  const offsets=new Set();
  for(const hours of [-36,-24,-12,0,12,24,36]) {
    offsets.add(offsetAt(wallMs+hours*3600000,formatter));
  }
  const matches=[];
  for(const offsetMs of offsets) {
    const candidate=wallMs-offsetMs;
    if(sameCivil(fieldsAt(candidate,formatter),normalized)) matches.push({epochMs:candidate,offsetMs});
  }
  matches.sort((a,b)=>a.epochMs-b.epochMs);
  if(matches.length===0) {
    throw new RangeError("This local time does not exist in the selected time zone because of a clock transition");
  }
  if(matches.length>1 && disambiguation==="reject") {
    throw new RangeError("This local time occurs twice in the selected time zone; choose earlier or later");
  }
  const selected=disambiguation==="later"?matches[matches.length-1]:matches[0];
  return {
    epochMs:selected.epochMs,
    utcISO:new Date(selected.epochMs).toISOString(),
    offsetMinutes:selected.offsetMs/60000,
    timeZone,
    ambiguous:matches.length>1,
    occurrence:matches.length>1?(selected===matches[0]?"earlier":"later"):"unique"
  };
}

function localDateTimeToJDUTC(civil,timeZone,disambiguation="earlier") {
  const result=localDateTimeToUTC(civil,timeZone,disambiguation);
  return {...result,jdUTC:result.epochMs/86400000+2440587.5};
}

/**
 * IANA time-zone identifiers for the built-in city directory in index.html.
 * Keep these as geographic zones, not fixed UTC offsets, so historical DST
 * and legal time changes are resolved by the platform time-zone database.
 */
const CITY_TIME_ZONES = Object.freeze({
  "Иваново":"Europe/Moscow",
  "Москва":"Europe/Moscow",
  "Санкт-Петербург":"Europe/Moscow",
  "Кинешма":"Europe/Moscow",
  "Шуя":"Europe/Moscow",
  "Фурманов":"Europe/Moscow",
  "Вичуга":"Europe/Moscow",
  "Тейково":"Europe/Moscow",
  "Родники":"Europe/Moscow",
  "Юрьевец":"Europe/Moscow",
  "Приволжск":"Europe/Moscow",
  "Пучеж":"Europe/Moscow",
  "Новосибирск":"Asia/Novosibirsk",
  "Екатеринбург":"Asia/Yekaterinburg",
  "Казань":"Europe/Moscow",
  "Нижний Новгород":"Europe/Moscow",
  "Челябинск":"Asia/Yekaterinburg",
  "Самара":"Europe/Samara",
  "Омск":"Asia/Omsk",
  "Ростов-на-Дону":"Europe/Moscow",
  "Уфа":"Asia/Yekaterinburg",
  "Красноярск":"Asia/Krasnoyarsk",
  "Воронеж":"Europe/Moscow",
  "Пермь":"Asia/Yekaterinburg",
  "Волгоград":"Europe/Volgograd",
  "Тюмень":"Asia/Yekaterinburg",
  "Саратов":"Europe/Saratov",
  "Иркутск":"Asia/Irkutsk",
  "Краснодар":"Europe/Moscow",
  "Ярославль":"Europe/Moscow",
  "Томск":"Asia/Tomsk",
  "Оренбург":"Asia/Yekaterinburg",
  "Кемерово":"Asia/Novokuznetsk",
  "Рязань":"Europe/Moscow",
  "Астрахань":"Europe/Astrakhan",
  "Пенза":"Europe/Moscow",
  "Липецк":"Europe/Moscow",
  "Киров":"Europe/Kirov",
  "Чебоксары":"Europe/Moscow",
  "Тула":"Europe/Moscow",
  "Калининград":"Europe/Kaliningrad",
  "Сочи":"Europe/Moscow",
  "Владивосток":"Asia/Vladivostok",
  "Хабаровск":"Asia/Vladivostok",
  "Новокузнецк":"Asia/Novokuznetsk",
  "Барнаул":"Asia/Barnaul",
  "Минск":"Europe/Minsk",
  "Киев":"Europe/Kyiv",
  "Алматы":"Asia/Almaty",
  "Ташкент":"Asia/Tashkent",
  "Тбилиси":"Asia/Tbilisi",
  "Ереван":"Asia/Yerevan",
  "Баку":"Asia/Baku",
  "Стамбул":"Europe/Istanbul",
  "Лондон":"Europe/London",
  "Париж":"Europe/Paris",
  "Берлин":"Europe/Berlin",
  "Рим":"Europe/Rome",
  "Нью-Йорк":"America/New_York",
  "Лос-Анджелес":"America/Los_Angeles",
  "Токио":"Asia/Tokyo",
  "Дубай":"Asia/Dubai"
});

function cityTimeZoneForName(name) {
  return typeof name==="string" ? CITY_TIME_ZONES[name] ?? null : null;
}

function formatJDInZone(jd,timeZone){
  if(!Number.isFinite(jd)) throw new TypeError("Julian Date must be finite");
  const instant=new Date((jd-2440587.5)*86400000);
  const parts=new Intl.DateTimeFormat("en-GB",{
    timeZone,calendar:"gregory",numberingSystem:"latn",
    year:"numeric",month:"2-digit",day:"2-digit",
    hour:"2-digit",minute:"2-digit",hourCycle:"h23"
  }).formatToParts(instant);
  const p={};for(const item of parts)if(item.type!=="literal")p[item.type]=item.value;
  return {date:p.year+"-"+p.month+"-"+p.day,time:p.hour+":"+p.minute};
}
global.AstroTimeZone=Object.freeze({
  localDateTimeToUTC,localDateTimeToJDUTC,CITY_TIME_ZONES,
  cityTimeZoneForName,formatJDInZone
});
})(window);
