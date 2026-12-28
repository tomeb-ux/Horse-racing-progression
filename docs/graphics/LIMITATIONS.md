# Remaining limits and what was not finished

## Limits of the picture
- **Shapes are unchanged.** Horses, people, trees and buildings have better surfaces and light on the same models. Simple tree crowns, blocky people and the horse's outline belong to updates 2 and 3.
- **No real-time global illumination.** Bounced light comes from a sky reflection map plus set values inside the stables.
- **Puddle reflections** (High and above) can only mirror what is already on the screen.
- **Clouds are a dome.** They move and cast shadows, but cannot be flown through.
- **Grass waves are shading**, not moving blades. Water has no refraction or shoreline foam.
- **Erosion** shapes drainage, wear and colour. It does not change the height of the ground, so racing is unaffected.
- **Interior lighting** covers the farm stables. Racecourse stalls and the house use the general light.
- **Mud** builds during wet races and is not carried back to the farm.
- **Older browsers without WebGL 2** get the simpler Low path.
- **Looking straight into a low sun** is deliberately hazy and lower in contrast.

## Not included
- Water droplets on the camera (they make riding harder to read).
- Temporal anti-aliasing (it smears fast legs); multisampling or FXAA is used instead.
- Motion blur on individual horses. The optional blur follows camera movement only.

## What could not be tested here
- **No real graphics card, Mac or Surface Pro.** Everything ran in Chromium with software rendering. Frame rates on your computers are unknown until you try them.
- **Safari (WebKit) and Firefox.** Neither is installed in the test environment, so neither was run.
- **The Windows launcher** was not run on Windows, nor the Mac launcher on macOS. The small server they start was tested on Linux.
- **Downloading the optional neural voice.** The test network blocks its host.
