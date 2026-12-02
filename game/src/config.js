// SENJA GP — config: all tuning numbers in one place.
// The game is a top-down 2D arcade racer: 3 laps, 6 cars, one sunset circuit.
export const CONFIG = {
  world: { w: 3600, h: 2400 },
  track: {
    halfWidth: 80,
    // Closed-loop control points of the "Senja" circuit: long start straight,
    // fast sweeper, hairpin, S-curves, then a technical infield.
    controlPoints: [
      [600, 450], [1800, 330], [2900, 420], [3250, 900],
      [3000, 1420], [3300, 1900], [2550, 2150], [1800, 2050],
      [1350, 1650], [750, 1900], [420, 1350], [450, 820],
    ],
    samples: 900,
    checkpoints: 4, // gates that must be passed in order for a lap to count
  },
  race: { laps: 3, rivals: 5 },
  // Car roster: real trade-offs (speed vs grip vs acceleration).
  cars: [
    {
      id: 'ember', name: 'EMBER GT', color: '#ff7a1a', accent: '#ffd166',
      topSpeed: 560, accel: 430, brake: 760, grip: 11.0, steer: 2.55,
      body: 'gt', blurb: 'Balanced grand tourer. Forgiving, quick everywhere.',
    },
    {
      id: 'comet', name: 'COMET F1', color: '#2ec4b6', accent: '#a7f3ea',
      topSpeed: 610, accel: 380, brake: 820, grip: 12.5, steer: 2.85,
      body: 'open', blurb: 'Top speed and grip king. Slow off the line, brutal in corners.',
    },
    {
      id: 'dune', name: 'DUNE RALLY', color: '#ffd166', accent: '#ff5d8f',
      topSpeed: 515, accel: 520, brake: 700, grip: 9.5, steer: 2.35,
      body: 'hatch', blurb: 'Rocket acceleration, loves to drift. Loose on the limit.',
    },
  ],
  rivalColors: ['#8b5cf6', '#ff5d8f', '#e8e8e8', '#38bdf8', '#a3e635'],
  physics: {
    reverseMax: 130,
    offTrackDrag: 2.6, // extra decel per second when on grass
    offTrackGrip: 4.2,
    driftGrip: 2.1, // lateral grip while drifting
    driftBoost: 1.12, // speed multiplier on drift exit
    wallSlow: 0.55, // speed kept after a wall scrape
    carRadius: 22,
  },
  ai: {
    baseSkill: 0.97, // AI target speed vs a competent player lap
    rubberBand: 0.06, // +/- target speed when far ahead/behind the player
    lookahead: 90, // px ahead on the racing line, scaled by speed
    wobble: 0.03, // per-rival racing-line offset jitter
  },
  audio: { musicTempo: 132 },
  shots: { seed: 1 },
};
