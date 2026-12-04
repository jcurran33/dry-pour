/* Claude's pours: the hand movements Claude chose, one attempt at a time, by looking at the screen after each attempt and adjusting.
   Each line is one movement of the hand holding the phone: d seconds, tilt in degrees, x / y / z in cm from where the phone started
   (right, away, up), wig = side-to-side wiggle [cm, Hz], circ = circling [cm, Hz], aim = steer by eye until the app draws the spout
   over that spot in the cup. They are replayed through the simulated phone in vphone.js, front camera included (cam: true), so the
   app only ever sees motion-sensor readings and camera sightings of a face, never these numbers.
   Both pours do what a barista does: fill from high, come right down to the surface with the flow nearly shut, then open it up. */
const POURS = {
  heart: { opt: { seed: 2, cam: true }, cmds: [
    {d: 1.0},
    {d: 0.9, tilt: 55},
    {d: 5.0, tilt: 61.5, circ: [1.0, 1.0], aim: [0, 2.2]},
    {d: 0.5, z: -11.5, tilt: 57, circ: [0, 1.0]},
    {d: 0.7},
    {d: 0.35, tilt: 66, aim: null},
    {d: 1.6, tilt: 72.5, y: -0.6},
    {d: 1.5, tilt: 78, y: -1.2},
    {d: 0.35, z: -6.8, tilt: 76},
    {d: 0.4, tilt: 72, y: 5.5},
    {d: 0.3, tilt: 30, z: -5},
    {d: 0.8, tilt: 0} ] },
  rosetta: { opt: { seed: 1, cam: true }, cmds: [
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
