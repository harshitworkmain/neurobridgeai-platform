# Touch from taps alone, with the lift-off (round 5, 27 December 2026)

`phone-taps.json` and `tablet-taps.json` have the same format as `../phone-taps.json` and `../tablet-taps.json`, with 5 inputs instead of 2:

- `tap_miss_w`, `tap_miss_spread_w`: as before (average miss and its standard deviation, in screen widths);
- `tap_hold_ln`: the average of ln(1 + milliseconds from finger down to finger up);
- `tap_hold_spread`: the standard deviation of that;
- `tap_slide_w`: the average of ln(1 + 100 x the length of the finger's path while it is down, in screen widths).

So the bubble game has to save, for every tap, when the finger lifted and how far it moved while it was down. The `examples` in each file give inputs and the expected chances.

| | Files before: cross-validation, locked | These files: cross-validation, locked |
|---|---|---|
| Phone | 76.7%, 72.0% | 86.9% (79 to 94), 89.4% (73 to 100) |
| Tablet | 71.1%, 87.0% | 79.9% (72 to 87), 89.1% (81 to 96) |

Macro accuracy for child (3 to 6 years) against adult; 88 development people, 31 locked people (their third use). No outside dataset exists.

Caution: in the study people tapped a still target. In the game the bubble pops when touched, and whether children keep their finger down as long there is not known. Full account: `../../../round-5/report.md`.
