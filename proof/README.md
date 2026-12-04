# Proof: Claude pours latte art through the phone sensors

Everything here was produced by `tools/` against the `index.html` in this repository. Rerun it with `tools/proof.sh` (Node, Playwright).

## How Claude holds the phone

Claude has no hands, so the app contains a simulated phone (`src/vphone.js`). Claude writes a list of hand movements
("tip to 55° over 0.9 s", "drop 9.5 cm in half a second", "wiggle 1.1 cm at 2.6 Hz"). The simulated phone moves through them
the way an arm does, works out what a real phone's motion sensors would report (with sensor noise, bias, a wandering sense of
"down", hand tremor and body sway), and fires ordinary `deviceorientation` and `devicemotion` events. The app receives nothing
else: it has to track those events exactly as it tracks a real phone, and the jug, stream and milk follow from that.

The two pours in `proof/pours/heart.json` and `rosetta.json` were found by hand: pour, look at the screenshot, change a
movement, pour again. The heart took seven attempts, the rosetta three. They are the pours behind the "Watch Claude pour" button.

This is a simulated phone, not a real one in a real hand. What it shows is that the app's tracking and physics, fed
sensor-grade data, respond to tilt, height, wiggle and lift the way a barista expects, and that good latte art is reachable.

## Results (`results.txt`, pictures in `all-pours.png`)

| Test | Heart | Rosetta |
| --- | --- | --- |
| Claude's pour, sensor seed 1 | 97 | 95 |
| Same pour repeated | 97, pixel-identical (`ee21e76e`) | 95, pixel-identical (`eff36503`) |
| Through the app's own Watch button (`claude-*.mp4`) | 97, same fingerprint | 95, same fingerprint |
| Eight different sensor-noise and tremor seeds | 91 to 97, mean 94 | 88 to 97, mean 94.5 |
| iPhone sign convention for acceleration | 97 | 95 |
| Hand twice as shaky, sensors twice as noisy (two seeds) | 41, 40 | 86, 77 |

Controls, same movements with one thing removed:

| Control | Result |
| --- | --- |
| Jug never lowered (stays about 10 cm above the milk) | 0: every drop dives under, no foam on the surface at all |
| Jug never tipped past 40° | no milk leaves the jug |
| Heart with no lift-and-cut at the end | 88: lobes and cleft form, the point does not |
| Rosetta with no wiggle | 53: no layers |

The "fingerprint" is a hash of every pixel of the foam picture at the moment it is scored.

## How well the app tracked the simulated hand

Measured against the simulated hand's true position, over the eight nominal seeds:

- Tilt: 0.2° to 0.4° RMS.
- Sideways (swing of the wrist, circles, wiggle): 0.3 to 0.55 cm RMS, worst single reading 1.1 cm.
- Height: the decisive 9.5 cm drop to the cup reads within about 1 cm on most seeds and overshoots by up to 3 cm on the worst.
  Over the whole pour the error is 1.2 to 3.1 cm RMS, because slow height changes (a centimetre or two over several seconds)
  are below what an accelerometer can separate from its own drift. The jug cannot go below the milk, and that floor
  absorbs the overshoot, which is why the scores hold.
- Forward and back: not measured at all. Motion sensors cannot do it (a 0.4° error in "down" looks the same as the arm
  accelerating). In Phone mode the app carries the jug back and forward itself; that setting is on the Sensors panel.

## Physics cross-check (`physics.txt`)

At every 50 ms of a full pour the app's numbers are compared with the same laws computed separately in the test:
spherical-cap cup volume and surface radius, milk conserved between jug and cup, V-notch weir flow, speed gained in the
fall, forward throw, stream thinning by continuity, Froude number and the share of the stream that floats.
All agree to rounding error, except two that differ by under 0.5% because the test reads the jug volume one step later.
This checks that the code computes what the model says. It does not check the model against a real cup of coffee.

## Files

- `claude-heart.mp4`, `claude-rosetta.mp4`: screen recordings of the two pours, real speed.
- `claude-final-cups.png`, `heart-stages.png`, `rosetta-stages.png`: stills.
- `all-pours.png`: the final cup from every run in the tables above.
- `pours/`: the hand-movement lists, including the controls.
