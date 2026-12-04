// Takes the four screenshots of the game (see shots.json): serves game/
// locally, opens each staged ?shot= scene in headless Chromium at
// 1280x800, and saves a JPEG into screenshots/. Run from the repo root:
//   node shots.mjs
// The shots are real renders of the game's own code — never edited or
// composited. Not part of the hand-in; main.ts only copies game/ and
// screenshots/.
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript' };

const SHOTS = [
  { name: '1-start', shot: 'start' },
  { name: '2-play', shot: 'play' },
  { name: '3-scan', shot: 'scan' },
  { name: '4-end', shot: 'end' },
];

const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const path = join(gameDir, url === '/' ? 'index.html' : url);
  if (!existsSync(path)) {
    res.writeHead(404);
    res.end();
    return;
  }
  const ext = Object.keys(MIME).find((e) => path.endsWith(e));
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  res.end(readFileSync(path));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});

mkdirSync(shotsDir, { recursive: true });
for (const s of SHOTS) {
  await page.goto(`http://127.0.0.1:${port}/index.html?seed=7&shot=${s.shot}`, {
    waitUntil: 'networkidle',
  });
  await page.waitForTimeout(900);
  const file = join(shotsDir, `${s.name}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 85 });
  console.log(`${s.name}.jpg written`);
}

await browser.close();
server.close();
if (errors.length) {
  console.error('shot errors:', errors.join(' | '));
  process.exit(1);
}
console.log('shots done');
