# Proof: tracking the phone with its back camera, and Claude pouring through it

Everything here was produced by `tools/` against the `index.html` in this repository. Rerun it with `tools/proof.sh`,
`node tools/lower.js`, `node tools/movetest.js` and `node tools/phys.js proof/pours/heart.json` (Node, Playwright; Pillow
for the contact sheet).

## Test it yourself on the phone

Nearly everything below was produced with a simulated phone. The app has a test you can run in your hand that shows what
it picks up and gives numbers to send back. Two runs from a real iPhone are reported further down.

1. Open https://jcurran33.github.io/dry-pour/ on the phone (the address itself, so the copy button works).
2. Open **Sensors** and tap **Run movement test**. Allow motion and camera when the phone asks. Lay a ruler or tape
   measure on the bench if you have one. If the back camera has been switched off in Sensors, the test says so first and
   offers to turn it on: take that. Without the camera only the motion sensors are tested.
3. Tip the phone forward as if pouring (55° to 70°) and hold it still over the bench. The readings go to zero.
4. It asks for seven things, one at a time: 10 cm right, back, 10 cm away from you, back, 10 cm down, back, then a
   side-to-side wiggle of about 1 cm for five seconds. Hold still after each move. The screen flashes and beeps when the
   reading is taken; if it does not, tap the picture to move on.
5. The screen shows, live, how far the app thinks the phone is from where it started (right, away, up), on a 5 cm grid with
   a ring where it should end up. At the end it lists what it read for each move.
6. Tap **Copy test results** and paste them into the chat. They are numbers only, no pictures: five lines a second of what
   the camera alone said, what the motion sensors alone said, what the app settled on, how many points the camera was
   following, the bench distance and lens it learned, and the phone's picture size and rate.

### The first result from a real iPhone

One run has come back, from an iPhone on iOS 18 in Safari. The back camera was switched off in the app's settings, so the
camera was never started and the run measured the motion sensors alone, with the phone held nearly flat (85° to 89°):

| Asked | Read |
| --- | --- |
| 10 cm right | 2.5 cm |
| 10 cm away | 0 cm |
| 10 cm down | 4.1 cm at the moment of reading, after swinging between +12 and -2 cm during the move |
| Lift back up | swung to +13 cm, then -8 cm, settled 5.5 cm out |
| Wiggle | 1 swing |

That is 1 check of 7. It says the motion-sensor fallback is poor on a real phone: sideways under-reads by four times,
forward and back is not seen (it never is without the camera), and height lurches by more than 10 cm during a move before
being pulled back. Because of this run the test now stops and says so when the camera is off, and the Phone start screen
says so too.

### The second result: the same iPhone with the camera on

Back Camera, 480 by 640 pixels, 36 pictures a second, phone held nearly flat (77° to 90°). The camera followed the bench
for 100% of the test, on 110 to 130 points, with the points fitting a flat surface to 1 to 2 pixels.

| Asked | Read |
| --- | --- |
| 10 cm right | 13.3 cm, 2.3 off line |
| back | 2.9 cm out |
| 10 cm away | 13.1 cm, 3.4 off line |
| back | 6.1 cm out |
| 10 cm down | 15.4 cm |
| back up | 5.5 cm out |
| Wiggle | followed: about ±2.5 cm, two and a half swings in the 2.7 s that were left of the step |

What this shows:

- **The camera works on the phone.** Every move was seen, in the right direction, smoothly, and coming back read as
  coming back. This is the first evidence of that.
- **Distances read about a third long, because the bench distance was never learned.** It stayed at the 25 cm starting
  guess for the whole test, not moving by a millimetre. If the sideways and forward moves really were 10 cm, the true
  distance was about 19 cm, and with that figure the three readings would have been about 10, 10 and 11.5 cm. (That would
  also mean the drop ended about 3 cm above the bench, and the camera kept following.)
