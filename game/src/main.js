// Boot, fixed-step loop, screens and shot mode. The page reads ?seed=,
// ?clock= (mission seconds, for tests) and ?shot=start|play|scan|end
// (a frozen staged frame for screenshots). The world is exposed as
// window.__world and the status line as #status for play tests.
import { VIEW_W, VIEW_H } from './config.js';
import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { AudioBank } from './audio.js';
import { stageShot, isShotName, checkShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') || '', 10) || Math.floor(Math.random() * 1e9);
const clock = Number.parseInt(params.get('clock') || '', 10) || undefined;
const shot = params.get('shot') || '';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const statusEl = document.getElementById('status');

const world = new World(seed, clock);
const renderer = new Renderer(canvas, seed);
const audio = new AudioBank();

const input = new Input(canvas, (clientX, clientY) => {
  const rect = canvas.getBoundingClientRect();
  return {
    x: clientX - rect.left + world.ship.x - VIEW_W / 2,
    y: clientY - rect.top + world.ship.y - VIEW_H / 2,
  };
});
input.onWaypoint = (pos) => {
  if (world.state === 'playing' && !world.surveying) world.waypoint = pos;
};
input.onAnyKey = () => audio.unlock();

window.__world = world;

const shotMode = isShotName(shot);
if (shotMode) {
  stageShot(world, shot);
  if (!checkShot(world, shot)) {
    console.error(`shot ${shot} staged out of range`);
  }
}

function statusText() {
  if (world.state === 'title') return 'STARLIGHT SURVEY — press SPACE to launch';
  if (world.state === 'paused') return 'Paused — press P to resume';
  if (world.state === 'over') {
    return world.complete
      ? `Survey complete — ${world.credits} cr · press R to fly again`
      : `Time up — ${world.credits} cr · ${world.charted}/6 sites · press R to fly again`;
  }
  const mm = Math.floor(world.timeLeft / 60);
  const ss = Math.floor(world.timeLeft % 60).toString().padStart(2, '0');
  return `Playing — ${world.credits} cr · ${world.charted}/6 sites · fuel ${Math.round(world.fuel)} · flare ${mm}:${ss}`;
}

const STEP = 1 / 60;
let last = performance.now();
let acc = 0;

function frame(nowMs) {
  const now = nowMs / 1000;
  if (shotMode) {
    // Frozen frame: same render every time for this seed and shot.
    renderer.draw(world, 1.0);
    statusEl.textContent = statusText();
    return;
  }
  const dtMs = Math.min(250, nowMs - last);
  last = nowMs;
  acc += dtMs / 1000;
  let steps = 0;
  while (acc >= STEP && steps < 5) {
    world.update(STEP, input, audio);
    input.consume();
    acc -= STEP;
    steps += 1;
  }
  if (steps === 5) acc = 0;
  renderer.draw(world, now);
  statusEl.textContent = statusText();
  requestAnimationFrame(frame);
}

renderer.draw(world, 1.0);
statusEl.textContent = statusText();
requestAnimationFrame(frame);
