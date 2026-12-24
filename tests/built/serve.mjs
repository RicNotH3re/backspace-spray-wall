// Serves the built site under a sub-folder, the way GitHub Pages does, and a stand-in for Supabase next door.
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const [, , dir, sitePort, supabasePort] = process.argv;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' };
// After a POST to /newer it serves a newer version: a marked front page, and an offline worker that knows about it.
let newer = false;
createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/newer') { newer = true; res.end(); return; }
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.startsWith('/site/') ? join(dir, normalize(path.slice(5)).replace(/^(\.\.[/\\])+/, ''), path.endsWith('/') ? 'index.html' : '') : '';
  if (!file || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  if (newer && file.endsWith('index.html')) { res.end(readFileSync(file, 'utf8').replace('<head>', '<head><meta name="newer" />')); return; }
  if (newer && file.endsWith('sw.js')) { res.end(readFileSync(file, 'utf8').replace(/(\{url:"index\.html",revision:")[^"]*|(\{"?revision"?:")[^"]*("?,"?url"?:"index\.html")/, (_, a, b, c) => (a ? `${a}newer` : `${b}newer"${c.replace(/^"/, '')}`))); return; }
  createReadStream(file).pipe(res);
}).listen(Number(sitePort));

const WALL = '00000000-0000-4000-8000-000000000001', hold = (n) => `00000000-0000-4000-8000-0000000001${n}0`;
const square = (x, y) => [[x, y], [x + 60, y], [x + 60, y + 60], [x, y + 60]];
const ANSWERS = {
  wall_data: () => ({
    wall: { id: WALL, status: 'live', photo: `${WALL}/photo.jpg`, thumb: `${WALL}/thumb.jpg`, width: 800, height: 900, publishedAt: '2026-12-23T00:00:00Z', archivedAt: null },
    holds: [1, 2].map((n) => ({ id: hold(n), wallId: WALL, outline: square(300, n * 300), area: 3600, source: 'ai', createdBy: null })),
    climbs: [{ id: '00000000-0000-4000-8000-000000000009', wallId: WALL, setterId: 'o', name: 'Built Different', grade: 5, feet: 'follow', note: '', status: 'up', createdAt: '2026-12-23T00:00:00Z', holds: [{ holdId: hold(2), role: 'start' }, { holdId: hold(1), role: 'top' }] }],
    logs: [], votes: [], profiles: [{ id: 'o', name: 'Sam', doodle: 'frog', isOwner: true }],
  }),
  my_profile: (req) => (req.headers.authorization === 'Bearer jas-token' ? { id: 'j', name: 'jas', doodle: 'bat', isOwner: false } : null),
};
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64');
let asked = [];
createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  const open = { 'access-control-allow-origin': '*', 'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*', 'access-control-allow-methods': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, open); res.end(); return; }
  if (pathname === '/asked') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(asked)); asked = []; return; }
  if (pathname.startsWith('/storage/')) { res.writeHead(200, { ...open, 'content-type': 'image/jpeg' }); res.end(JPEG); return; }
  if (pathname.startsWith('/auth/')) { asked.push({ path: req.url }); res.writeHead(200, { 'content-type': 'text/html' }); res.end('google'); return; }
  let body = '';
  for await (const part of req) body += part;
  asked.push({ path: pathname, body: body && JSON.parse(body), key: req.headers.apikey });
  res.writeHead(200, { ...open, 'content-type': 'application/json' });
  res.end(JSON.stringify(ANSWERS[pathname.split('/').at(-1)]?.(req) ?? null));
}).listen(Number(supabasePort));