- **The lens figure was dragged from 0.72 to its lowest allowed value, 0.59,** during the lift, and saved.
- Height sank by 3 to 5 cm over the sideways and forward moves. Part of that is real: the phone went from 79° to 89°
  tipped, which lowers its top edge, and a hand sags. The inflated scale makes it look a third bigger than it was.

A bench distance that does not move at all means the learning never ran, and it only refuses to run when the times given
to the pictures are unusable: repeated, backwards, or on a different clock from the motion sensors. The same fault would
make the app think the phone is not turning when it is, which is the condition under which it lets itself learn the lens,
and explains the lens figure. On this iPhone Safari reports a capture time with each frame (the report says so) and the
app trusted it. In the simulation frames always carry correct times, so this could not show up there. See change 15.
The next run's results include the timing figures that will confirm or refute this.

"In range" means a 10 cm move read as 7 to 13.5 cm and no more than 3.5 cm off its line, back at the start within 2.5 cm,
and three or more swings of 0.4 to 3.5 cm in the wiggle. `movement-test.png` shows the screens.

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

11. **Movement test** (above): Sensors, "Run movement test". The screen is kept awake while the app is in use.
12. **The bench distance was learned badly from slow or small movements, and that is fixed.** The camera measures movement
    as a fraction of the phone's height above the bench; the motion sensors turn that into centimetres. The old method
    picked which moments to learn from partly by how strongly the sensors were reading, and sensor noise counts as a strong
    reading. When the hand moved slowly the choice favoured moments where noise made the movement look bigger, so the
    bench looked further away than it was and every distance came out long. In the simulated movement test a 10 cm move
    made over 3 seconds read 13.9, 19.5 and 19.5 cm, and a 5 cm move read 8.4, 8.8 and 7.2. Now the moments are chosen by
    what the camera sees alone (the camera's reading is the clean one), the fit is a plain straight-line fit of sensor
    against camera, and the app also works out how late the camera's pictures are instead of assuming 0.07 s for the
    fit. The same two tests now read 8.7, 10.8, 10.1 and 6.1, 6.1, 5.7.

13. **The movement test will not run quietly without the camera.** If the back camera is switched off it says so and
    offers "Turn the camera on and test". If the camera is on but does not start, the result says why.
14. **Held flat, the app no longer mislearns the lens.** Running the simulated test with the phone nearly flat, as in the
    real run above, the lens figure slid to its lowest allowed value (0.59 for a true 0.76) and was saved for next time.
    A camera looking straight down learns nothing about its lens from being moved about, so within 15° of straight down
    the lens is now learned only from the phone turning.

15. **Picture times are no longer taken on trust.** Each picture has to be matched to the way the phone was pointing and
    to what the motion sensors felt at the moment it was taken. The app used whatever capture time the browser reported,
    and read it from a separate timer that could see the same report twice. Now each frame is handled once, when the
    browser announces it (a timer takes over if announcements stop); the reported capture time is used only if it is a
    believable 5 to 300 ms before now on the page's clock; otherwise the frame is taken to be as old as believable reports
    have been, or 70 ms; and no two frames are ever given the same time or times that run backwards. Tested with made-up
    frame reports (good, on another clock, repeated, missing) and with a made-up picture source in place of the camera.
    Not tested on a phone.
16. **The saved lens figure from before this fix is discarded** (it was learned under the timing fault).
17. **Movement test details.** The wiggle's five seconds now start when the wiggling starts, and swings of up to 3.5 cm
    count. The copied results now include the frame timing and the bench-distance sums.

The picture never leaves the phone and is never kept. Each frame is shrunk to 240 pixels, measured and thrown away.

## What has and has not been tested

- Tested: the whole chain from camera pixels to the jug. A simulated phone (`src/vphone.js`) draws what a back camera would
  see of a bench (with grain, motion blur, a lens 6% off from what the app assumes, 70 ms delay, timing error and dropped
  frames) and produces noisy motion-sensor readings. The app is given only those pictures and readings.
- Tested for the wall problem: the simulated room now has a wall ahead (25 or 40 cm), a bench that ends 12 cm behind the
  phone with the floor 90 cm lower, and things 6 to 14 cm tall standing on the bench. The pours are run with a person's
  start: phone leaning 20° and moved about for four seconds, upright and moved about, or upright and still, then tipped to pour.
- **A real camera on a real phone: one run so far** (above), and it found a fault the simulation could not. Running a
  camera test in this environment was blocked, so the real camera path is tested only in your hand. The fix for that
  fault has not been on a phone yet. No pour has been reported with the camera on since the wall fix.
- The movement test was run with the simulated phone doing the moves (`movement-test.txt`), and once through its real
  buttons in a browser with hand-made sensor readings and no camera: start, tip, zero, seven steps, result sheet, copy,
  Done. On the phone it has now been run twice.
- The start flow and its wording were tested in a browser with hand-made orientation readings and the camera flag set by
  hand (no camera): tipped at the start it asks for upright; upright it starts; tipped to 62° with no lock it pours and,
  after a second and a half, says the bench is not being followed.

## The app's own movement test, run by the simulated phone (`movement-test.txt`)

The simulated hand does what the test asks, on a fixed timetable, and the lines are what the result sheet showed.

| Run | 10 cm right | 10 cm away | 10 cm down | Back at start, out by | Wiggle of ±1 cm | In range |
| --- | --- | --- | --- | --- | --- | --- |
| As asked, moves take 1 s | 11.1 | 11.0 | 10.4 | 0.4, 1.2, 1.1 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Moves take 3 s | 8.7 | 10.8 | 10.1 | 0.4, 0.5, 0.7 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Noise seed 2 | 9.8 | 10.4 | 9.5 | 0.6, 0.6, 0.3 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Noise seed 3 | 9.9 | 9.1 | 9.5 | 0.5, 0.5, 0.8 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Bench 35 cm below instead of 22 | 10.6 | 10.6 | 10.1 | 0.3, 1.4, 1.2 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Wall 40 cm ahead | 11.1 | 11.0 | 10.4 | 0.3, 1.1, 1.0 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Phone held nearly flat (tipped 87°) | 11.0 | 11.1 | 9.9 | 0.2, 0.6, 0.6 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Nearly flat, noise seed 2 | 9.8 | 10.5 | 9.2 | 0.9, 0.9, 0.4 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Nearly flat, moves take 3 s | 8.5 | 11.7 | 10.6 | 0.2, 0.2, 0.4 | 10 to 12 swings of ±0.9 to 1.0 | 7 of 7 |
| Hand moves only 5 cm (the test should object) | 6.1 | 6.1 | 5.7 | 0.3, 1.1, 1.0 | 10 to 12 swings of ±0.9 to 1.0 | 4 of 7, the three moves marked wrong |
| Camera off, motion sensors alone | 7.1 | not seen | see note | | not seen | 3 of 7 |

So in simulation a 10 cm move reads between 8.5 and 11.7 cm, and a 5 cm move reads about 6. That is a measuring error of
up to about 15 to 20%, mostly from the learned bench distance (19.3 to 20.3 cm when the true one is 22; 33.4 for 35).

Note on the camera-off run: with no camera the push away is not seen at all, so that step waits out its 12-second limit
and the steps after it no longer line up with the simulated hand's timetable. What that run does show is that motion
sensors alone read a 10 cm sideways move as 7.1 cm and do not see a move away from you or a 1 cm wiggle. The real iPhone
did worse than that (2.5 cm for the same move, and height lurching by 10 cm), so the simulated motion sensors are kinder
than real ones and the camera-off rows in this document flatter the fallback.

## Single moves (`lowering.txt`)

The simulated hand tips the phone to pour, then makes one move and holds. Four noise seeds per row. The app's help with
forward/back and the steady-hand allowance are switched off for this test, so what is read is what was measured.

| The hand moves | Motion sensors alone read | Camera and sensors read |
| --- | --- | --- |
| Down 10 cm in 0.5 s (a snap) | 9.4 to 10.6 cm | 11.2 to 12.5 cm as the hand stops, 9.9 to 10.7 a second and a half later |
| Down 10 cm in 1.5 s | 5.9 to 10.3 cm | 10.0 to 10.9 cm |
| Down 10 cm in 3 s | 0.1 cm | 10.2 to 11.1 cm |
| Down 10 cm in 6 s | 0.1 to 0.2 cm | 11.5 to 12.1 cm |
| Right 4 cm in 0.5 s | 2.3 to 2.8 cm | 4.1 to 4.3 cm |
| Right 4 cm in 3 s | 2.7 to 3.2 cm | 4.8 to 5.3 cm |
| Away 4 cm in 0.5 s | 0.0 to 0.1 cm | 4.7 to 5.8 cm |
| Away 4 cm in 3 s | 0.1 cm | 4.7 to 5.1 cm |

With sensors alone, anything slower than a snap downwards is not seen, and forward/back is not seen at all. With the camera
every move is seen at every speed. The camera readings run up to 25% long here because this test contains no brisk movement
before the move, so the app is still assuming a 25 cm bench distance when the true one is 22 cm, and the lens has not been
learned yet. In a full pour, where the hand circles first, the learned distance settles at 20.5 to 21.3 cm (true 22) and
30.7 to 32.8 (true 35). Over a floor 95 cm below it does not settle (25 to 74).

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
| As shown by the Watch button | 92 | 97 |
| Same pour repeated | 92, pixel-identical (`9f752bcd`) | 97, pixel-identical (`7429b708`) |
| Through the app's own Watch button (`claude-*.mp4`) | 92, same fingerprint | 97, same fingerprint |
| Eight different noise seeds | 79, 76, 78, 60, 90, 92, 75, 94 (mean 81) | 97, 96, 99, 98, 97, 98, 97, 96 |
| **Leaning start facing a wall 25 cm ahead, bench 30 cm below** | 94 | 97 |
| **Upright start, moved about, wall 40 cm ahead** | 89 | 97 |
| **Upright still start, wall 40 cm ahead, bench edge 12 cm behind, things standing on the bench** | 87 | 98 |
| iPhone sign convention for acceleration | 89 | 97 |
| Second pour, lens already learned | 93 | 96 |
| Lens 10% wider than the app's first guess | 95 | 98 |
| Lens 12% narrower | 91 | 97 |
| Bench 35 cm below instead of 22 | 84 | 98 |
| Floor 95 cm below | 23 | 93 |
| Nearly plain surface (camera locked 40% / 47% of the time) | 49 | 96 |
| Twice the motion blur | 93 | 97 |
| Camera loses 30% of frames | 81 | 97 |
| Camera at 15 frames a second | 92 | 98 |
| Pictures delivered turned 90° (the app has to work that out) | 94 | 97 |
| Pictures delivered turned 270° | 94 | 97 |
| The phone's own shadow in view | 94 | 97 |
| Camera pictures 0.2 s late instead of the assumed 0.07 s | 52 | 95 |
| Everything twice as shaky and noisy (two seeds) | 48, 46 | 90, 93 |
| Same movements, camera off | 95 | 95 |

The Watch button plays the heart with noise seed 6, one of the three best of the eight. The others are in the table and the
picture. The hand movements are the same lists as before; only the app changed. Against the version before the bench-distance
fix the headline scores are about the same (93 and 97 then, 92 and 97 now) and single rows moved by a few points either
way. Three heart rows got clearly worse: bench 35 cm below (91 to 84), floor (35 to 23) and pictures 0.2 s late (63 to 52).
One got clearly better: lens 10% wider (83 to 95). The Watch-button heart lost its point (93 to 92) to change 14.

In the three wall rows the spout stayed within 0.17 to 0.27 cm RMS of the hand sideways, 0.12 to 0.51 cm forward and back
and 0.15 to 0.44 cm in height, with the camera following the bench for 96 to 98% of the time the jug was tipped. The same
leaning start against the last version's tracker: sideways error 0.72 cm, bench distance learned as 15 cm instead of 30.

Controls, same movements with one thing changed:

| Control | Result |
| --- | --- |
| Jug never lowered | 0: every drop dives under, no foam on the surface at all |
| Jug never tipped past 40° | no milk leaves the jug |
| Heart with no lift-and-cut at the end | 62: lobes form, the point does not |
| Rosetta with no wiggle | 57: no layers |
| Paused 7 s with the cup 59% full by tipping back to 30°, then carried on | the pour did not end; the camera let go and picked the bench up again; forward/back was 1.3 cm RMS out afterwards; finished heart 81 |
| Paused 7 s by standing the phone fully upright, then carried on | the pour did not end; the camera let go and picked the bench up again; forward/back was 2.3 cm RMS out afterwards; finished heart 80 |

The "fingerprint" is a hash of every pixel of the foam picture at the moment it is scored.

What these numbers say plainly:

- The rosetta is robust. The heart is sensitive: it is a heart on every seed, but a few millimetres of unsteadiness in the
  hand shows up as a lopsided lobe, and doubling the shake halves the score.
- Over a floor, or over a surface with almost no detail, the heart fails. Far away, a millimetre of hand movement is too
  small in the picture; with no detail there is nothing to follow and the app falls back to motion sensors.
- The camera does not make the simulated scores higher (camera off: 95 and 95; the older sensors-only pours: 93 to 97 and
  92 to 95). Without the camera the app has to guess forward/back and slow height changes, which suits a simulated hand that
  snaps down on cue and is exactly what did not work for a real hand. What the camera buys is that the jug goes where the
  phone goes. The one real-phone run so far (camera off) bears this out: the motion sensors read a 10 cm sideways
  move as 2.5 cm and lurched in height, far worse than the simulated sensors do, so the camera-off scores here are not a
  guide to how the app feels in the hand without the camera.

## How well the app tracked the simulated hand (camera on, both pours, eight seeds)

- Tilt: 0.2° to 0.4° RMS.
- Sideways: 0.11 to 0.32 cm RMS.
- Forward and back: 0.11 to 0.47 cm RMS.
- Height: 0.14 to 0.40 cm RMS.
- The camera was following the bench for 95 to 96% of the time the jug was tipped.

Where the spout is counts from the moment milk starts, and only while the jug is tipped 40° or more. Upright, no milk
flows and the camera is not looking at the bench.

## Known limits

- The real camera has one run on one iPhone behind it (see the top). The timing fix made after it is untested on a phone.
- It needs something to look at: a bench with grain, marks, a tea towel, a newspaper. A plain white or glossy bench gives it
  little to follow. When it cannot follow, the chip on screen says so and the app carries on with motion sensors.
- Pour over a bench, not the floor. Over a floor the app does not learn the distance and the heart fails (23).
- While the phone is tipped back to within 35° of upright the camera is not used. Across a pause the motion sensors
  carry the position, and the spout can be 1 to 3 cm out forward or back when you tip over again.
- The pour still starts with the phone upright: a full jug held tipped would already be pouring.
- The app assumes the camera's pictures are 0.07 s old. If a phone's are much older (0.2 s), tracking still holds but the
  heart suffers (52).
- Distances are good to about 15 to 20% in simulation, not better: a 10 cm move reads 8.5 to 11.7 cm. Before the first
  brisk movement they can be 25% long.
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

- `movement-test.txt`, `movement-test.png`: the app's own movement test run by the simulated phone, and its screens.
- `lowering.txt`: single moves, four seeds per row.
- `claude-heart.mp4`, `claude-rosetta.mp4`: screen recordings of the two pours, real speed.
- `claude-final-cups.png`, `heart-stages.png`, `rosetta-stages.png`: stills.
- `all-pours.png`: the final cup from every run in the tables above.
- `pours/`: the hand-movement lists, including the controls and the older sensors-only pours.
