# Proof: tracking the phone with its back camera, and Claude pouring through it

Everything here was produced by `tools/` against the `index.html` in this repository. Rerun it with `tools/proof.sh`,
`node tools/lower.js` and `node tools/phys.js proof/pours/heart.json` (Node, Playwright; Pillow for the contact sheet).

## What changed in this version

1. **Face tracking is gone.** The front camera is no longer used and the face detector has been removed from the app.
2. **Pausing no longer ends the pour.** It ends when the cup is full, the jug is empty, or you press Finish. The one shortcut
   left: the phone stood upright for 4 seconds with the cup more than 85% full.
3. **Height, sideways and forward/back are now measured by the back camera looking at the bench.** Tipped forward to pour,
   the back camera looks down at whatever is under the phone. The app follows about a hundred small patches of that picture
   from frame to frame. Knowing which way the phone is pointing (from the gyroscope), the way those patches slide and spread
   says how far the phone moved sideways, forward and down, as a fraction of its height above the bench.
4. **Fractions become centimetres** by comparing the camera with the motion sensors whenever the phone moves briskly
   (tipping to start, circling, a wiggle, the drop). The sensors feel that movement in real units; the camera sees the same
   movement as a fraction of the height; the ratio is the height. Moments when the two do not clearly move together are
   ignored, so holding still teaches it nothing wrong. Until the first brisk movement it assumes 25 cm.
5. **The app learns the phone's lens.** It starts from a typical iPhone main camera and refines the focal length from the
   pictures themselves as the phone is tipped and moved, then remembers it for next time.
6. **Steady hand** (a setting, on by default): slow drift of under 3 mm sideways or forward is not passed to the spout.
   Quick or larger movement is passed in full.

7. **The start no longer looks broken.** Upright, the back camera faces the wall and has nothing to follow. The app used to
   say "Camera: surface lost" at that point, including on the start screen, where it is waiting for the phone to be held
   upright. Pointing the phone at the bench to clear the warning stopped the pour from ever starting. Now the chip reads
   "Camera on" until the phone has been tipped over the bench for a second and a half without the camera picking it up,
   and the start screen says what it is waiting for ("Stand the phone upright to begin: it is tipped 55° now").
   Pouring never depended on the camera: with no lock the jug still pours, placed by motion sensors.
8. **The app checks which way up the camera's pictures arrive.** Browsers turn the picture to suit the screen and this could
   not be checked on a real phone here. When the phone turns, the gyroscope says how the picture should shift; the app tries
   all four ways up and keeps the one that predicts best.
9. **Camera report.** Sensors, "Copy camera report" copies numbers only (no pictures): picture size and rate, points seen,
   points that agree, restarts, twice a second for the last minute.

The picture never leaves the phone and is never kept. Each frame is shrunk to 240 pixels, measured and thrown away.

## What has and has not been tested

- Tested: the whole chain from camera pixels to the jug. A simulated phone (`src/vphone.js`) draws what a back camera would
  see of a bench (with grain, motion blur, a lens 6% off from what the app assumes, 70 ms delay, timing error and dropped
  frames) and produces noisy motion-sensor readings. The app is given only those pictures and readings.
- **Not tested: a real camera on a real phone.** Running a camera test in this environment was blocked, so the real camera
  path (permission, which lens the iPhone hands over, real light, a real bench) has its first test in your hand. The Sensors
  panel shows what it is doing: points followed, the bench distance it has learned, the lens figure and the camera's name.
- The start flow and its wording were tested in a browser with hand-made orientation readings and the camera flag set by
  hand (no camera): tipped at the start it asks for upright; upright it starts; tipped to 62° with no lock it pours and,
  after a second and a half, says the bench is not being followed.

## Movement test (`lowering.txt`)

The simulated hand tips the phone to pour, then makes one move and holds. Four noise seeds per row. The app's help with
forward/back and the steady-hand allowance are switched off for this test, so what is read is what was measured.

| The hand moves | Motion sensors alone read | Camera and sensors read |
| --- | --- | --- |
| Down 10 cm in 0.5 s (a snap) | 9.4 to 10.6 cm | 10.5 to 11.1 cm |
| Down 10 cm in 1.5 s | 5.9 to 10.3 cm | 10.0 to 10.8 cm |
| Down 10 cm in 3 s | 0.1 cm | 10.8 to 11.5 cm |
| Down 10 cm in 6 s | 0.1 to 0.2 cm | 10.7 to 11.5 cm |
| Right 4 cm in 0.5 s | 2.3 to 2.8 cm | 4.0 to 5.5 cm |
| Right 4 cm in 3 s | 2.7 to 3.2 cm | 4.5 to 5.0 cm |
| Away 4 cm in 0.5 s | 0.0 to 0.1 cm | 4.5 to 5.7 cm |
| Away 4 cm in 3 s | 0.1 cm | 4.3 to 4.8 cm |

With sensors alone, anything slower than a snap downwards is not seen, and forward/back is not seen at all. With the camera
every move is seen at every speed. The camera readings run 5 to 20% long here because this test contains no brisk movement
before the move, so the app is still assuming a 25 cm bench distance when the true one is 22 cm. In a full pour, where the
hand circles first, the learned distance settles at 22 to 23.5 cm (true 22), 36 to 38.5 (true 35) and 99 to 105 (true 95).

## How Claude holds the phone

