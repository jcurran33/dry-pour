# Proof: tracking the phone with its front camera, and Claude pouring through it

Everything here was produced by `tools/` against the `index.html` in this repository. Rerun it with `tools/proof.sh`,
`node tools/lower.js` and `node tools/phys.js proof/pours/heart.json` (Node, Playwright; Pillow for the contact sheet).

## What changed and why

Motion sensors cannot tell a phone being lowered at an ordinary speed from their own drift. `lowering.txt` shows it: the
simulated hand lowers the phone 10 cm and holds it there, and the app's reading of that drop is compared with the truth.

| The hand lowers 10 cm over | Motion sensors alone read | Camera and sensors read |
| --- | --- | --- |
| 0.5 s (a snap) | 9.4 to 10.6 cm | 8.6 to 9.8 cm |
| 1.5 s | 5.9 to 11.6 cm | 7.5 to 9.5 cm |
| 3 s | 0.1 cm | 8.7 to 10.0 cm |
| 6 s | 0.1 to 0.2 cm | 8.3 to 9.6 cm |

So with sensors alone, anything slower than a snap is not seen at all. That is the "I was trying to get low and it was not
picking that up" problem.

The fix is the front camera. While you look at the screen it sees your face. Eyes are about 6.3 cm apart, so how far apart
they appear gives the distance to your head, and where they appear gives the direction. Turned by the phone's measured
orientation, that is where the top edge of the phone is relative to your head, in centimetres, in all three directions, with
nothing to drift. The motion sensors still supply the quick part (a snap down, a wiggle), and the camera keeps the result
honest. With the camera on, the app no longer moves the jug forward or back for you: where the phone goes is where the jug goes.

The camera readings above come out about 10% short because the simulated camera is deliberately given a lens 8% different
from what the app assumes and eyes 6.5 cm apart instead of 6.3. A real phone will have its own error of that kind.

## What has and has not been tested

- Tested: the whole tracking chain after the face detector (geometry, timing, blending with the motion sensors, the jug,
  the milk), driven by a simulated phone with a simulated front camera.
- Not tested: the real camera path. The face detector (MediaPipe BlazeFace, bundled in `vendor/mediapipe`) has not been run
  here, because running a camera or face-detector test in this environment was blocked. Its first real test is a real phone.
  The Sensors panel shows whether the camera is locked on and how far away it thinks your face is.

## How Claude holds the phone

Claude has no hands, so the app contains a simulated phone (`src/vphone.js`). Claude writes a list of hand movements ("tip to
55°", "drop 11.5 cm in half a second", "wiggle 1 cm at 2.6 Hz while drawing back 3 cm"). The simulated phone moves through
them the way an arm does and works out what a real phone would report: motion-sensor readings (with noise, bias, a wandering
sense of "down", tremor and body sway) and, 30 times a second, where a face would appear to its front camera (a little
noisy, 90 ms late, 4% of frames missed, lens and eye spacing off as above, and the head swaying a few millimetres on its
own). For part of each pour the hand also steers by eye: it looks at where the app draws the spout, a quarter of a second
late, and drifts until the spout is over the spot it wants. The app receives nothing else.

Both pours do what a barista does: fill from high, come right down to the surface with the flow nearly shut, then open the
flow. `proof/pours/heart.json` and `rosetta.json` are the pours behind the "Watch Claude pour" button.

## Results (`results.txt`, pictures in `all-pours.png`)

| Test | Heart | Rosetta |
| --- | --- | --- |
| As shown by the Watch button | 84 | 98 |
| Same pour repeated | 84, pixel-identical (`8660ed2b`) | 98, pixel-identical (`e168533`) |
| Through the app's own Watch button (`claude-*.mp4`) | 84, same fingerprint | 98, same fingerprint |
| Eight different noise seeds | 66 to 84, mean 74.5 | 96 to 98, mean 97 |
| iPhone sign convention for acceleration | 84 | 98 |
| Head swaying twice as much | 79 | 91 |
| Camera loses 30% of frames | 78 | 96 |
| Camera at 15 frames a second | 79 | 99 |
| Lens 15% wider than assumed | 57 | 99 |
| Lens 10% narrower than assumed | 60 | 88 |
| Everything twice as shaky and noisy (two seeds) | 49, 35 | 59, 65 |

The Watch button plays the heart with noise seed 2, the best of the eight. The other seven are in the table and the picture.

Controls, same movements with one thing removed:

| Control | Result |
| --- | --- |
| Jug never lowered | 0: every drop dives under, no foam on the surface at all |
| Jug never tipped past 40° | no milk leaves the jug |
| Heart with no lift-and-cut at the end | 71: lobes form, the point does not |
| Rosetta with no wiggle | 52: no layers |

The "fingerprint" is a hash of every pixel of the foam picture at the moment it is scored.

Two things these numbers say plainly:

- The heart is sensitive. It is a recognisable heart on every seed, but a few millimetres of wander in where the app thinks
  the jug is shows up as a lopsided lobe or a shallow cleft, and a lens well off from the assumed one costs 25 points.
- The camera does not make the scores higher. With the camera off, the same hand movements score 91 and 97, and the older
  sensors-only pours (`*_sensors_only.json`) score 87 to 95 and 93 to 97. Sensors alone are blind to forward and back and
  to slow height changes, so the app fills those in itself and nothing disturbs the picture. That works for a simulated
  hand that snaps down on cue. It is exactly what did not work for a real hand. The camera's gain is that the jug follows
  the phone; the cost is that real unsteadiness now reaches the cup, as it does with a real jug.

## How well the app tracked the simulated hand (camera on, eight seeds)

- Tilt: 0.2° to 0.4° RMS.
- Sideways: 0.3 to 1.0 cm RMS.
- Forward and back: 1.0 to 1.7 cm RMS.
- Height: 1.0 to 1.9 cm RMS, most of it the 10% scale error built into the simulated camera acting on an 11.5 cm drop.

A reading within a few millimetres of the last one is treated as jitter and mostly ignored, so a jug held still stays
still; larger changes are followed within about a quarter of a second.

## Known limits

- The jug's position is measured relative to your head. Move your head and the jug moves.
- Distances scale with your eye spacing and your phone's lens, so they can be 10 to 15% off. Height on screen is still
  consistent: lower the phone until the jug reaches the milk.
- Because of the same lens uncertainty, tipping the phone further can creep the jug forward or back by up to a centimetre.
- The camera has to see your face. With the phone upright it usually cannot; from about 40° of tilt it can, if you are
  looking down at the screen. When the face is lost the app says so and falls back to motion sensors.

## Physics cross-check (`physics.txt`)

At every 50 ms of a full pour the app's numbers are compared with the same laws computed separately in the test:
spherical-cap cup volume and surface radius, milk conserved between jug and cup, V-notch weir flow, speed gained in the
fall, forward throw, stream thinning by continuity, Froude number and the share of the stream that floats.
All agree to rounding error, except two that differ by under 0.5% because the test reads the jug volume one step later.
This checks that the code computes what the model says. It does not check the model against a real cup of coffee.

## Files

- `lowering.txt`: the lowering test, four seeds per row.
- `claude-heart.mp4`, `claude-rosetta.mp4`: screen recordings of the two pours, real speed.
- `claude-final-cups.png`, `heart-stages.png`, `rosetta-stages.png`: stills.
- `all-pours.png`: the final cup from every run in the tables above.
- `pours/`: the hand-movement lists, including the controls and the older sensors-only pours.
