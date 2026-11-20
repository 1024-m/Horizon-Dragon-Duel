import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Match } from './match.js';
import { route, sameOrigin, user } from './auth.js';
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const server = http.createServer(async (req, res) => {
  try { if (await route(req, res)) return; } catch { if (!res.headersSent) res.writeHead(400).end(); return; }
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  const file = path.normalize(path.join(DIST, p === '/' ? '/index.html' : p));
  if (!file.startsWith(DIST + path.sep)) { res.writeHead(403).end(); return; }
  try { const body = await readFile(file); res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }); res.end(body); }
  catch { res.writeHead(404).end('not found'); }
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
server.on('upgrade', (req, sock, head) => {
  sock.on('error', () => {});
  let ok = false; try { ok = new URL(req.url, 'http://x').pathname === '/ws'; } catch {}
  const u = ok && sameOrigin(req) && user(req);
  if (!u) { sock.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n'); return; }
  wss.handleUpgrade(req, sock, head, ws => wss.emit('connection', ws, u));
});
// Five duels. Side 0 is red, side 1 is blue.
const lobbies = Array(5).fill(null), clients = new Set();
const summary = () => ({ t: 'lobbies', l: lobbies.map(m => ({ red: m?.p[0]?.name || null, blue: m?.p[1]?.name || null, live: !!m && m.state !== 'wait' })) });
const announce = () => { const s = summary(); for (const c of clients) c.send(s); };
const part = c => { const m = c.match; c.match = null; if (m) { m.leave(c.side); announce(); } };
function sit(c, i, side) {
  if (!Number.isInteger(i) || i < 0 || i > 4 || (side !== 0 && side !== 1)) return;
  if (c.match && c.match.state !== 'wait') return c.send({ t: 'err', msg: 'Finish your duel first.' });
  for (const o of clients) if (o !== c && o.id === c.id && o.match) return c.send({ t: 'err', msg: 'You are already seated in another tab.' });
  if (lobbies[i]?.p[side]) { if (lobbies[i].p[side].c !== c) c.send({ t: 'err', msg: 'That side is taken.' }); return; }
  part(c); // moving seats
  const m = lobbies[i] ||= new Match(d => { const k = lobbies.indexOf(d); if (k >= 0) lobbies[k] = null; }, i);
  m.add(c, side); announce();
}
wss.on('connection', (ws, u) => {
  const c = { id: u.id, name: u.name, match: null, side: 0, send: m => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); } };
  clients.add(c); c.send({ t: 'me', name: c.name }); c.send(summary());
  ws.alive = true; ws.on('pong', () => { ws.alive = true; });
  let budget = 120, at = Date.now();
  ws.on('message', raw => {
    const now = Date.now(); budget = Math.min(120, budget + (now - at) * 0.08) - 1; at = now;
    if (budget < 0) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'i') c.match?.input(c.side, m);
    else if (m.t === 'again') c.match?.again(c.side);
    else if (m.t === 'leave') part(c);
    else if (m.t === 'sit') sit(c, m.lobby, m.side);
  });
  ws.on('close', () => { clients.delete(c); part(c); }); ws.on('error', () => {});
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 20000);
const port = process.env.PORT || 7860;
server.listen(port, '0.0.0.0', () => console.log('listening on', port));
