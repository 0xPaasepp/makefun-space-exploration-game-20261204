// Deterministic staged scenes for the four screenshots (?shot=start|play|
// scan|end). Each one poses the world in a fixed state and the main loop
// freezes updates while a shot is staged, so the same URL always renders
// the same frame. Nothing here runs during normal play.
import { dist } from './random.js';

const SHOTS = ['start', 'play', 'scan', 'end'];

export function isShotName(name) {
  return SHOTS.includes(name);
}

// Pose the world for a screenshot. The world has already been reset with
// the requested seed; this only moves the ship and fills in state.
export function stageShot(world, name) {
  const pyra = world.siteById('pyra');
  const kestrel = world.siteById('kestrel');
  const anomaly = world.siteById('anomaly');
  const glaciem = world.siteById('glaciem');
  const thalassa = world.siteById('thalassa');
  const belt = world.siteById('belt');

  if (name === 'start') {
    // Title screen over the home system: nothing to pose.
    return;
  }

  if (name === 'play') {
    world.state = 'playing';
    world.credits = 240;
    world.fuel = 69;
    world.timeLeft = 289;
    world.elapsed = 71;
    // Park the skiff close to Pyra, nose toward it, so the whole molten
    // world and the scan ring fit in frame.
    world.ship.x = pyra.x + 300;
    world.ship.y = pyra.y + 100;
    world.ship.vx = -40;
    world.ship.vy = -25;
    world.ship.angle = Math.atan2(pyra.y - world.ship.y, pyra.x - world.ship.x);
    pyra.scanned = true;
    world.scanning = { site: pyra, t: 0.7 };
    world._log('Launched from Haven Station.');
    world._log('Pyra scanned: Magma crystal, worth 215 cr.');
    world._log('Autopilot set — closing on Pyra.');
    return;
  }

  if (name === 'scan') {
    world.state = 'playing';
    world.credits = 1035;
    world.fuel = 54;
    world.timeLeft = 171;
    world.elapsed = 189;
    world.charted = 3;
    pyra.scanned = true;
    pyra.charted = true;
    glaciem.scanned = true;
    glaciem.charted = true;
    thalassa.scanned = true;
    thalassa.charted = true;
    world.depotRevealed = true;
    // Park the skiff beside the Kestrel mid-survey, relic banner up.
    world.ship.x = kestrel.x - 200;
    world.ship.y = kestrel.y - 100;
    world.ship.vx = 0;
    world.ship.vy = 0;
    world.ship.angle = Math.atan2(kestrel.y - world.ship.y, kestrel.x - world.ship.x);
    kestrel.scanned = true;
    world.surveying = { site: kestrel, t: 1.2 };
    world._banner(
      'DISCOVERED — Ancient relic',
      'The Kestrel triangulates The Anomaly. A void signal waits at the far rim.',
    );
    anomaly.revealed = true;
    world._log('Thalassa surveyed: +280 cr, +15 fuel salvaged.');
    world._log('Kestrel scanned: Ancient relic, worth 465 cr.');
    world._log('Kestrel data triangulates The Anomaly.');
    return;
  }

  if (name === 'end') {
    world.state = 'over';
    world.complete = true;
    world.overReason = 'complete';
    world.credits = 2340;
    world.fuel = 41;
    world.timeLeft = 0;
    world.elapsed = 312;
    world.charted = 6;
    for (const s of world.sites) {
      if (s.chartable) {
        s.scanned = true;
        s.charted = true;
      }
    }
    anomaly.revealed = true;
    world.depotRevealed = true;
    world.ship.x = anomaly.x + 420;
    world.ship.y = anomaly.y + 260;
    world.ship.angle = Math.atan2(anomaly.y - world.ship.y, anomaly.x - world.ship.x);
    world._log('The Anomaly surveyed: +600 cr, +15 fuel salvaged.');
    world._log('SURVEY COMPLETE — all 6 sites charted, +200 cr bonus.');
    return;
  }
}

// Sanity: every staged scene must be reachable by real play (ship placed
// within the ranges the game itself enforces).
export function checkShot(world, name) {
  if (name === 'play') {
    const pyra = world.siteById('pyra');
    return dist(world.ship.x, world.ship.y, pyra.x, pyra.y) - pyra.radius < 650;
  }
  if (name === 'scan') {
    const kestrel = world.siteById('kestrel');
    return dist(world.ship.x, world.ship.y, kestrel.x, kestrel.y) - kestrel.radius < 120;
  }
  return true;
}
