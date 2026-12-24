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

## Important boundary

The new module is isolated and tested; the current HTML interface still uses its legacy fixed-MSK conversion. It has deliberately not yet been wired into `index.html`. Before that change, the UI must preserve the selected city's IANA zone for natal and synastry records, show/allow correction of the zone for custom locations, use the correct zone when displaying local event times, and use UTC directly for "now" transit calculations. This avoids replacing one hidden time assumption with another.

## Next integration sequence

1. Add an explicit time-zone field to the natal and synastry input records, defaulting from the built-in city map.
2. Convert local civil time to JD UTC with the tested module's same algorithm embedded in the offline HTML build.
3. Keep transit/current-time calculations based on the actual current UTC instant.
4. Format displayed event times in the selected location's IANA zone.
5. Add end-to-end browser checks for DST boundary dates and old saved records with no zone field.
6. Only then remove the legacy fixed `mskJD`/Moscow display helpers.

The calculation core remains isolated from the chart UI until these checks pass.
