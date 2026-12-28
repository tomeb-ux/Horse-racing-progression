# Requested techniques and their state

**Done** = works in the game. **Partial** = works with the stated limit. **Alternative** = a different method for the same visible result. **Not done** = not in this update.

| Requested | State | Notes |
|---|---|---|
| Physically based materials, linear light, HDR | Done | Half-float target; needs WebGL 2 (otherwise the Low path is used) |
| Filmic tone mapping | Done | AgX curve (keeps bright colours from turning neon better than ACES) |
| Image-based lighting, sky reflections | Done | Map generated from the actual sky for each time and weather |
| Horse coat: directional hair, anisotropic sheen | Done | Two highlights along the lie of the hair, fine ridges, rim softness, darker joints and muzzle |
| Coat states: clean, dusty, sweaty, wet, drying, brushed, muddy | Done | Dust and drying follow the existing wash and brush masks. Mud builds in wet races only and is not carried back to the farm |
| Eyes, hooves, muzzle, nostrils | Done | Material only; geometry belongs to update 2 |
| Mane and tail strands | Partial | Hair shading on the existing meshes; no strand cards |
| Leather, metal, cloth, timber, iron, concrete, brick, glass, rubber | Done | 22 surface recipes |
| Vehicle clear coat | Done | Two-layer paint with road dust |
| Layered ground, no visible repetition | Done | Dry and lush areas, wear, soil, divots, puddles |
| Perlin/fBm, Voronoi, domain warping, stochastic sampling | Done | Two shared noise textures |
| Ridged noise and erosion | Partial | Drives drainage, worn paths and thin grass in the shader. There is no hydraulic simulation and the ground's shape is unchanged |
| Moving sun, southern-hemisphere path | Done | By time of day; on the farm it follows the career clock |
| Time and weather light profiles | Done | Overcast has no sun disc, no orange and soft light |
| Bounce light | Alternative | Ground colour and sun in the reflection map, plus room terms in the stables. No real-time global illumination |
| Rayleigh and Mie scattering, ozone, extinction | Done | Sky computed physically; clouds are layered on top |
| Aerial perspective, height fog, mist | Done | Distance takes the colour of the sky in that direction |
| Layered moving clouds, cloud shadows | Done | Cumulus are ray-marched on High and Ultra. They are a dome effect; you cannot fly through them |
| Volumetric light | Partial | Screen-space sun rays, and sheets of light in the stables. No volumetric grid |
| Shadow cascades, stable projection, soft filtering | Done | Two cascades on Medium and above, one on Low |
| Contact hardening | Partial | Ultra only |
| Contact shadows | Done | Medium and above |
| Ambient occlusion | Done | Screen-space, half resolution |
| Stable interiors, dust, shafts | Done | Shafts show when the sun is on the open side |
| Wind in trees, grass, flags, water, rain | Done | Grass waves are shading, not moving blades |
| Water: ponds, troughs, puddles | Partial | Ripples, rain rings, sky reflection. No refraction or shoreline foam |
| Puddles mirroring horses and buildings | Partial | Enhanced and Maximum; only things already on screen can appear |
| Progressive wetness | Done | Soaks in over about 45 seconds, dries over about 4 minutes, per material |
| Rain streaks, splashes, spray | Done | |
| Droplets on the camera | Not done | Left out: it makes riding harder to read |
| Colour grade per time and weather | Done | Interface unaffected |
| Motion blur | Done | Off by default. Camera movement only; horses and riders stay sharp |
| Depth of field | Done | Ceremonies, introductions and replays only |
| Bloom, vignette, sharpening, indoor exposure | Done | Vignette in cinematics only |
| Temporal anti-aliasing | Alternative | Multisampling or FXAA; temporal methods smear fast legs |
| Dynamic resolution, frame limit | Done | Off by default |
| Level of detail with hysteresis, instancing, culling | Done | Off-screen culling now also covers trees and rail posts |
