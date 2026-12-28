# Final Furlong: graphics, rendering and lighting (update 1 of 4)

Only the picture changed. Race simulation, balance, career, controls, courses and save format are untouched.

## Light and sky
- The sky is computed from how sunlight scatters in air, for each time of day and kind of weather. The sun now follows a southern-hemisphere path.
- One lighting system for the farm, race day and racing, so a horse keeps its colour from stable to track.
- An overcast morning is grey and soft. The orange light that used to appear there is gone.
- Bright skies on arrival at the course no longer burn out. A film-style curve handles highlights.
- Distance softens and tints land towards the sky behind it, so the horizon no longer ends in a hard line. Early mornings have mist.
- Layered clouds that move, with shadows that cross the course.

## Horses
- Coats have hair direction, a soft highlight that follows it, darker joints and muzzles, and separate eyes, hooves and skin.
- Dust, sweat, water, drying and brushing change the coat itself. Wet races throw mud onto legs and belly.
- Fine contact shadows under hooves replace most of the old dark disc, which made horses seem to hover.

## Surfaces
- 22 surface types with their own wear, dirt and behaviour in the wet: timber, painted boards, iron, concrete, brick, leather, cloth, car paint, glass and more.
- Turf has thin and lush areas, wear, soil and divots, without a visible repeating pattern.
- Farm ground has gravel, dirt and worn paths. Puddles form in low places and mirror their surroundings.

## Shadows
- Sharp near shadows plus a second map for the distance. Edges no longer crawl as the camera moves.
- Tree shadows now have the shape of leaves. They used to be solid blocks.
- Soft darkening in corners and wherever things touch the ground.

## Stables
- Daylight falls off with distance from the open side, lamps take over inside, and dust hangs in the light.

## Racecourse turf
- Every course now shows its own turf, with mown bands and worn running line, up to and under the rail.

## Weather and wind
- One wind moves trees, grass, flags, water and rain. Surfaces soak gradually and dry slowly. Rain splashes on the ground and stays out of the stables.

## Camera
- Subtle bloom and colour balance. Depth of field only in ceremonies, introductions and replays. Motion blur is optional, off by default, and never touches horses or riders.

## Settings
- Presets Auto, Low, Medium (default), High and Ultra, plus 22 individual controls with explanations and a restore button. Choices are saved.

## Faults fixed at their cause
| Reported | Cause | Fix |
|---|---|---|
| Long black triangle beside the inside rail | At Furlong Park the hedge was a sloping sheet, open and unlit on the course side | A closed hedge with a proper face |
| Skies too bright on arrival | No highlight handling | Film curve and measured exposure |
| Orange light on overcast mornings | Sun colour ignored cloud cover | Light profile from both hour and weather |
| Abrupt horizon, little depth | Single flat fog colour | Haze takes the sky's colour in each direction |
| Repeating grass | One small tile | Broken-up sampling and large-scale variation |
| Horses not touching the ground | Disc shadow | Contact shadows and occlusion |
| Dark stables | One light level everywhere | Room light |
| Off-screen trees and rails drawn anyway | Culling was off for grouped objects | Culling on |
| Flemington's course looked straw-coloured or flat | On left-handed courses the track surface was built facing downwards, so it was never drawn; you saw the plain ground below it (true of the earlier version too) | The surface now faces up |
| The same course green on one run, straw on the next | The ground plane was two 14 km triangles, too coarse for exact depth | Divided into smaller squares |
| Menu camera passed through a post | Path too wide | Tighter path |
