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

10. **The camera no longer mistakes the wall for the bench.** The pour starts with the phone upright, and upright the back
    camera faces a wall or the room. The app used to start following whatever was in the lower part of that picture, laid
    out its idea of "the bench" from it, learned the bench distance and the lens from it, and then came apart when the phone
    was tipped over the real bench. In the simulation, with a wall 25 cm ahead, it learned a bench distance of 15 cm when
    the true one was 30. What it does now:
    - Nothing is followed until the phone is tipped forward 40° or more, and the camera lets go again when it is tipped back
      to within 35° of upright. What the camera faces while upright is ignored.
    - At pick-up only what is within 40° of straight down is believed at once. Everything further out (where a wall behind
      the bench would be) and every patch that comes into view later is on probation: it is believed only after the phone
      has moved a twentieth of its height and the patch has stayed where a patch on the bench would be. A wall, a cup or a
      bench edge slides out of place and is dropped.
    - If the phone is still swinging over when the bench is picked up, that first layout is provisional and is redone at the
      first moment the phone turns slowly.
    - The lens is only learned from moments when the phone turns slowly, and every candidate lens is judged on the same
      patches. (Before, a wrong lens that pushed the awkward far-off patches out of view scored better for it.)
    - The pour's starting point is where the spout was when the milk started. For the half second or so until the camera
      has the bench, the spout is held there rather than following the motion sensors' reading of the jug being swung over,
      which was good for a 4 cm dip.
    - A mistake made earlier in this work is fixed: after the camera lost the bench mid-pour and found it again, the height
      could be counted twice.

The picture never leaves the phone and is never kept. Each frame is shrunk to 240 pixels, measured and thrown away.

## What has and has not been tested

- Tested: the whole chain from camera pixels to the jug. A simulated phone (`src/vphone.js`) draws what a back camera would
  see of a bench (with grain, motion blur, a lens 6% off from what the app assumes, 70 ms delay, timing error and dropped
  frames) and produces noisy motion-sensor readings. The app is given only those pictures and readings.
- Tested for the wall problem: the simulated room now has a wall ahead (25 or 40 cm), a bench that ends 12 cm behind the
  phone with the floor 90 cm lower, and things 6 to 14 cm tall standing on the bench. The pours are run with a person's
  start: phone leaning 20° and moved about for four seconds, upright and moved about, or upright and still, then tipped to pour.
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
| Down 10 cm in 0.5 s (a snap) | 9.4 to 10.6 cm | 10.7 to 11.2 cm |
| Down 10 cm in 1.5 s | 5.9 to 10.3 cm | 10.1 to 11.0 cm |
| Down 10 cm in 3 s | 0.1 cm | 11.6 to 12.1 cm |
| Down 10 cm in 6 s | 0.1 to 0.2 cm | 11.5 to 12.1 cm |
| Right 4 cm in 0.5 s | 2.3 to 2.8 cm | 4.2 to 4.4 cm on three seeds, 6.1 on one |
| Right 4 cm in 3 s | 2.7 to 3.2 cm | 4.8 to 5.3 cm |
| Away 4 cm in 0.5 s | 0.0 to 0.1 cm | 4.7 to 5.8 cm |
| Away 4 cm in 3 s | 0.1 cm | 4.7 to 5.1 cm |

