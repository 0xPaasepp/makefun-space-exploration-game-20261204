// All drawing: the starfield and nebulae, the Veridia star, each site's own
// look, the skiff with its engine flame, scan rings and the survey beam,
// the HUD, the minimap, the title and debrief screens. Canvas 2D only, no
// images — every planet is painted from its own seeded shapes.
import { VIEW_W, VIEW_H, PALETTE, SCAN_RANGE } from './config.js';
import { mulberry32, range, clamp } from './random.js';

export class Renderer {
  constructor(canvas, seed) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.seed = seed;
    const rng = mulberry32(seed ^ 0x9e3779b9);
    this.stars = [];
    for (let layer = 0; layer < 3; layer++) {
      const count = [90, 60, 36][layer];
      for (let i = 0; i < count; i++) {
        this.stars.push({
          x: rng() * 4000 - 2000,
          y: rng() * 4000 - 2000,
          r: range(rng, 0.6, 1.4 + layer * 0.7),
          tw: range(rng, 0, Math.PI * 2),
          layer,
        });
      }
    }
    this.nebulae = [];
    const hues = [265, 210, 320, 190];
    for (let i = 0; i < 7; i++) {
      this.nebulae.push({
        x: range(rng, -3600, 3600),
        y: range(rng, -3000, 3000),
        r: range(rng, 500, 1100),
        hue: hues[i % hues.length],
        alpha: range(rng, 0.05, 0.11),
      });
    }
  }

  // World-to-screen: the camera sits on the ship, with a shake offset.
  _cam(world) {
    const sh = world.shake;
    const jx = sh > 0 ? (Math.random() - 0.5) * sh * 14 : 0;
    const jy = sh > 0 ? (Math.random() - 0.5) * sh * 14 : 0;
    return { x: world.ship.x - VIEW_W / 2 + jx, y: world.ship.y - VIEW_H / 2 + jy };
  }

  draw(world, now) {
    const ctx = this.ctx;
    const cam = this._cam(world);
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Nebulae, far parallax.
    for (const n of this.nebulae) {
      const sx = (n.x - cam.x * 0.25) % 4400;
      const sy = (n.y - cam.y * 0.25) % 3800;
      const px = sx < 0 ? sx + 4400 : sx;
      const py = sy < 0 ? sy + 3800 : sy;
      const g = ctx.createRadialGradient(px - 2200 + VIEW_W / 2, py - 1900 + VIEW_H / 2, 0, px - 2200 + VIEW_W / 2, py - 1900 + VIEW_H / 2, n.r);
      g.addColorStop(0, `hsla(${n.hue}, 80%, 60%, ${n.alpha})`);
      g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // Stars, three parallax depths.
    for (const s of this.stars) {
      const par = [0.3, 0.55, 0.85][s.layer];
      const wx = s.x * par + world.ship.x * (1 - par) * 0.4;
      const wy = s.y * par + world.ship.y * (1 - par) * 0.4;
      const sx = wx - cam.x;
      const sy = wy - cam.y;
      if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(now * 1.7 + s.tw);
      ctx.globalAlpha = tw;
      ctx.fillStyle = s.layer === 2 ? '#cfe4ff' : '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    this._drawStar(ctx, cam);
    for (const site of world.sites) {
      if (!site.revealed) continue;
      this._drawSite(ctx, cam, world, site, now);
    }
    this._drawParticles(ctx, cam, world);
    this._drawShip(ctx, cam, world, now);
    this._drawChannels(ctx, cam, world, now);
    this._drawHud(ctx, world);
    this._drawMinimap(ctx, world);
    if (world.banner) this._drawBanner(ctx, world);
    if (world.state === 'title') this._drawTitle(ctx, world, now);
    if (world.state === 'paused') this._drawPaused(ctx);
    if (world.state === 'over') this._drawDebrief(ctx, world);
  }

  _drawStar(ctx, cam) {
    // Veridia, the system's sun, far above Haven so it reads as a sun.
    const sx = -1400 - cam.x;
    const sy = -2600 - cam.y;
    if (sx < -400 || sx > VIEW_W + 400 || sy < -400 || sy > VIEW_H + 400) return;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 260);
    g.addColorStop(0, 'rgba(255, 236, 180, 0.95)');
    g.addColorStop(0.25, 'rgba(255, 190, 90, 0.45)');
    g.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, 260, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(sx, sy, 62, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawSite(ctx, cam, world, site, now) {
    const sx = site.x - cam.x;
    const sy = site.y - cam.y;
    const r = site.radius;
    if (sx < -r - 80 || sx > VIEW_W + r + 80 || sy < -r - 80 || sy > VIEW_H + r + 80) {
      // Off-screen sites still get a direction tick on the edge.
      return;
    }
    ctx.save();
    ctx.translate(sx, sy);

    if (site.kind === 'station') {
      // Haven: a ring station with spokes and a docking light.
      ctx.strokeStyle = '#9db8e8';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + now * 0.05;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
        ctx.lineTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62);
        ctx.stroke();
      }
      ctx.fillStyle = '#dfe9ff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7dff9e';
      ctx.beginPath();
      ctx.arc(0, -r * 0.62, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'molten') {
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#ffb347');
      g.addColorStop(0.55, '#e2481f');
      g.addColorStop(1, '#5c130a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-r * 0.2, -r * 0.1, r * 0.55, 0.4, 2.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.25, r * 0.3, r * 0.4, 2.6, 4.4);
      ctx.stroke();
    } else if (site.kind === 'ice') {
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#eaf7ff');
      g.addColorStop(0.6, '#8fc7e8');
      g.addColorStop(1, '#3d6f9e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.55, r * 0.7, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(61, 111, 158, 0.55)';
      for (const [cx, cy, cr] of [[-0.3, 0.25, 0.16], [0.35, -0.05, 0.12], [0.05, 0.5, 0.1]]) {
        ctx.beginPath();
        ctx.arc(cx * r, cy * r, cr * r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (site.kind === 'ocean') {
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#7cc7ff');
      g.addColorStop(0.55, '#1d6fd1');
      g.addColorStop(1, '#0a2f5e');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.arc(0, i * r * 0.32, r * 0.82, 0.3, Math.PI - 0.3);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.45, -r * 0.4, r * 0.2, r * 0.1, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'belt') {
      // A dusty field: faint disc plus the rocks the world placed.
      ctx.fillStyle = 'rgba(201, 168, 106, 0.07)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(201, 168, 106, 0.45)';
      ctx.setLineDash([8, 10]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const rock of world.rocks) {
        const rx = rock.x - site.x;
        const ry = rock.y - site.y;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rock.rot + now * rock.spin * 0.1);
        ctx.fillStyle = '#8a7a5c';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const rr = rock.radius * (0.75 + ((i * 37) % 10) / 28);
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (site.kind === 'derelict') {
      // A broken hull: a dark spine, a torn ring, blinking amber light.
      ctx.strokeStyle = '#6f5a8e';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, r * 0.2);
      ctx.lineTo(r * 0.7, -r * 0.3);
      ctx.stroke();
      ctx.strokeStyle = '#4a3d66';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, 0.6, 4.4);
      ctx.stroke();
      const blink = Math.sin(now * 3) > 0;
      ctx.fillStyle = blink ? '#ffb454' : '#7a5a28';
      ctx.beginPath();
      ctx.arc(-r * 0.5, -r * 0.05, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (site.kind === 'anomaly') {
      // A void ring that breathes: swirling arcs and a dark heart.
      ctx.strokeStyle = '#ff5df2';
      ctx.lineWidth = 5;
      for (let i = 0; i < 3; i++) {
        const a0 = now * (0.6 + i * 0.25) + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.5 + i * 0.22), a0, a0 + Math.PI * 1.1);
        ctx.stroke();
      }
      ctx.fillStyle = '#0a0616';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }

    // Terminator shadow gives every round body depth.
    ctx.fillStyle = 'rgba(3, 5, 12, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI * 0.15, Math.PI * 0.85);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();

    // Ring + label for chartable sites. The label goes below the site when
    // the site sits near the top of the screen, so it never hides under
    // the HUD panel.
    const labelBelow = sy - r - 24 < 140;
    const ly = labelBelow ? r + 30 : -r - 24;
    const subY = labelBelow ? ly + 18 : -r - 6;
    if (site.chartable) {
      ctx.strokeStyle = site.charted ? PALETTE.green : site.scanned ? PALETTE.cyan : 'rgba(223, 233, 255, 0.5)';
      ctx.lineWidth = site.charted ? 3 : 1.5;
      ctx.setLineDash(site.charted ? [] : [6, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const label = site.charted ? `✓ ${site.name}` : site.scanned ? `${site.name} — ${site.resource}` : site.name;
      ctx.fillText(label, 0, ly);
      if (site.scanned && !site.charted) {
        ctx.fillStyle = PALETTE.gold;
        ctx.font = '13px system-ui, sans-serif';
        ctx.fillText(`${site.value} cr — press F in close to survey`, 0, subY);
      }
    } else {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(site.name, 0, ly);
    }
    ctx.restore();
  }

  _drawParticles(ctx, cam, world) {
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawShip(ctx, cam, world, now) {
    const s = world.ship;
    const sx = s.x - cam.x;
    const sy = s.y - cam.y;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(s.angle);
    if (s.thrusting) {
      const flick = 26 + Math.sin(now * 40) * 8;
      const g = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
      g.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
      g.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-14, -6);
      ctx.lineTo(-14 - flick, 0);
      ctx.lineTo(-14, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#e8f1ff';
    ctx.strokeStyle = '#2a3f66';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#6ee7ff';
    ctx.beginPath();
    ctx.arc(4, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Waypoint marker.
    if (world.waypoint) {
      const wx = world.waypoint.x - cam.x;
      const wy = world.waypoint.y - cam.y;
      ctx.strokeStyle = PALETTE.cyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx, wy, 10 + Math.sin(now * 4) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wx - 16, wy);
      ctx.lineTo(wx + 16, wy);
      ctx.moveTo(wx, wy - 16);
      ctx.lineTo(wx, wy + 16);
      ctx.stroke();
    }
  }

  _drawChannels(ctx, cam, world, now) {
    const ship = world.ship;
    const sx = ship.x - cam.x;
    const sy = ship.y - cam.y;
    if (world.scanning) {
      const { site, t } = world.scanning;
      const prog = clamp(t / 1.5, 0, 1);
      const px = site.x - cam.x;
      const py = site.y - cam.y;
      ctx.strokeStyle = PALETTE.cyan;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, py, site.radius + 20 + prog * 60, 0, Math.PI * 2);
      ctx.globalAlpha = 1 - prog;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(px, py, site.radius + 8, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.cyan;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SCANNING…', px, py - site.radius - 44);
    }
    if (world.surveying) {
      const { site, t } = world.surveying;
      const prog = clamp(t / 2.5, 0, 1);
      const px = site.x - cam.x;
      const py = site.y - cam.y;
      ctx.strokeStyle = 'rgba(125, 255, 158, 0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.fillStyle = PALETTE.green;
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`SURVEYING ${Math.round(prog * 100)}%`, (sx + px) / 2, (sy + py) / 2 - 14);
    }
  }

  _panel(ctx, x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  _bar(ctx, x, y, w, h, frac, color) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  }

  _drawHud(ctx, world) {
    const mm = Math.floor(world.timeLeft / 60);
    const ss = Math.floor(world.timeLeft % 60).toString().padStart(2, '0');
    this._panel(ctx, 12, 12, 268, 118);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${world.credits} cr`, 26, 40);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText(`FLARE ${mm}:${ss}`, 26, 62);
    ctx.fillText(`SITES ${world.sitesCharted}`, 150, 62);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('FUEL', 26, 86);
    this._bar(ctx, 70, 76, 130, 10, world.fuel / 100, world.fuel < 20 ? PALETTE.red : PALETTE.amber);
    ctx.fillText('HULL', 26, 108);
    this._bar(ctx, 70, 98, 130, 10, world.hull / 100, world.hull < 30 ? PALETTE.red : PALETTE.green);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '12px system-ui, sans-serif';
    const obj = world.complete
      ? 'Survey complete.'
      : 'Objective: scan (E) then survey (F) 6 sites.';
    ctx.fillText(obj, 26, 126 - 4);

    // Survey log, bottom-left.
    const entries = world.log.slice(-5);
    const lh = 20;
    const logH = 24 + entries.length * lh;
    this._panel(ctx, 12, VIEW_H - 12 - logH, 420, logH);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillText('SURVEY LOG', 26, VIEW_H - 12 - logH + 17);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    entries.forEach((e, i) => {
      const t = `${Math.floor(e.t / 60)}:${Math.floor(e.t % 60).toString().padStart(2, '0')}`;
      ctx.fillText(`${t}  ${e.text}`, 26, VIEW_H - 12 - logH + 38 + i * lh);
    });

    // Controls hint, bottom-right.
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD thrust · SPACE brake · E scan · F survey · click autopilot · P pause · R restart · M mute', VIEW_W - 14, VIEW_H - 14);
    ctx.textAlign = 'left';
  }

  _drawMinimap(ctx, world) {
    const mw = 190;
    const mh = 150;
    const mx = VIEW_W - mw - 12;
    const my = 12;
    this._panel(ctx, mx, my, mw, mh);
    const scale = (v) => v / 8000; // world spans roughly -4000..4000
    const px = (x) => mx + mw / 2 + scale(x) * mw;
    const py = (y) => my + mh / 2 + scale(y) * mh;
    for (const site of world.sites) {
      if (!site.revealed) continue;
      ctx.fillStyle = site.charted ? PALETTE.green : site.scanned ? PALETTE.cyan : site.color;
      ctx.beginPath();
      ctx.arc(px(site.x), py(site.y), site.id === 'haven' ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (world.waypoint) {
      ctx.strokeStyle = PALETTE.cyan;
      ctx.beginPath();
      ctx.arc(px(world.waypoint.x), py(world.waypoint.y), 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px(world.ship.x), py(world.ship.y), 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(px(world.ship.x), py(world.ship.y), 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  _drawBanner(ctx, world) {
    const b = world.banner;
    const alpha = clamp(b.t / 0.6, 0, 1);
    ctx.globalAlpha = alpha;
    const w = 560;
    const x = (VIEW_W - w) / 2;
    const y = 96;
    this._panel(ctx, x, y, w, 74);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.title, VIEW_W / 2, y + 30);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(b.sub, VIEW_W / 2, y + 54);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }

  _drawTitle(ctx, world, now) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STARLIGHT SURVEY', VIEW_W / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Chart the Veridia system before the flare window closes.', VIEW_W / 2, 292);
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText('Fly to a planet, press E to scan it, press F to survey it.', VIEW_W / 2, 330);
    ctx.fillText('Fuel burns when you thrust — dock at Haven Station to refuel.', VIEW_W / 2, 354);
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = 'bold 22px system-ui, sans-serif';
    const pulse = 0.6 + 0.4 * Math.sin(now * 2.5);
    ctx.globalAlpha = pulse;
    ctx.fillText('Press SPACE to launch', VIEW_W / 2, 430);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  _drawPaused(ctx) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 34);
    ctx.textAlign = 'left';
  }

  _drawDebrief(ctx, world) {
    ctx.fillStyle = 'rgba(3, 6, 14, 0.66)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const done = world.complete;
    ctx.fillStyle = done ? PALETTE.gold : PALETTE.text;
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(done ? 'SURVEY COMPLETE' : 'TIME UP', VIEW_W / 2, 280);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(
      done
        ? `All 6 sites charted — ${world.credits} cr`
        : `Time up — ${world.credits} cr · ${world.charted}/6 sites charted`,
      VIEW_W / 2,
      330,
    );
    if (world.overReason === 'hull') {
      ctx.fillText('Hull breached — the skiff limped home.', VIEW_W / 2, 330);
    }
    ctx.fillStyle = PALETTE.dim;
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText(`Best run this session: ${world.credits} cr`, VIEW_W / 2, 372);
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press R to fly again', VIEW_W / 2, 430);
    ctx.textAlign = 'left';
  }
}