Claude has no hands, so Claude writes a list of hand movements ("tip to 55°", "drop 9.5 cm in half a second", "wiggle 1 cm at
2.6 Hz while drawing back 3 cm"). The simulated phone moves through them the way an arm does, with tremor and sway, and
reports what a real phone would. For part of each pour the hand also steers by eye: it looks at where the app draws the
spout, a quarter of a second late, and drifts until the spout is over the spot it wants.

Both pours do what a barista does: fill from high while circling, stop circling, come right down to the surface, pour, lift
and cut through. `proof/pours/heart.json` and `rosetta.json` are the pours behind the "Watch Claude pour" button.

## Results (`results.txt`, pictures in `all-pours.png`)

| Test | Heart | Rosetta |
| --- | --- | --- |
| As shown by the Watch button | 96 | 97 |
| Same pour repeated | 96, pixel-identical (`b7cb10f4`) | 97, pixel-identical (`fbba7289`) |
| Through the app's own Watch button (`claude-*.mp4`) | 96, same fingerprint | 97, same fingerprint |
| Eight different noise seeds | 73, 77, 89, 73, 83, 96, 72, 93 (mean 82) | 97, 97, 97, 98, 96, 97, 96, 96 |
| iPhone sign convention for acceleration | 96 | 97 |
| Second pour, lens already learned | 96 | 96 |
| Lens 10% wider than the app's first guess | 89 | 98 |
| Lens 12% narrower | 87 | 97 |
| Bench 35 cm below instead of 22 | 95 | 96 |
| Floor 95 cm below | 32 | 98 |
| Nearly plain surface (camera locked 29% / 50% of the time) | 44 | 98 |
| Twice the motion blur | 97 | 97 |
| Camera loses 30% of frames | 96 | 93 |
| Camera at 15 frames a second | 98 | 93 |
| Pictures delivered turned 90° (the app has to work that out) | 96 | 97 |
| Pictures delivered turned 270° | 93 | 97 |
| The phone's own shadow in view | 96 | 97 |
| Camera pictures 0.2 s late instead of the assumed 0.07 s | 66 | 97 |
| Everything twice as shaky and noisy (two seeds) | 46, 50 | 88, 93 |
| Same movements, camera off | 95 | 95 |

The Watch button plays the heart with noise seed 6, the best of the eight. The other seven are in the table and the picture.

Controls, same movements with one thing changed:

| Control | Result |
| --- | --- |
| Jug never lowered | 0: every drop dives under, no foam on the surface at all |
| Jug never tipped past 40° | no milk leaves the jug |
| Heart with no lift-and-cut at the end | 63: lobes form, the point does not |
| Rosetta with no wiggle | 57: no layers |
| Paused 7 s with the cup 59% full by tipping back to 30°, then carried on | the pour did not end; the spout stayed within half a centimetre of the hand; finished heart 84 (tipping back to 40° or 20° instead: 82, 86) |
| Paused 7 s by standing the phone fully upright, then carried on | the pour did not end, but upright the camera cannot see the bench, and the spout was 2.4 cm off to one side when the pour resumed: 35 |

The "fingerprint" is a hash of every pixel of the foam picture at the moment it is scored.

What these numbers say plainly:

- The rosetta is robust. The heart is sensitive: it is a heart on every seed, but a few millimetres of unsteadiness in the
  hand shows up as a lopsided lobe, and doubling the shake halves the score.
- Over a floor, or over a surface with almost no detail, the heart fails. Far away, a millimetre of hand movement is too
  small in the picture; with no detail there is nothing to follow and the app falls back to motion sensors.
- The camera does not make the simulated scores higher (camera off: 95 and 95; the older sensors-only pours: 93 to 97 and
  92 to 95). Without the camera the app has to guess forward/back and slow height changes, which suits a simulated hand that
  snaps down on cue and is exactly what did not work for a real hand. What the camera buys is that the jug goes where the
  phone goes.

## How well the app tracked the simulated hand (camera on, both pours, eight seeds)

- Tilt: 0.2° to 0.4° RMS.
- Sideways: 0.14 to 0.38 cm RMS on fifteen of sixteen runs, 1.0 cm on one.
- Forward and back: 0.24 to 0.73 cm RMS.
- Height: 0.45 to 1.01 cm RMS.

## Known limits

- The real camera path is untested on a device (see above).
- It needs something to look at: a bench with grain, marks, a tea towel, a newspaper. A plain white or glossy bench gives it
  little to follow. When it cannot follow, the chip on screen says so and the app carries on with motion sensors.
- Pour over a bench, not the floor.
- To pause, tip back until the flow stops. Standing the phone fully upright points the camera at the wall, and the spout can
  be 2 to 3 cm out when you come back.
- The app assumes the camera's pictures are 0.07 s old. If a phone's are much older (0.2 s), tracking still holds but the
  heart suffers (66).
- The first brisk movement sets the scale. Before it, distances can be 15% out.
- On the first pour on a new phone the lens is still being learned, and tipping further can creep the jug by a few millimetres.
- The bench must stay still under the phone. Something moving that fills most of the picture will be read as the phone moving.
- Lock the screen rotation.

## Physics cross-check (`physics.txt`)

At every 50 ms of a full pour the app's numbers are compared with the same laws computed separately in the test:
spherical-cap cup volume and surface radius, milk conserved between jug and cup, V-notch weir flow, speed gained in the
fall, forward throw, stream thinning by continuity, Froude number and the share of the stream that floats.
All agree to rounding error, except two that differ by under 0.5% because the test reads the jug volume one step later.
This checks that the code computes what the model says. It does not check the model against a real cup of coffee.

## Files

- `lowering.txt`: the movement test, four seeds per row.
- `claude-heart.mp4`, `claude-rosetta.mp4`: screen recordings of the two pours, real speed.
- `claude-final-cups.png`, `heart-stages.png`, `rosetta-stages.png`: stills.
- `all-pours.png`: the final cup from every run in the tables above.
- `pours/`: the hand-movement lists, including the controls and the older sensors-only pours.
