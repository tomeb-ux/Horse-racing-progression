# Testing

Chromium with software rendering, on Linux.

| Area | Result |
|---|---|
| Race rules, balance, season, economy, commentary (non-browser suites) | All pass |
| Seven whole-game scenarios: quick race, farm day, full race day, four career races, major race, old save, several horses | All pass, run one at a time |
| Graphics, weather, light, farm, major races, replays, menus and presentation | Pass, except the checks below |
| Every graphics control and preset | Each changes the picture, except two this setup cannot show: 4x against 2x anti-aliasing, and resolution above the screen's own |
| Old career opened in the new single file, network off | Horses, ratings, cash, trophies and booking identical |
| Memory across repeated races and farm visits | Steady |

## Checks that fail, on the previous version too
- Multiplayer checks in the career, farm and single-file suites.
- Two farm guidance wordings, and the sprint-drill rhythm check.
- Commentary line count in the long-race test (its race runs on an artificial clock).
- Neural voice download: the test network blocks the host.

## Tests changed in this update
Some checks measured how the old renderer worked (separate puddle discs, cloud overlay, fog distance, draw calls at two different moments). They were rewritten to check the same result in the new one. No test was removed or skipped.

## Not tested
Real graphics cards, Mac, Surface Pro, Safari, Firefox, and the launchers on their own systems.
