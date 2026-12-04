// Dev server: serves game/ on http://localhost:8080 so the game can be
// played in a desktop browser while building. Not part of the hand-in;
// main.ts only copies game/ and screenshots/.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const gameDir = join(here, 'game');
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const path = join(gameDir, url === '/' ? 'index.html' : url);
  if (!existsSync(path) || !path.startsWith(gameDir)) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  const ext = Object.keys(MIME).find((e) => path.endsWith(e));
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  res.end(readFileSync(path));
});

server.listen(8080, '127.0.0.1', () => {
  console.log('STARLIGHT SURVEY at http://localhost:8080');
});
