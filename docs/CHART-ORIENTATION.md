# Chart orientation specification

Branch: `feature/astro-engine-accuracy`

## Required visual convention

- The Ascendant (ASC / AC) is the cusp of house 1.
- The ASC / AC point is anchored on the left-hand horizon of the wheel (9 o'clock).
- The Descendant (DSC) is opposite it on the right-hand horizon (3 o'clock).
- Ecliptic longitude increases counterclockwise on the displayed wheel. A planet with a greater zodiacal longitude therefore appears counterclockwise from a planet with a smaller longitude, with wrap-around handled at 0° Aries.
- House numbers follow the computed house cusps. House 1 begins exactly at ASC; do not relabel or rotate house data independently of the cusps.
- MC and IC remain at their astronomically calculated longitudes and are not forced to the top/bottom if that would conflict with the computed chart.
- Zodiac sign labels and degree ticks must use the same longitude-to-screen-angle transform as planets, house cusps, ASC/DSC and aspect endpoints.

## Coordinate transform

For longitude `L` and chart Ascendant `A`, use one shared mapping:

`screenAngle(L) = π + (A - L) × π / 180`

Canvas coordinates: `x = cx + r × cos(screenAngle)` and `y = cy + r × sin(screenAngle)`.

This places ASC at the left edge. Since canvas y increases downward, decreasing screen angles move counterclockwise visually; therefore increasing ecliptic longitude is displayed counterclockwise.

## Implementation safeguards

- Apply the transform consistently to every longitude-based visual element; do not merely rotate the canvas or planet glyphs.
- Draw zodiac sectors and house sectors in the matching direction, including wrap-around across 0°.
- Draw house cusp rays from the center to the correct transformed cusp angle.
- Place house labels at the midpoint of each zodiacal interval between adjacent cusps, calculated with normalized forward longitude difference.
- Keep aspect lines connected to the transformed positions of the actual planet longitudes.
- Preserve numerical longitude, house cusp, house assignment, and aspect calculations. This is a display convention, not a change to ephemeris mathematics.
- Add visual regression cases with ASC at 0°, 90°, 180°, and 270° and with planets straddling 0° Aries, to catch direction and wrap-around errors.

## Scope

This specification is for the chart renderer. It does not authorize changing ephemeris calculations, house-system calculations, or the underlying astrological data model.