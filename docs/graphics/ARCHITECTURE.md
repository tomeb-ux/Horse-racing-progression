# How the picture is made (graphics update 1 of 4)

Engine: three.js r128 (kept; no engine change), WebGL 2 where available. All files are plain scripts, no build step is needed to play.

| File | What it owns |
|---|---|
| `render-core.js` (`FFR`) | Settings store, shared uniforms, noise, and the shader code every material shares: air, shadows, room light, surface kinds, wetness, film curve |
| `render-sky.js` (`LIGHT`) | One description of the light for a given time and weather: sun path, scattering, clouds, exposure, haze, grade, wetness, wind, reflection map |
| `render-post.js` (`POST`) | The frame: shadow cascades, HDR picture, occlusion, puddle reflections, motion blur, depth of field, bloom, exposure and film curve, anti-aliasing, dynamic resolution |
| `render-fx.js` (`RFX`) | Shafts of daylight and dust in the stables |
| `gfx-settings.js` (`GFXSET`) | The individual controls, frame limiter, small FPS counter |
| `gfx.js`, `farm-ground.js` | Turf and farm-ground shaders, trees, rails, rain |
| `index.html` | Horse coat, eye and jockey materials |

## One light for the whole game
`LIGHT.apply(scene, params, options)` is called by the race, the farm and the race-day grounds with the same weather parameters. `LIGHT.use(scene, camera)` runs before every frame and uploads the shared uniforms. A horse is therefore lit by the same sun, sky, exposure and film curve at the farm and at Flemington. The farmhouse and the career stable are lit by their own lamps but share the surface, coat and film-curve code.

The course compass is: north `+z`, east `-x`. The sun rises in the east, crosses the northern sky (southern hemisphere) and sets in the west. `atmosphere.js` (the weather and time rules that gameplay reads) is unchanged.

## A frame
1. Near shadow cascade every frame; far cascade only when the camera has moved on. Both move in whole texels so edges do not crawl.
2. Scene into a half-float, multisampled target. The alpha channel carries hints: 0.5 = horse or rider (never motion-blurred), 0.80–0.99 = standing water.
3. Half-resolution ambient occlusion and sun contact shadows from depth, blurred without crossing edges.
4. Puddle reflections (Enhanced and Maximum), optional motion blur, optional depth of field.
5. Bloom, sun rays, exposure, grade, AgX film curve, light sharpening, dither. FXAA on the preset that uses it.

The Low preset skips steps 3–5 and draws straight to the screen with the same film curve.

## Surfaces
`FFR.kind(material, "timber" | "iron" | "leather" | …)` picks one of 22 surface recipes compiled into the standard material. Each has its own wear, grain, dirt, roughness behaviour and reaction to rain. Turf, farm ground, coats and silks have their own shaders ("own").

## Rules for later updates
- three's reflection shader defines macros `r0, r1, r4–r6, v0–v6, m0–m6`; never use those names in added GLSL.
- Copying a material keeps its shader additions (patched in `render-core.js`; three drops them).
- Instanced meshes need `frustumCulled = true` set by hand once their bounding sphere covers all instances.
- Call `POST.cut()` when a camera jumps, and `POST.cinema({focus, range, k})` each frame a cinematic wants depth of field.
- Plants, flags, water, rain and hair read one wind (`ffWind`, `ffSway`), ready for the hair and mane work of update 2.
- Nothing here writes to the race simulation.
