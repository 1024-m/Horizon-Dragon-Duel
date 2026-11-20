import test from 'node:test';
import assert from 'node:assert';
import { spawn as run } from 'node:child_process';
import WebSocket from 'ws';
import * as F from '../shared/flight.js';
async function client(port, name) {
  const r = await fetch(`http://localhost:${port}/login?as=${name}`, { redirect: 'manual' });
  const ws = new WebSocket(`ws://localhost:${port}/ws`, { headers: { cookie: r.headers.get('set-cookie').split(';')[0], origin: `http://localhost:${port}` } }), log = []; ws.on('message', d => log.push(JSON.parse(d)));
  const wait = async (f, ms = 9000) => { const end = Date.now() + ms; for (;;) { const m = log.find(f); if (m) return m; if (Date.now() > end) throw new Error('timeout ' + f); await new Promise(r => setTimeout(r, 20)); } };
  return { ws, log, wait, send: m => ws.send(JSON.stringify(m)), open: new Promise(r => ws.on('open', r)) };
}
const st = s => [s.x, s.y, s.z, s.yaw, s.pitch, s.roll, s.speed, s.yr, s.pr];
test('login, five lobbies, red v blue, anti-teleport, kill, rematch, flee', async t => {
  const proc = run('node', ['server/index.js'], { env: { ...process.env, PORT: 7987, DEV_LOGIN: '1', SPACE_HOST: '', SPACE_ID: '' } }); t.after(() => proc.kill());
  await new Promise(r => proc.stdout.once('data', r));
  for (const headers of [{ origin: 'http://localhost:7987' }, { origin: 'http://localhost:7987', cookie: 'hz=forged.sig' }]) {
    const x = new WebSocket('ws://localhost:7987/ws', { headers });
    assert.match(await new Promise(r => { x.on('error', e => r(e.message)); x.on('open', () => r('opened')); }), /401/);
  }
  const a = await client(7987, 'A'), b = await client(7987, 'B'), c = await client(7987, 'C'), a2 = await client(7987, 'A'); await Promise.all([a, b, c, a2].map(k => k.open));
  assert.equal((await a.wait(m => m.t === 'lobbies')).l.length, 5);
  a.send({ t: 'sit', lobby: 2, side: 0 }); await b.wait(m => m.t === 'lobbies' && m.l[2].red === 'A');
  b.send({ t: 'sit', lobby: 2, side: 0 }); await b.wait(m => m.t === 'err');
  a2.send({ t: 'sit', lobby: 2, side: 1 }); await a2.wait(m => m.t === 'err');
  c.send({ t: 'sit', lobby: 9, side: 0 }); c.send({ t: 'sit', lobby: 0, side: 1 }); await c.wait(m => m.t === 'lobbies' && m.l[0].blue === 'C');
  c.send({ t: 'sit', lobby: 4, side: 0 }); await c.wait(m => m.t === 'lobbies' && m.l[4].red === 'C' && !m.l[0].blue);
  b.send({ t: 'sit', lobby: 2, side: 1 });
  const s0 = await b.wait(m => m.t === 'start'); assert.deepEqual([s0.side, s0.red, s0.blue, s0.lobby], [1, 'A', 'B', 2]);
  assert.equal((await a.wait(m => m.t === 'start')).foe, 'B'); await b.wait(m => m.t === 'go');
  const sa = F.spawn(0), sb = F.spawn(1);
  a.send({ t: 'i', e: 1, f: 0, s: [1400, ...st(sa).slice(1)] }); await new Promise(r => setTimeout(r, 150));
  assert.ok(b.log.filter(m => m.t === 's').at(-1).f[0] < -1300);
  // the head cannot look past its cone
  b.send({ t: 'i', e: 1, f: 0, a: [9, 0], s: st(sb) }); const lk = await a.wait(m => m.t === 's' && m.fa?.[0] > 0); assert.ok(Math.abs(lk.fa[0] - F.LOOK_YAW) < 1e-9);
  b.send({ t: 'i', e: 1, f: 0, a: [0, 0], s: st(sb) });
  const iv = setInterval(() => {
    for (const s of [sa, sb]) F.stepFlight(s, { thr: 1, turn: 0, climb: 0 }, 1 / 30);
    if (sa.x > -50) { sa.speed = sb.speed = 44; sa.x = -50; sb.x = 50; }
    a.send({ t: 'i', e: 1, s: st(sa), f: sb.x - sa.x < 170 }); b.send({ t: 'i', e: 1, s: st(sb), f: 0 });
  }, 33); t.after(() => clearInterval(iv));
  assert.equal((await a.wait(m => m.t === 'end', 45000)).win, true); assert.equal((await b.wait(m => m.t === 'end')).win, false);
  assert.ok(!a.log.some(m => m.t === 'hit' && m.side === 0 && m.why === 'fire'), 'own fire never hurts its owner'); clearInterval(iv);
  a.log.length = 0; a.send({ t: 'again' }); await b.wait(m => m.t === 'again'); b.send({ t: 'again' }); await a.wait(m => m.t === 'start');
  b.ws.close(); assert.equal((await a.wait(m => m.t === 'end')).fled, true); await c.wait(m => m.t === 'lobbies' && m.l[2].live) && await new Promise(r => setTimeout(r, 100));
  const l = c.log.filter(m => m.t === 'lobbies').at(-1).l[2]; assert.deepEqual(l, { red: null, blue: null, live: false });
  for (const k of [a, c, a2]) k.ws.close();
});
