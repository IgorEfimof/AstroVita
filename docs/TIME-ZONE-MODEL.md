# IANA time-zone model

## Purpose

Birth time is a local civil time at a place, not a universal Moscow-time value. A fixed UTC+3 conversion gives wrong instants for cities in other zones and for dates when local legal time or daylight-saving rules differed.

## Implementation added

- `astro-engine/time-zone.js` converts explicit Gregorian civil date/time plus an IANA zone into a UTC instant and Julian Date UTC.
- It uses the platform `Intl.DateTimeFormat` time-zone database. No CDN, network request, or paid dependency is needed.
- `astro-engine/city-timezones.js` maps the built-in city directory to IANA identifiers rather than fixed offsets.
- `tests/astro-engine.test.mjs` covers historical Moscow offsets (winter/summer 2010 and 2020), the repeated autumn hour in New York, the nonexistent spring hour, invalid zones, calendar validation, and J2000 Julian Date.
- The tests also instantiate every mapped zone through `Intl.DateTimeFormat`.

## Daylight-saving disambiguation

- Unique local time: converted directly.
- Repeated autumn local time: default is the earlier UTC occurrence; callers may explicitly choose `later` or `reject`.
- Nonexistent spring-gap local time: rejected with an explicit error. The program must not silently move a recorded birth time.

## Interface integration — completed first pass (2026-12-24)

The standalone application now loads `astro-engine/time-zone-browser.js`, a classic-script offline bundle generated from the tested conversion and city-map modules. No CDN, network request, or paid dependency is needed.

- Natal and synastry forms have independent editable IANA time-zone fields.
- Selecting one of the 62 built-in cities fills coordinates and its mapped IANA zone.
- Custom locations can enter an IANA zone manually; the field is visible rather than silently assuming the city is in Moscow time.
- New database records store `timeZone`; old records without this property fall back to the mapped zone for their city, or to `Europe/Moscow` for unknown legacy locations.
- Natal and synastry calculations convert the entered local civil time to JD UTC. A repeated autumn hour defaults to the earlier occurrence; a nonexistent spring-gap time is rejected with a visible message.
- Transit/current-time calculations use the actual UTC instant. The "Now" button displays that instant in the selected city zone.
- Forecast date defaults, exact-event calendar, aspect-graph contact labels, and report event times use the selected location's zone.
- The fixed-MSK `mskJD` and `jdMSK` helpers and visible Moscow-only labels were removed.

The CI suite now passes 37 tests, including a check that all 62 city names in the HTML directory have explicit IANA mappings, that the offline bundle loads and converts/formats dates correctly, and that the application's inline scripts compile. It also checks that the fixed-MSK conversion helpers are absent. This is a static/runtime unit check, not yet a full visual or interactive Safari test.

## Remaining verification

1. Test the updated interface on iPhone Safari with at least one city outside Moscow, including a historical DST date and a custom IANA zone.
2. Confirm that old exported JSON records load and re-save with a sensible city-based zone fallback.
3. Decide and document the application's historical calendar convention for dates before local standard-time records are reliable.
4. Only after these checks, move on to remaining apparent/geometric coordinate policy and the unified calculation adapter.


## Отдельный слой астрономических шкал времени (2026-12-24)

Добавлен, но пока не подключён к интерфейсу, модуль `astro-engine/time-scales.js`. Он преобразует JD UTC в отдельные JD UT1, TT и TDB. TT рассчитывается по TAI−UTC с 1972 года и по оценке ΔT NASA до 1972 года; TDB использует короткую периодическую аппроксимацию. Ограничения и точность подробно зафиксированы в `docs/TIME-SCALES.md`.

GitHub Actions run `51627102947` подтвердил **42/42 теста**. Это проверка автономного модуля; она ещё не означает, что временные шкалы подключены к карте или что проверка Safari завершена.


## Подключение offline time-scale bundle (2026-12-24)

`index.html` теперь загружает также `astro-engine/time-scales-browser.js`, который публикует `window.AstroTimeScales`. Он пока не меняет расчёт карты: существующий `planetPos()` остаётся старым до появления и проверки общего адаптера.

GitHub Actions run `51627368744`: **43/43 теста пройдены**; проверены browser bundle и синтаксис inline JavaScript.
