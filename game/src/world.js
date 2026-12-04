// The rules and the state of a run: the ship, the sites, fuel and hull, the
// mission clock, scan and survey channels, the survey log, particles and the
// discovery banner. Rendering reads this object; it never mutates it. The
// object is also exposed as window.__world so a play test can drive it.
import {
  MISSION_SECONDS, COMPLETE_BONUS, FUEL_MAX, FUEL_BURN, FUEL_SALVAGE,
  HULL_MAX, ASTEROID_HIT, THRUST, MAX_SPEED, DRAG, BRAKE, SCAN_RANGE,
  SCAN_SECONDS, SURVEY_RANGE, SURVEY_SECONDS, REFUEL_RATE, SITES, SITE_COUNT,
} from './config.js';
import { mulberry32, clamp, dist, angleTo, angleDiff, range } from './random.js';

export class World {
  constructor(seed, clockSeconds) {
    this.seed = seed;
    this.clockSeconds = clockSeconds || MISSION_SECONDS;
    this.reset();
  }

  reset() {
    const rng = mulberry32(this.seed);
    this.state = 'title'; // title | playing | paused | over
    this.credits = 0;
    this.fuel = FUEL_MAX;
    this.hull = HULL_MAX;
    this.timeLeft = this.clockSeconds;
    this.elapsed = 0;
    this.complete = false;
    this.overReason = '';
    this.charted = 0;
    this.depotRevealed = false;
    this.waypoint = null;
    this.scanning = null; // { site, t }
    this.surveying = null; // { site, t }
    this.banner = null; // { title, sub, t }
    this.shake = 0;
    this.particles = [];
    this.log = [];
    this.lowFuelWarned = false;
    this.warned60 = false;
    this.warned30 = false;
    this.hitCooldown = 0;
    this.ship = { x: 0, y: 190, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false };
    this.sites = SITES.map((s) => ({
      ...s,
      scanned: false,
      charted: false,
      revealed: !s.hidden,
    }));
    // Asteroid rocks inside the Belt, placed once per seed.
    this.rocks = [];
    const belt = this.siteById('belt');
    for (let i = 0; i < 16; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng()) * (belt.radius - 30);
      this.rocks.push({
        x: belt.x + Math.cos(a) * r,
        y: belt.y + Math.sin(a) * r,
        radius: range(rng, 10, 26),
        spin: range(rng, -0.6, 0.6),
        rot: rng() * Math.PI * 2,
      });
    }
    this._log('STARLIGHT SURVEY — chart 6 sites before the flare window closes.');
  }

  siteById(id) {
    return this.sites.find((s) => s.id === id);
  }

  get chartedCount() {
    return this.charted;
  }

  get sitesCharted() {
    return `${this.charted}/${SITE_COUNT}`;
  }

  _log(text) {
    this.log.push({ t: this.elapsed, text });
    if (this.log.length > 40) this.log.shift();
  }

  _banner(title, sub) {
    this.banner = { title, sub, t: 3.2 };
  }

  _nearestSite(predicate, maxEdgeDist) {
    let best = null;
    let bestD = Infinity;
    for (const s of this.sites) {
      if (!s.revealed || !predicate(s)) continue;
      const d = dist(this.ship.x, this.ship.y, s.x, s.y) - s.radius;
      if (d < maxEdgeDist && d < bestD) {
        best = s;
        bestD = d;
      }
    }
    return best;
  }

  _startScan(audio) {
    const site = this._nearestSite((s) => s.chartable && !s.scanned, SCAN_RANGE);
    if (!site) return;
    this.scanning = { site, t: 0 };
    audio.scanTick();
  }

  _finishScan(audio) {
    const site = this.scanning.site;
    this.scanning = null;
    site.scanned = true;
    this._log(`${site.name} scanned: ${site.resource}, worth ${site.value} cr.`);
    audio.scanDone();
  }

  _startSurvey(audio) {
    const site = this._nearestSite(
      (s) => s.chartable && s.scanned && !s.charted,
      SURVEY_RANGE,
    );
    if (!site) return;
    this.surveying = { site, t: 0 };
    audio.surveyTick();
  }

  _finishSurvey(audio) {
    const site = this.surveying.site;
    this.surveying = null;
    site.charted = true;
    this.charted += 1;
    this.credits += site.value;
    this.fuel = clamp(this.fuel + FUEL_SALVAGE, 0, FUEL_MAX);
    this._log(`${site.name} surveyed: +${site.value} cr, +${FUEL_SALVAGE} fuel salvaged.`);
    audio.surveyDone();
    if (site.id === 'kestrel') {
      const anomaly = this.siteById('anomaly');
      anomaly.revealed = true;
      this._banner('DISCOVERED — Ancient relic', 'The Kestrel triangulates The Anomaly. A void signal waits at the far rim.');
      this._log('Kestrel data triangulates The Anomaly — a new site on the far rim.');
      audio.discovery();
    } else if (site.id === 'thalassa') {
      this.depotRevealed = true;
      this._banner('DISCOVERED — Abyssal pearl', 'Thalassa charts a fuel depot hidden in the Shattered Belt.');
      this._log('Thalassa survey reveals a fuel depot in the Shattered Belt.');
      audio.discovery();
    } else if (site.id === 'anomaly') {
      this._banner('DISCOVERED — Void signal', 'The Anomaly hums back. Whatever it is, it knows we are here.');
      audio.discovery();
    }
    if (this.charted >= SITE_COUNT) {
      this.credits += COMPLETE_BONUS;
      this.complete = true;
      this.state = 'over';
      this.overReason = 'complete';
      this._log(`SURVEY COMPLETE — all 6 sites charted, +${COMPLETE_BONUS} cr bonus.`);
      audio.complete();
    }
  }

  _endRun(reason, audio) {
    if (this.state === 'over') return;
    this.state = 'over';
    this.overReason = reason;
    if (reason === 'time') this._log(`Time up — the flare window closed at ${this.credits} cr.`);
    if (reason === 'hull') this._log('Hull breached — the skiff is coming home on fumes and prayers.');
    if (reason === 'time' || reason === 'hull') audio.alarm();
  }

  update(dt, input, audio) {
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.2);
    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    this._updateParticles(dt);

    if (this.state === 'title') {
      if (input.wasPressed('Space') || input.wasPressed('Enter')) {
        this.state = 'playing';
        this._log('Launched from Haven Station.');
        audio.launch();
      }
      return;
    }

    if (this.state === 'over') {
      if (input.wasPressed('KeyR')) {
        this.reset();
        this.state = 'playing';
        this._log('Launched from Haven Station.');
      }
      return;
    }

    if (input.wasPressed('KeyP')) {
      this.state = this.state === 'paused' ? 'playing' : 'paused';
      audio.click();
      return;
    }
    if (this.state === 'paused') return;
    if (input.wasPressed('KeyR')) {
      this.reset();
      this.state = 'playing';
      this._log('Launched from Haven Station.');
      return;
    }
    if (input.wasPressed('KeyM')) {
      const muted = audio.toggleMute();
      this._log(muted ? 'Audio muted.' : 'Audio on.');
      return;
    }

    // Mission clock runs only while playing.
    this.elapsed += dt;
    this.timeLeft -= dt;
    if (!this.warned60 && this.timeLeft <= 60) {
      this.warned60 = true;
      this._log('Flare window: 60 seconds left.');
      audio.alarm();
    }
    if (!this.warned30 && this.timeLeft <= 30) {
      this.warned30 = true;
      this._log('Flare window: 30 seconds left. Head for a site or home.');
      audio.alarm();
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this._endRun('time', audio);
      return;
    }

    const ship = this.ship;
    const tv = input.thrustVector();
    const manual = tv.x !== 0 || tv.y !== 0;

    if (manual) this.waypoint = null; // hands on the stick cancels autopilot

    if (this.surveying) {
      // The survey beam anchors the skiff while the channel runs.
      ship.vx *= Math.pow(0.02, dt);
      ship.vy *= Math.pow(0.02, dt);
      this.surveying.t += dt;
      if (this.surveying.t >= SURVEY_SECONDS) this._finishSurvey(audio);
    } else if (this.scanning) {
      this.scanning.t += dt;
      if (this.scanning.t >= SCAN_SECONDS) this._finishScan(audio);
    }

    if (!this.surveying) {
      if (manual && this.fuel > 0) {
        ship.vx += tv.x * THRUST * dt;
        ship.vy += tv.y * THRUST * dt;
        this.fuel = Math.max(0, this.fuel - FUEL_BURN * dt);
        ship.thrusting = true;
        audio.startThrust();
        this._spawnExhaust();
        if (!this.lowFuelWarned && this.fuel < 20) {
          this.lowFuelWarned = true;
          this._log('Fuel low — dock at Haven Station or the Belt depot.');
          audio.alarm();
        }
      } else {
        ship.thrusting = false;
        audio.stopThrust();
      }

      if (input.held('Space')) {
        ship.vx *= Math.pow(1 / BRAKE, dt * 2);
        ship.vy *= Math.pow(1 / BRAKE, dt * 2);
      } else {
        const keep = Math.pow(DRAG, dt);
        ship.vx *= keep;
        ship.vy *= keep;
      }

      if (this.waypoint && !manual) {
        const d = dist(ship.x, ship.y, this.waypoint.x, this.waypoint.y);
        if (d < 60) {
          this.waypoint = null;
        } else {
          const a = angleTo(ship.x, ship.y, this.waypoint.x, this.waypoint.y);
          const speed = Math.hypot(ship.vx, ship.vy);
          const want = Math.min(MAX_SPEED * 0.7, d * 1.2);
          const ax = Math.cos(a) * THRUST * 0.7 * dt;
          const ay = Math.sin(a) * THRUST * 0.7 * dt;
          if (speed < want || angleDiff(Math.atan2(ship.vy, ship.vx), a) > 1.2) {
            ship.vx += ax;
            ship.vy += ay;
            if (this.fuel > 0) this.fuel = Math.max(0, this.fuel - FUEL_BURN * 0.6 * dt);
          }
        }
      }

      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > MAX_SPEED) {
        ship.vx = (ship.vx / speed) * MAX_SPEED;
        ship.vy = (ship.vy / speed) * MAX_SPEED;
      }
      if (speed > 20) ship.angle = Math.atan2(ship.vy, ship.vx);
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
    }

    // Scan / survey triggers.
    if (!this.scanning && !this.surveying && input.wasPressed('KeyE')) this._startScan(audio);
    if (!this.scanning && !this.surveying && input.wasPressed('KeyF')) this._startSurvey(audio);

    // Docking: Haven always refuels; the Belt depot refuels once Thalassa
    // has revealed it. Docking needs a slow approach.
    const speedNow = Math.hypot(ship.vx, ship.vy);
    const haven = this.siteById('haven');
    const belt = this.siteById('belt');
    const docked =
      (dist(ship.x, ship.y, haven.x, haven.y) < haven.radius + 40 && speedNow < 80) ||
      (this.depotRevealed &&
        dist(ship.x, ship.y, belt.x, belt.y) < belt.radius + 40 &&
        speedNow < 80);
    if (docked && this.fuel < FUEL_MAX) {
      if (!this._wasDocked) this._log('Docked — refuelling.');
      this.fuel = clamp(this.fuel + REFUEL_RATE * dt, 0, FUEL_MAX);
      if (Math.random() < dt * 2) audio.refuel();
    }
    this._wasDocked = docked;

    // Asteroid hazard inside the Belt.
    if (this.hitCooldown <= 0) {
      const inBelt = dist(ship.x, ship.y, belt.x, belt.y) < belt.radius + 60;
      if (inBelt) {
        for (const rock of this.rocks) {
          if (dist(ship.x, ship.y, rock.x, rock.y) < rock.radius + 16) {
            this.hull = Math.max(0, this.hull - ASTEROID_HIT);
            this.hitCooldown = 1.0;
            this.shake = 1;
            const a = angleTo(rock.x, rock.y, ship.x, ship.y);
            ship.vx += Math.cos(a) * 260;
            ship.vy += Math.sin(a) * 260;
            this._log(`Hull hit in the Belt — ${this.hull} hull left.`);
            audio.hit();
            if (this.hull <= 0) this._endRun('hull', audio);
            break;
          }
        }
      }
    }
  }

  _spawnExhaust() {
    const ship = this.ship;
    const back = ship.angle + Math.PI;
    for (let i = 0; i < 2; i++) {
      this.particles.push({
        x: ship.x + Math.cos(back) * 18 + (Math.random() - 0.5) * 8,
        y: ship.y + Math.sin(back) * 18 + (Math.random() - 0.5) * 8,
        vx: Math.cos(back) * 120 + (Math.random() - 0.5) * 60,
        vy: Math.sin(back) * 120 + (Math.random() - 0.5) * 60,
        life: 0.45,
        max: 0.45,
        size: 3 + Math.random() * 3,
        color: Math.random() < 0.5 ? '#ffb454' : '#6ee7ff',
      });
    }
    if (this.particles.length > 240) this.particles.splice(0, this.particles.length - 240);
  }

  _updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }
}
