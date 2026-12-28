# Performance: what was measured

**These are not frame rates you will see.** The test machine has no graphics card: a 4-core processor drew every pixel in software (Chromium, SwiftShader), far slower than a real one. Use the figures only to compare one version with the other. Nothing was measured on real hardware.

## Race: Flemington, 16 horses, 640 x 360, same seed, whole frame including shadows
| | Before, Low | After, Low | Before, Medium | After, Medium | After, High | After, Ultra |
|---|---|---|---|---|---|---|
| Draw calls, typical | 405 | 321 | 697 | 359 | 356 | 360 |
| Draw calls, peak | 414 | 376 | 925 | 399 | 397 | 401 |
| Triangles, peak (thousand) | 1,469 | 1,173 | 3,094 | 1,396 | 1,479 | 1,620 |
| Processor time to issue a frame (ms) | 6.3 | 6.7 | 12.1 | 7.9 | 7.1 | 7.0 |
| Race logic and animation (ms) | 0.4 | 0.4 | 0.3 | 0.4 | 0.4 | 0.3 |
| Full frame, software drawing (ms) | 295 | 267 | 352 | 594 | 637 | 806 |
| Models / textures / shaders held | 571 / 98 / 72 | 682 / 129 / 83 | 621 / 101 / 62 | 690 / 142 / 125 | 692 / 142 / 125 | 692 / 142 / 125 |

High and Ultra differ from Medium mostly in resolution and pixel work. On a high-resolution display they cost far more than this small test shows.

## Farm courtyard, 640 x 360, full frame in software
| | Before | After |
|---|---|---|
| Low | 227 ms | 287 ms |
| Medium | 414 ms | 685 ms |

## Loading and memory
- From opening the page to a settled first picture, software drawing: 9-10 s before, 14-15 s now. Every shader is prepared up front, so none has to be prepared during a race.
- A full Melbourne Cup (200 seconds of racing): script memory 99.9 MB early, 101.4 MB at the end.
- Nine rainy races in a row: 323 models and 84 textures throughout. Nothing accumulates.

## What this means
- The processor side is lighter on Medium: about half the draw calls and triangles.
- Each pixel costs more: roughly 1.7 times on Medium. A real graphics card is built for this work, but an older Surface Pro may notice it.
- If it is not smooth: turn on Dynamic resolution, then lower Rendering resolution, then choose Low. F8 shows the true figures for your computer.