With sensors alone, anything slower than a snap downwards is not seen, and forward/back is not seen at all. With the camera
every move is seen at every speed. The camera readings run 5 to 20% long here because this test contains no brisk movement
before the move, so the app is still assuming a 25 cm bench distance when the true one is 22 cm, and the lens has not been
learned yet. In a full pour, where the hand circles first, the learned distance settles at 20.5 to 21.7 cm (true 22),
32 to 35 (true 35) and 75 to 93 (true 95). With a wall 25 cm ahead and a leaning start it settles at 31 to 32 (true 30).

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
| As shown by the Watch button | 93 | 97 |
| Same pour repeated | 93, pixel-identical (`2f3798ae`) | 97, pixel-identical (`2df1d3a1`) |
| Through the app's own Watch button (`claude-*.mp4`) | 93, same fingerprint | 97, same fingerprint |
| Eight different noise seeds | 81, 74, 81, 67, 89, 93, 71, 93 (mean 81) | 97, 96, 99, 96, 97, 98, 96, 97 |
| **Leaning start facing a wall 25 cm ahead, bench 30 cm below** | 96 | 94 |
| **Upright start, moved about, wall 40 cm ahead** | 87 | 97 |
| **Upright still start, wall 40 cm ahead, bench edge 12 cm behind, things standing on the bench** | 87 | 97 |
| iPhone sign convention for acceleration | 95 | 97 |
| Second pour, lens already learned | 94 | 96 |
| Lens 10% wider than the app's first guess | 83 | 96 |
| Lens 12% narrower | 93 | 97 |
| Bench 35 cm below instead of 22 | 91 | 97 |
| Floor 95 cm below | 35 | 91 |
| Nearly plain surface (camera locked 36% / 61% of the time) | 52 | 95 |
| Twice the motion blur | 95 | 96 |
| Camera loses 30% of frames | 80 | 97 |
| Camera at 15 frames a second | 92 | 97 |
| Pictures delivered turned 90° (the app has to work that out) | 94 | 97 |
| Pictures delivered turned 270° | 93 | 97 |
| The phone's own shadow in view | 91 | 97 |
| Camera pictures 0.2 s late instead of the assumed 0.07 s | 63 | 96 |
| Everything twice as shaky and noisy (two seeds) | 46, 47 | 87, 91 |
| Same movements, camera off | 95 | 95 |

The Watch button plays the heart with noise seed 6, one of the two best of the eight. The others are in the table and the
picture. The heart scores a few points lower than in the last version on some rows (96 to 93 as shown). The hand movements
are the same list as before and were tuned against the old tracker.

In the three wall rows the spout stayed within 0.16 to 0.28 cm RMS of the hand sideways, 0.10 to 0.47 cm forward and back
and 0.23 to 0.67 cm in height, with the camera following the bench for 96 to 97% of the time the jug was tipped. The same
leaning start against the last version's tracker: sideways error 0.72 cm, bench distance learned as 15 cm instead of 30.

Controls, same movements with one thing changed:

| Control | Result |
| --- | --- |
| Jug never lowered | 0: every drop dives under, no foam on the surface at all |
| Jug never tipped past 40° | no milk leaves the jug |
| Heart with no lift-and-cut at the end | 63: lobes form, the point does not |
| Rosetta with no wiggle | 57: no layers |
| Paused 7 s with the cup 59% full by tipping back to 30°, then carried on | the pour did not end; the camera let go and picked the bench up again; forward/back was 1.4 cm RMS out afterwards; finished heart 81 |
| Paused 7 s by standing the phone fully upright, then carried on | the pour did not end; the camera let go and picked the bench up again; forward/back was 2.4 cm RMS out afterwards; finished heart 82 (it was 35 in the last version) |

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
- Sideways: 0.13 to 0.34 cm RMS.
- Forward and back: 0.15 to 0.49 cm RMS.
- Height: 0.13 to 0.50 cm RMS.
- The camera was following the bench for 94 to 96% of the time the jug was tipped.

Where the spout is counts from the moment milk starts, and only while the jug is tipped 40° or more. Upright, no milk
flows and the camera is not looking at the bench. The last version's figures (sideways 0.14 to 0.38 with one run at 1.0,
forward and back 0.24 to 0.73, height 0.45 to 1.01) counted the un-tipping at the end as well, so part of the difference
is the way of counting and the two sets are not directly comparable.

## Known limits

- The real camera path is untested on a device (see above).
- It needs something to look at: a bench with grain, marks, a tea towel, a newspaper. A plain white or glossy bench gives it
  little to follow. When it cannot follow, the chip on screen says so and the app carries on with motion sensors.
- Pour over a bench, not the floor.
- While the phone is tipped back to within 35° of upright the camera is not used. Across a pause the motion sensors
  carry the position, and the spout can be 1 to 3 cm out forward or back when you tip over again.
- The pour still starts with the phone upright: a full jug held tipped would already be pouring.
- The app assumes the camera's pictures are 0.07 s old. If a phone's are much older (0.2 s), tracking still holds but the
  heart suffers (63).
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
