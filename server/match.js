import * as F from '../shared/flight.js';
const num = v => typeof v === 'number' && Number.isFinite(v);
export class Match {
  constructor(onEmpty, lobby = 0) { this.lobby = lobby; this.p = [null, null]; this.state = 'wait'; this.onEmpty = onEmpty; this.puffs = []; this.timer = null; this.epoch = 0; }
  add(c, side) { this.p[side] = { c, side, name: c.name }; c.match = this; c.side = side; if (this.p[0] && this.p[1]) this.begin(); }
  addBot() { this.p[1] = { c: null, side: 1, name: 'Cindermaw', bot: {} }; this.begin(); }
  send(i, m) { this.p[i]?.c?.send(m); }
  both(m) { this.send(0, m); this.send(1, m); }
  begin() {
    this.state = 'count'; this.puffs = []; this.clash = 0; this.epoch++;
    for (const q of this.p) Object.assign(q, { s: F.spawn(q.side), hp: F.HP, breath: F.BREATH, look: null, fire: false, want: false, lockout: false, again: false, acc: 0, crash: 0, at: 0 });
    for (let i = 0; i < 2; i++) this.send(i, { t: 'start', side: i, foe: this.p[1 - i].name, red: this.p[0].name, blue: this.p[1].name, lobby: this.lobby, in: 3, e: this.epoch });
    this.goAt = Date.now() + 3000;
    if (!this.timer) { this.last = Date.now(); this.timer = setInterval(() => this.tick(), 33); }
  }
  input(side, m) {
    const q = this.p[side], a = m.s;
    if (!q || this.state !== 'live' || m.e !== this.epoch || !Array.isArray(a) || a.length !== 9 || !a.every(num)) return;
    const now = Date.now();
    q.want = !!m.f;
    if (Array.isArray(m.a) && m.a.length === 2 && m.a.every(num)) q.look = F.clampLook(m.a[0], m.a[1]);
    if (Math.hypot(a[0] - q.s.x, a[1] - q.s.y, a[2] - q.s.z) > 190 * Math.min(2, (now - q.at) / 1000) + 45) return; // no teleports
    q.at = now;
    const s = q.s;
    [s.x, s.y, s.z, s.yaw, s.pitch, s.roll, s.speed, s.yr, s.pr] = a;
    s.speed = F.clamp(s.speed, 36, 168); s.pitch = F.clamp(s.pitch, -1.25, 1.25);
    if (m.c && now - q.crash > 1400) { q.crash = now; this.hurt(side, 14, 'crash'); }
  }
  hurt(side, dmg, why) { const q = this.p[side]; q.hp = Math.max(0, q.hp - dmg); this.both({ t: 'hit', side, why, hp: q.hp }); }
  tick() {
    const now = Date.now(), dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (this.state === 'count' && now >= this.goAt) { this.state = 'live'; for (const q of this.p) q.at = now; this.both({ t: 'go' }); }
    if (this.state !== 'live') return;
    for (const q of this.p) {
      const e = this.p[1 - q.side];
      if (q.bot) { const i = F.botInput(q.s, e.s, q.bot, dt); if (F.stepFlight(q.s, i, dt)) this.hurt(q.side, 8, 'crash'); q.want = i.fire; }
      if (q.breath > F.BREATH_MIN) q.lockout = false;
      q.fire = q.want && !q.lockout && q.breath > 0;
      if (q.fire) {
        q.breath = Math.max(0, q.breath - F.BREATH_DRAIN * dt); if (!q.breath) q.lockout = true;
        for (q.acc += dt * F.PUFF_RATE; q.acc >= 1; q.acc--) {
          const f = F.fwd(q.s), v = q.s.speed * F.INHERIT;
          this.puffs.push({ o: q.side, p: F.mouth(q.s), d: q.look ? F.lookDir(q.s, q.look) : F.aim(q.s, e.s).dir, v: f.map(k => k * v), t: 0 });
        }
      } else { q.acc = 0; q.breath = Math.min(F.BREATH, q.breath + F.BREATH_REGEN * dt); }
    }
    const dm = [0, 0], [A, B] = this.p;
    this.puffs = this.puffs.filter(b => {
      const e = this.p[1 - b.o].s;
      for (let k = 0; k < 3; k++) {
        b.t += dt / 3;
        const D = F.jetD(b.t), R = F.puffR(b.t) + F.BODY_R;
        if (Math.hypot(b.p[0] + b.v[0] * b.t + b.d[0] * D - e.x, b.p[1] + b.v[1] * b.t + b.d[1] * D - e.y, b.p[2] + b.v[2] * b.t + b.d[2] * D - e.z) < R) { dm[1 - b.o] += F.PUFF_DMG; return false; }
      }
      return b.t < F.PUFF_LIFE;
    });
    this.clash -= dt;
    if (this.clash <= 0 && Math.hypot(A.s.x - B.s.x, A.s.y - B.s.y, A.s.z - B.s.z) < 13) { this.clash = 2; this.hurt(0, 10, 'clash'); this.hurt(1, 10, 'clash'); }
    for (let i = 0; i < 2; i++) if (dm[i]) this.hurt(i, dm[i], 'fire');
    const pack = s => [s.x, s.y, s.z, s.yaw, s.pitch, s.roll, s.speed, s.yr, s.pr].map(v => Math.round(v * 1000) / 1000);
    for (let i = 0; i < 2; i++) { const me = this.p[i], fo = this.p[1 - i]; this.send(i, { t: 's', n: now, f: pack(fo.s), ff: +fo.fire, fa: fo.look, fh: fo.hp, h: me.hp, b: me.breath, mf: +me.fire }); }
    if (!A.hp || !B.hp) { const w = A.hp === B.hp ? -1 : A.hp > B.hp ? 0 : 1; this.state = 'over'; for (let i = 0; i < 2; i++) this.send(i, { t: 'end', win: w === i, draw: w < 0 }); }
  }
  again(side) {
    if (this.state !== 'over') return;
    this.p[side].again = true; const o = this.p[1 - side];
    if (o.bot || o.again) this.begin(); else this.send(1 - side, { t: 'again' });
  }
  leave(side) {
    const o = this.p[1 - side]; this.p[side] = null; clearInterval(this.timer);
    if (o?.c) { o.c.match = null; o.c.send(this.state === 'over' ? { t: 'gone' } : { t: 'end', win: true, fled: true }); }
    this.state = 'dead'; this.onEmpty(this);
  }
}
