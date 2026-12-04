/* Claude's pours: the hand movements Claude chose, one attempt at a time, by looking at the screen after each attempt and adjusting.
   Each line is one movement of the hand holding the phone: d seconds, tilt in degrees, x / y / z in cm from where the phone started
   (right, away, up), wig = side-to-side wiggle [cm, Hz], circ = circling [cm, Hz]. They are replayed through the simulated phone in
   vphone.js, so the app only ever sees motion-sensor readings, never these numbers. */
const POURS = {
  heart: { opt: { seed: 1 }, cmds: [
    {d: 1.0},
    {d: 0.9, tilt: 55},
    {d: 5.0, tilt: 61.5, circ: [1.0, 1.0]},
    {d: 0.5, z: -9.5, tilt: 66, circ: [0, 1.0]},
    {d: 1.8, tilt: 72.5, z: -9.0},
    {d: 1.5, tilt: 78, z: -8.6},
    {d: 0.35, z: -4.8, tilt: 76},
    {d: 0.4, tilt: 74, y: 3},
    {d: 0.3, tilt: 30, z: -3},
    {d: 0.8, tilt: 0} ] },
  rosetta: { opt: { seed: 1 }, cmds: [
    {d: 1.0},
    {d: 0.9, tilt: 55},
    {d: 5.0, tilt: 61.5, circ: [1.0, 1.0]},
    {d: 0.5, z: -9.5, tilt: 66, circ: [0, 1.0]},
    {d: 1.6, tilt: 71.5, z: -9.0, wig: [1.1, 2.6]},
    {d: 1.9, tilt: 78, z: -8.6, wig: [0.9, 2.6]},
    {d: 0.35, z: -4.8, tilt: 74, x: -0.4, wig: [0, 2.6]},
    {d: 0.45, tilt: 72, y: 3},
    {d: 0.3, tilt: 30, z: -3},
    {d: 0.8, tilt: 0} ] }
};
