import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createSquareService } from './square-service.mjs';

const storage = resolve(process.env.HACHIMI_SQUARE_DATA || 'backend/runtime/square');
const handle = createSquareService({ storage, shared: true });
const host = process.env.HACHIMI_SQUARE_HOST || '127.0.0.1';
const port = Number(process.env.HACHIMI_SQUARE_PORT || 4176);
const assets = new Map([
  ['square.html', 'text/html; charset=utf-8'], ['styles.css', 'text/css'], ['square.css', 'text/css'],
  ['square.js', 'text/javascript'], ['square-client.mjs', 'text/javascript'], ['fonts/geist-latin.woff2', 'font/woff2'],
]);
createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (await handle(req, res, pathname)) return;
    const file = pathname === '/' || pathname === '/square' ? 'square.html' : pathname.slice(1);
    if (!assets.has(file) || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404).end(); return; }
    const bytes = await readFile(new URL(file, import.meta.url));
    res.writeHead(200, { 'Content-Type': assets.get(file), 'Content-Length': bytes.length, 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : bytes);
  } catch { if (res.headersSent) res.destroy(); else res.writeHead(500).end(); }
}).listen(port, host, () => console.log('Score registry: http://' + host + ':' + port));
