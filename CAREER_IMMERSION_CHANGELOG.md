# Final Furlong — Career and Immersion Update

Old careers load as they are. Difficulty, race speeds, cameras, effort controls and pack racing are kept.

## Career progression
- Five stages, from local to elite racing, each with a stated way up. They read your real results; there is no second currency or daily reward.
- Lifetime ambitions, each paid once, and reputation titles.
- A target race for each horse: days left, the race's own entry conditions, advice, and races that help it qualify.
- Every horse keeps a story: best times, courses and goings, milestones, close finishes.
- Invitations to the great races for horses that qualify.

## New objectives
- Season objectives follow your stage: from "win a race" to "win two Group 1 races".
- The farm panel shows what you are working towards and your next step.

## Riding
- Rhythm: steady hands and good timing keep the horse travelling well. The effect is small on purpose.
- The horse answers you: ears, breathing, head carriage and short messages. An optional advanced riding setting adds more to do.

## Horse and jockey animation
- New jockey model with a proper racing crouch, curved reins, and hands that follow the horse's head.
- Smoother changes between walk, trot, canter and gallop, with more body movement.

## Racecourse graphics
- Groves, shrub banks, paddocks, distant ranges, road traffic, an ambulance following the field, and staff at the finish.
- More natural turf and ground colours.

## Farm
- The daily list can be clicked or picked with the number keys.
- Hands-on brushing, tacking up and feeding. The hose goes where you aim it. The lead rope hangs and swings.
- "Have the staff do the rest" (J) and "Move on to race day" (Y); every day in between is still played out.

## Vehicle
- New ute and twin-axle float: it bends at the tow ball, the wheels turn and steer, it has brake lights, and the ramp and partition open.

## Race day
- Choose **Quick** (straight to the race, as before), **Standard** or **Full** when leaving the farm, or in Settings.
- Arrive and park, unload, tie-up stalls with a checklist (Full), leg-up, mounting yard, warm-up, and the ride to the barriers.
- Enter finishes any part for you. Esc goes straight to the race.
- A full warm-up you ride yourself settles the horse slightly. Skipping it costs nothing.

## Major races
- Notices at the farm 14, 7, 3 and 1 days out and on the morning, with the horse's readiness.
- The preview lists the real horses you will meet, and the forecast.
- The crowd goes quiet for the start, then answers the gates, the field passing, and changes of lead in the straight.
- A Group win replays in slow motion, then shows the trophy, prize, margin and achievements, with an optional victory parade (V).
- The staff come out to welcome the winner home, and a banner hangs at the stable for three days.

## Stable management
- Room for eight horses: a new west wing adds three boxes.
- Choose who looks after each horse: you, shared, or the staff.
- More training plans (temperament, light recovery work, the target race) and work in company.
- Compare your horses for a race: ability, distance, going and fitness.

## Testing completed

All of this ran in an automated browser (Chromium, software rendering) or in plain Node, not by hand on a real computer.

- **Whole-game scenarios:** 33 of 33 checks pass: quick races, an ordinary farm day, a full race day there and back, four career races in a row, a major race from target to qualification, win and records, three horses on different plans, and an old save loaded, played, saved and reloaded.
- **Rules and balance:** all 41 non-browser suites pass (difficulty, field and pack behaviour, starts, incidents, economy, season, progression, stable, ambitions).
- **Riding before and after:** the same 141 rides on the old and new versions. Average finishing time moved by less than 0.04 s; a good rider on Medium won 38 % before and 36 % after, a learner 21 % and 19 %, which is within chance for this sample.
- **Browser suites:** every offline suite except the voice one was run. Seven checks still fail, and the original game fails them for the same reasons: four expect multiplayer to be hidden (it is on the menu), two expect the old farm guidance text, and one expects more commentary lines than a speeded-up test race produces (6 in the original, 10 now). After the last small fixes only the most affected suites were run again.
- **Old save:** a career made in the original file opens in the finished file with the same cash, day, horses, ratings and booking. The finished file runs offline.
- **Screens:** the main farm, career, race and results screens were looked at in 1280 × 720.

Found and fixed during this testing:
- After racing a horse you could enter a later championship round, but the start was then refused because the horse "has already raced today".
- A horse could be booked for a second race on a day it had already raced.
- The build-up notice covered part of the farm's top-left panel on small laptops.
- Country courses drew about a third more objects than they needed to.

## Remaining limitations

- **Heavier graphics.** At the busiest moment of a 16-horse race on Medium, Flemington now draws about 3.1 million triangles (2.0 million before) and the standard oval 1.5 million (0.8 million before). Low brings Flemington down to about 1.5 million. The real frame rate on a laptop has not been measured.
- **Sounds have not been listened to**, only checked to load and play at the right moment.
- **Stable cleaning was not built** as an activity.
- **The crowd and staff are simple figures** and look plain close up.
- **Multiplayer code was left alone and not tested** between two players in this update.
