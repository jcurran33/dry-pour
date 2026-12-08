/* Claude's pours: the hand movements Claude chose, one attempt at a time, by looking at the screen after each attempt and adjusting.
   Each line is one movement of the hand holding the phone: d seconds, tilt in degrees, x / y / z in cm from where the phone started
   (right, away, up), wig = side-to-side wiggle [cm, Hz], circ = circling [cm, Hz], aim = steer by eye until the app draws the spout
   over that spot in the cup. They are replayed through the simulated phone in vphone.js, back camera included (cam: true), so the
   app only ever sees motion-sensor readings and pictures of a bench, never these numbers.
   Both pours do what a barista does: fill from high while circling, stop circling, come right down to the surface, pour, lift and cut. */
const POURS = {
  heart: { opt: {seed: 6, cam: true}, cmds: [
    {d: 1.0},
    {d: 0.9, tilt: 55},
    {d: 4.4, tilt: 60.72, circ: [1.0, 1.0], aim: [0, 1.0]},
    {d: 0.6, tilt: 61.5, circ: [0, 1.0]},
    {d: 0.5, z: -9.5, tilt: 66, aim: [0, 2.2]},
    {d: 0.7, tilt: 68.5, z: -9.3},
    {d: 1.1, tilt: 72.5, z: -9.0},
    {d: 1.5, tilt: 78, z: -8.6},
    {d: 0.35, z: -2.8, tilt: 76, aim: null},
    {d: 0.45, tilt: 75, y: 3.6},
    {d: 0.25, tilt: 40, y: 4.8, z: -1.4999999999999998},
    {d: 0.8, tilt: 0} ] },
  rosetta: { opt: {seed: 1, cam: true}, cmds: [
    {d: 1.0},
    {d: 0.9, tilt: 55},
    {d: 5.0, tilt: 61.5, circ: [1.0, 1.0], aim: [0, 1.0]},
    {d: 0.5, z: -11.5, tilt: 57, circ: [0, 1.0]},
    {d: 0.7},
    {d: 0.35, tilt: 66, aim: null},
    {d: 3.5, tilt: 78, y: -3.2, wig: [1.0, 2.6]},
    {d: 0.3, z: -6.8, tilt: 75, wig: [0, 2.6]},
    {d: 0.45, tilt: 73.5, y: 2.2},
    {d: 0.3, tilt: 30, z: -5},
    {d: 0.8, tilt: 0} ] }
};
