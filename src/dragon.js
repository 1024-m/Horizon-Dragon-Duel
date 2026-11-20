import * as THREE from 'three';
import { U } from './world.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, clamp = THREE.MathUtils.clamp;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// spine: z, y, half width, half height (nose at -z)
const SP = [[21, .3, .05, .05], [18, .05, .2, .23], [14, -.1, .42, .48], [10, 0, .72, .82], [6.5, .1, 1.1, 1.28], [3, 0, 1.45, 1.55], [0, -.1, 1.65, 1.9], [-3, .1, 1.8, 2.05], [-5, .4, 1.3, 1.5], [-7, .95, .95, 1.12], [-9, 1.75, .8, .95], [-11, 2.5, .74, .84], [-12.8, 2.95, .72, .8], [-13.5, 3.1, .98, .86], [-14.3, 3.12, .95, .78], [-15.3, 2.92, .66, .52], [-16.4, 2.78, .52, .4], [-17.2, 2.74, .5, .38], [-17.8, 2.6, .22, .18]];
const BZ = [0, 3, 6.5, 9, 11.5, 14, 16.5, 18.5, -3, -5, -7, -9, -11, -13.1];
const curve = new THREE.CatmullRomCurve3(SP.map(p => V(0, p[1], p[0])), false, 'centripetal');
function at(z) { let i = 0; while (i < SP.length - 2 && SP[i + 1][0] > z) i++; const t = clamp((SP[i][0] - z) / (SP[i][0] - SP[i + 1][0]), 0, 1), s = t * t * (3 - 2 * t); return SP[i].map((v, k) => k ? lerp(v, SP[i + 1][k], s) : z); }
let TEX;
function scales() {
  if (TEX) return TEX; const N = 512, h = new Float32Array(N * N), nd = new Uint8Array(N * N * 4), rd = new Uint8Array(N * N * 4), C = 8, rows = 8;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let best = -1; for (let r = -1; r <= 1; r++) { const fy = y / N * rows, row = Math.floor(fy) + r, off = (row & 1) * .5, fx = x / N * C - off, col = Math.round(fx), dx = fx - col, dy = fy - row; const q = Math.hypot(dx / .62, (dy - .5) / 1.15); if (q < 1) { const v = Math.sqrt(1 - q * q) * .5 + (1 - dy) * .55 - Math.max(0, .12 - Math.abs(dx)) * -.6; best = Math.max(best, v); } }
    h[y * N + x] = Math.max(0, best);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const g = (a, b) => h[((b + N) % N) * N + (a + N) % N], dx = (g(x - 1, y) - g(x + 1, y)) * 7, dy = (g(x, y - 1) - g(x, y + 1)) * 7, l = Math.hypot(dx, dy, 1), k = (y * N + x) * 4;
    nd.set([(dx / l * .5 + .5) * 255, (dy / l * .5 + .5) * 255, (1 / l * .5 + .5) * 255, 255], k); const c = clamp(h[y * N + x] * 1.1, 0, 1); rd.set([255, (1 - c * .45) * 255, 0, 255], k); rd[k] = (.35 + .65 * c) * 255;
  }
  const mk = d => { const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return TEX = { n: mk(nd), r: mk(rd) };
}
class B {
  constructor() { this.p = []; this.uv = []; this.c = []; this.si = []; this.sw = []; this.ix = []; }
  v(p, uv, c, w) { this.p.push(p.x, p.y, p.z); this.uv.push(...uv); this.c.push(c.r, c.g, c.b); const mg = {}; for (const [b, q] of w) if (q > 0) mg[b] = (mg[b] || 0) + q; const e = Object.entries(mg).map(([b, q]) => [+b, q]).sort((x, y) => y[1] - x[1]).slice(0, 4); while (e.length < 4) e.push([0, 0]); const s = e.reduce((a, b) => a + b[1], 0) || 1; this.si.push(...e.map(q => q[0])); this.sw.push(...e.map(q => q[1] / s)); return this.p.length / 3 - 1; }
  tube(pts, rad, seg, wf, cf, ru = 2, rv = .5, shape) {
    const base = this.p.length / 3, n = pts.length, flip = []; let L = 0;
    for (let i = 0; i < n; i++) {
      const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), up = Math.abs(t.y) > .92 ? V(0, 0, 1) : V(0, 1, 0), s = V(0, 0, 0).crossVectors(up, t).normalize(), m = V(0, 0, 0).crossVectors(t, s); if (i) L += pts[i].distanceTo(pts[i - 1]);
      for (let j = 0; j <= seg; j++) { const a = j / seg * Math.PI * 2 - Math.PI / 2; let cx = Math.cos(a), cy = Math.sin(a); if (shape) [cx, cy] = shape(cx, cy, i / (n - 1), pts[i].z); const p = pts[i].clone().addScaledVector(s, cx * rad[i][0]).addScaledVector(m, cy * rad[i][1]); this.v(p, [j / seg * ru, L * rv], cf(p, Math.sin(a), i / (n - 1)), wf(p, i / (n - 1))); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + seg + 1; this.ix.push(a, a + 1, b, b, a + 1, b + 1); }
    (this.seams = this.seams || []).push([base, n, seg]);
  }
  grid(A, Bq, nu, nv, f) { const base = this.p.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) f(i / nu, j / nv); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + nv + 1; this.ix.push(a, b, a + 1, b, b + 1, a + 1); } }
  geo() {
    const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.p, 3); f('uv', this.uv, 2); f('color', this.c, 3); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); f('skinWeight', this.sw, 4); g.setIndex(this.ix); g.computeVertexNormals();
    const N = g.attributes.normal; for (const [b, n, s] of this.seams || []) for (let i = 0; i < n; i++) { const p = b + i * (s + 1), q = p + s, m = V(N.getX(p) + N.getX(q), N.getY(p) + N.getY(q), N.getZ(p) + N.getZ(q)).normalize(); N.setXYZ(p, m.x, m.y, m.z); N.setXYZ(q, m.x, m.y, m.z); } return g;
  }
}
const PAL = [{ back: '#5a2c12', side: '#b5581c', belly: '#d8a468', mem: '#8f5a26' }, { back: '#2c3018', side: '#5d6a2c', belly: '#b09c6a', mem: '#5f5a2a' }];
export class Dragon {
  constructor(side, env) {
    seed = 7; const pal = Object.fromEntries(Object.entries(PAL[side]).map(([k, v]) => [k, new THREE.Color(v)])), horn = new THREE.Color('#2b241d'), hornTip = new THREE.Color('#8d7a5c');
    const bones = [], abs = [], add = (p, par) => { const b = new THREE.Bone(), i = bones.length; bones.push(b); abs.push(p); if (par >= 0) { bones[par].add(b); b.position.copy(p).sub(abs[par]); } else b.position.copy(p); return i; };
    const y = z => at(z)[1]; BZ.forEach((z, i) => add(V(0, y(z), z), i === 0 ? -1 : i === 8 ? 0 : i - 1));
    const HEAD = 13, jaw = add(V(0, 2.75, -13.5), HEAD);
    const order = [...BZ.map((z, i) => [z, i])].sort((a, b) => a[0] - b[0]);
    const sw = z => { if (z <= order[0][0]) return [[HEAD, 1]]; for (let i = 0; i < order.length - 1; i++) if (z <= order[i + 1][0]) { const t = (z - order[i][0]) / (order[i + 1][0] - order[i][0]), s = t * t * (3 - 2 * t); return [[order[i][1], 1 - s], [order[i + 1][1], s]]; } return [[7, 1]]; };
    const W = [1, -1].map(s => { const sh = add(V(s * 1.4, 1.3, -2.8), 8), el = add(V(s * 6.2, 2.3, -.4), sh), wr = add(V(s * 11.5, 2.7, -5), el); const tips = [[23.5, 2, -2.2], [21.5, 1.9, 5], [16.8, 1.8, 8.8], [11, 1.6, 9.8]]; const mids = [[17.6, 2.9, -4.6], [17.4, 2.8, -.6], [14.8, 2.6, 2], [11.8, 2.5, 2.6]]; return { s, sh, el, wr, f: tips.map((t, i) => { const a = add(V(s * 11.5, 2.7, -5), wr), m = add(V(s * mids[i][0], mids[i][1], mids[i][2]), a); return { a, m, p: [abs[wr], abs[m], V(s * t[0], t[1], t[2])] }; }) }; });
    const legs = [1, -1].map(s => ({ s, h: add(V(s * 1.1, -.5, 4.8), 1), k: 0 })); legs.forEach(l => { l.k = add(V(l.s * 1.75, -1.5, 3.2), l.h); });
    const body = new B(), mem = new B(), tmp = new THREE.Color();
    const skin = (p, up) => { const n = (Math.sin(p.x * 2.1 + p.z * 1.3) * Math.sin(p.z * 2.7 + p.y * 3) + rnd() * .6) * .12; tmp.copy(up < -.55 ? pal.belly : pal.side); if (up > -.1) tmp.lerp(pal.back, clamp(up * 1.2 + .15, 0, 1)); if (up <= -.35 && up >= -.55) tmp.lerp(pal.side, (up + .55) / .2); return tmp.multiplyScalar(1 + n); };
    // body, neck and upper skull in one skin
    const pts = [], rad = []; for (let i = 0; i <= 150; i++) { const z = lerp(21, -17.8, i / 150), q = at(z); pts.push(V(0, q[1], z)); rad.push([q[2], q[3]]); }
    body.tube(pts, rad, 30, p => sw(p.z), (p, u) => skin(p, u), 6, .42, (cx, cy, t, z) => { if (z < -13.2) { const k = clamp((-13.2 - z) / 1.2, 0, 1); if (cy < 0) cy *= lerp(1, .32, k); const brow = Math.exp(-((z + 14.1) ** 2) * 2.4); if (cy > .35 && cy < .95) { cy *= 1 + brow * .28; cx *= 1 + brow * .16; } const nos = Math.exp(-((z + 17.1) ** 2) * 9); if (cy > .4 && Math.abs(cx) > .3) cy *= 1 + nos * .35; } else { if (cy > 0) { cy += Math.max(0, 1 - Math.abs(cx) * 2.4) * .1; } else cx *= 1 + cy * -.04; } return [Math.sign(cx) * Math.pow(Math.abs(cx), .92), cy]; });
    const J = []; const jr = []; for (let i = 0; i <= 22; i++) { const t = i / 22, z = lerp(-13.1, -17.4, t); J.push(V(0, lerp(2.5, 2.62, t) - Math.sin(t * Math.PI) * .12, z)); jr.push([lerp(.82, .3, Math.pow(t, .75)) * (t > .93 ? .75 : 1), lerp(.4, .15, t)]); }
    body.tube(J, jr, 16, () => [[jaw, 1]], (p, u) => skin(p, u > .3 ? -1 : u - .3), 3, .5);
    const spike = (b0, dir, len, r, w, c0 = horn, c1 = hornTip, bend = V(0, 0, 0), n = 8) => { const P = [], Rr = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push(b0.clone().addScaledVector(dir, len * t).addScaledVector(bend, t * t)); const k = r * Math.pow(1 - t, .85) + .006; Rr.push([k, k * 1.05]); } body.tube(P, Rr, 8, () => w, (p, u, t) => new THREE.Color().copy(c0).lerp(c1, t), 1, .3); };
    for (const s of [1, -1]) {
      spike(V(s * .55, 3.75, -13.5), V(s * .22, .4, 1).normalize(), 3.6, .34, [[HEAD, 1]], horn, hornTip, V(s * .25, 1, -.1), 14);
      spike(V(s * .85, 3.2, -13.3), V(s * .6, .12, 1).normalize(), 1.9, .22, [[HEAD, 1]], horn, hornTip, V(0, .3, 0)); spike(V(s * .85, 2.75, -13.2), V(s * .6, -.2, 1).normalize(), 1.2, .16, [[HEAD, 1]]); spike(V(s * .6, 3.85, -14.4), V(s * .3, .6, .8).normalize(), .6, .15, [[HEAD, 1]]);
      for (let i = 0; i < 8; i++) { const z = -14.4 - i * .4, q = at(z), big = i === 6 ? .52 : .2 + rnd() * .14; spike(V(s * q[2] * .86, q[1] - .05, z), V(s * .08, -1, -.05), big, .075, [[HEAD, 1]], new THREE.Color('#b8a67e'), new THREE.Color('#efe6cc'), V(0, 0, .08), 4); if (i < 7) spike(V(s * q[2] * .62, 2.62, z - .15), V(s * .12, 1, 0), .17 + rnd() * .13, .065, [[jaw, 1]], new THREE.Color('#b8a67e'), new THREE.Color('#efe6cc'), V(0, 0, .05), 4); }
    }
    for (let z = -12.6; z < 20; z += .62 + Math.max(0, z) * .012) { const q = at(z), k = (z < -2 ? lerp(.55, .95, (z + 12.6) / 10.6) : lerp(.95, .22, (z + 2) / 22)); spike(V(0, q[1] + q[3] * .98, z), V(0, .75, .66).normalize(), k * 1.05, .2 * k + .05, sw(z), horn, hornTip, V(0, -.1, .25), 5); }
    for (const s of [1, -1]) spike(V(0, .25, 20), V(s * .7, .1, .7).normalize(), 1.8, .34, [[7, 1]], horn, hornTip, V(-s * .5, 0, .5)); // tail blade
    // limbs
    const limb = (P, Rr, w, n = 26) => { const c = new THREE.CatmullRomCurve3(P), pp = c.getPoints(n), rr = pp.map((_, i) => { const f = i / n * (Rr.length - 1), k = Math.min(Rr.length - 2, Math.floor(f)); return [lerp(Rr[k], Rr[k + 1], f - k), lerp(Rr[k], Rr[k + 1], f - k)]; }); body.tube(pp, rr, 14, w, (p, u) => skin(p, u * .7 + .25), 3, .5); };
    const claws = (o, s, w, d) => { for (let i = -1; i <= 1; i++) { const dir = V(i * .4 + s * .08, d[1], d[2]).normalize(), e = o.clone().addScaledVector(dir, .85); limb([o, o.clone().lerp(e, .5).add(V(0, .08, 0)), e], [.22, .18, .12], () => w, 6); spike(e, dir.clone().add(V(0, -.45, 0)).normalize(), .6, .12, w, horn, new THREE.Color('#15110e'), V(0, -.2, 0), 5); } };
    for (const { s, h, k } of legs) { const K = abs[k]; limb([V(s * .8, .1, 5), V(s * 1.5, -.6, 4.2), K], [1.05, .95, .5], (p, t) => [[h, 1 - t * t * .6], [1, (1 - t) * .9], [k, t * t * .6]]); limb([K, V(s * 1.8, -1.75, 5), V(s * 1.7, -1.6, 6.8)], [.55, .4, .24], () => [[k, 1]]); limb([V(s * 1.7, -1.6, 6.7), V(s * 1.7, -1.85, 7.5), V(s * 1.7, -2, 8)], [.26, .3, .24], () => [[k, 1]], 10); claws(V(s * 1.7, -2, 7.9), s, [[k, 1]], [0, -.2, 1]);
      limb([V(s * 1, -.7, -3.2), V(s * 1.6, -1.6, -2.6), V(s * 1.7, -2.2, -1.5)], [.65, .5, .32], (p, t) => [[8, 1]]); limb([V(s * 1.7, -2.2, -1.5), V(s * 1.5, -2.35, -2.6), V(s * 1.35, -2.4, -3.6)], [.33, .26, .2], () => [[8, 1]]); claws(V(s * 1.35, -2.4, -3.5), s, [[8, 1]], [0, -.15, -1]); }
    // wings
    for (const w of W) {
      const S = abs[w.sh], E = abs[w.el], R = abs[w.wr], s = w.s;
      limb([S.clone().add(V(-s * .9, -.4, 0)), S.clone().lerp(E, .4), E], [1.15, .8, .58], (p, t) => [[8, Math.max(0, 1 - t * 4)], [w.sh, Math.min(1, t * 4)]]); limb([E, E.clone().lerp(R, .35).add(V(0, .1, .1)), R], [.58, .52, .34], (p, t) => [[w.el, 1]]); spike(R.clone(), V(s * .25, .25, -1).normalize(), 1.6, .24, [[w.wr, 1]], horn, hornTip, V(0, -.5, 0));
      const pol = p => new THREE.QuadraticBezierCurve3(p[0], p[1].clone().multiplyScalar(2).sub(p[0].clone().add(p[2]).multiplyScalar(.5)), p[2]);
      w.f.forEach(f => { const c = pol(f.p), P = c.getPoints(22); body.tube(P, P.map((_, i) => { const r = lerp(.31, .05, Math.pow(i / 22, .8)) * (1 + .25 * Math.exp(-((i / 22 - .5) ** 2) * 160)); return [r, r]; }), 8, (p, t) => { const k = clamp((t - .4) / .2, 0, 1); return [[f.a, 1 - k], [f.m, k]]; }, (p, u) => skin(p, u * .5 + .2), 1, .4); });
      const fw = f => t => { const k = clamp((t - .4) / .2, 0, 1); return [[f.a, 1 - k], [f.m, k]]; };
      const vE = [E, V(s * 6.6, 1.9, 4.6), V(s * 6.4, 1.2, 9.2)], vB = [S, V(s * 1.6, .85, 2.2), V(s * 1.1, .5, 7.2)], rib = new THREE.QuadraticBezierCurve3(...vE), bod = new THREE.QuadraticBezierCurve3(...vB);
      const panels = w.f.slice(0, 3).map((f, i) => [pol(f.p), pol(w.f[i + 1].p), fw(f), fw(w.f[i + 1]), .17]); panels.push([pol(w.f[3].p), rib, fw(w.f[3]), () => [[w.sh, .35], [w.el, .65]], .13, () => [[w.el, 1]]], [rib, bod, () => [[w.sh, .35], [w.el, .65]], t => sw(lerp(-2.8, 7.2, t)), .12, v => [[8, clamp(v * 4 - 3, 0, 1)], [w.sh, 1 - clamp(v * 4 - 3, 0, 1)]]]);
      const face = (a, b, wa, wb, sc, arm) => mem.grid(0, 0, 22, 14, (u0, v) => { const u = u0 * (1 - sc * Math.sin(Math.PI * v) * u0 * u0), p = a.getPoint(u).lerp(b.getPoint(u), v); p.y -= Math.sin(Math.PI * v) * u * .55; const c = pal.mem.clone().multiplyScalar(.75 + .25 * Math.abs(v * 2 - 1) + rnd() * .04 - (u0 > .95 ? .25 : 0)); const k = arm ? clamp(u / .22, 0, 1) : 1; mem.v(p, [v * 2.2, u * 5], c, [...wa(u).map(q => [q[0], q[1] * (1 - v) * k]), ...wb(u).map(q => [q[0], q[1] * v * k]), ...(arm ? arm(v).map(q => [q[0], q[1] * (1 - k)]) : [])]); });
      panels.forEach(p => face(...p));
      mem.grid(0, 0, 14, 8, (u, v) => { const arm = u < .5 ? S.clone().lerp(E, u * 2) : E.clone().lerp(R, u * 2 - 1), ld = S.clone().add(V(0, -.1, -.8)).lerp(R, u); ld.z += Math.sin(Math.PI * u) * .6; const p = arm.lerp(ld, v), a = clamp(u * 2, 0, 1); mem.v(p, [u * 3, v], pal.mem.clone().multiplyScalar(.8), [[w.sh, 1 - clamp(u * 12 - 5.5, 0, 1)], [w.el, clamp(u * 12 - 5.5, 0, 1)], [8, Math.max(0, 1 - u * 5) * 2]]); });
    }
    const tx = scales(); this.group = new THREE.Group(); bones[0].updateMatrixWorld(true); this.skel = new THREE.Skeleton(bones);
    const bm = new THREE.MeshPhysicalMaterial({ vertexColors: true, normalMap: tx.n, normalScale: new THREE.Vector2(.9, .9), roughnessMap: tx.r, aoMap: null, roughness: .62, clearcoat: .25, clearcoatRoughness: .45, envMap: env, envMapIntensity: 1.5, side: THREE.DoubleSide }); this.heat = { value: 0 };
    const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, envMap: env, envMapIntensity: .7, side: THREE.DoubleSide, normalMap: tx.n, normalScale: new THREE.Vector2(.12, .12) });
    bm.onBeforeCompile = s => { s.uniforms.uHot = this.heat; s.uniforms.uHotC = { value: side ? new THREE.Vector3(.2, .5, 1) : new THREE.Vector3(1, .22, .03) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHot;uniform vec3 uHotC;varying vec3 vRest;').replace('#include <opaque_fragment>', 'float thr=smoothstep(-4.,-12.,vRest.z)*smoothstep(-17.6,-15.5,vRest.z)*smoothstep(3.3,1.6,vRest.y-(-vRest.z-12.)*.2);outgoingLight+=uHotC*uHot*thr*1.6;\n#include <opaque_fragment>'); };
    mm.onBeforeCompile = s => { s.uniforms.uSun = U.uSun; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun;').replace('#include <opaque_fragment>', 'float bk=max(0.,dot(-normal,normalize((viewMatrix*vec4(uSun,0.)).xyz)));float vx=vNormalMapUv.x,vy=vNormalMapUv.y,vein=smoothstep(.965,1.,sin(vx*17.+sin(vy*2.1+vx*3.)*.8))*.3+smoothstep(.95,1.,sin(vx*43.+vy*9.+sin(vy*5.)*1.5))*.14;outgoingLight+=diffuseColor.rgb*vec3(1.,.66,.4)*bk*2.1*(1.-vein)*(.8+.2*sin(vy*3.+vx*5.));\n#include <opaque_fragment>'); };
    this.meshes = [new THREE.SkinnedMesh(body.geo(), bm), new THREE.SkinnedMesh(mem.geo(), mm)]; this.group.add(bones[0]); this.group.updateMatrixWorld(true);
    this.meshes.forEach(m => { m.bind(this.skel, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); });
    const eye = new THREE.MeshStandardMaterial({ color: '#1a0800', emissive: side ? '#7fd0ff' : '#ff8a1e', emissiveIntensity: 1.6, roughness: .15 }), pup = new THREE.MeshStandardMaterial({ color: 0, roughness: .1 });
    for (const s of [1, -1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12), eye); e.position.set(s * .83, .22, -1.3); bones[HEAD].add(e); const q = new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 8), pup); q.scale.set(.6, 1.7, .5); q.position.set(s * .15, .02, -.07); e.add(q); }
    this.glow = new THREE.PointLight(side ? '#5a9cff' : '#ff7a2a', 0, 60, 1.6); this.glow.position.set(0, -.6, -6); bones[HEAD].add(this.glow);
    Object.assign(this, { bones, W, jaw, HEAD, ph: rnd() * 6, flap: 1, open: 0, hist: [], q: V(0, 0, 0), ay: 0, ap: 0, fold: 0, legs });
  }
  mouth() { return this.bones[this.HEAD].localToWorld(V(0, -.45, -4.6)); }
  pose(s, dt, dir, fire, thr = 0) {
    const g = this.group, b = this.bones; g.position.set(s.x, s.y, s.z); g.rotation.set(s.pitch, s.yaw, s.roll, 'YXZ');
    const k = (r, d = dt) => 1 - Math.exp(-r * d), climb = clamp(s.pr * 1.2 + s.pitch * 1.1, -1, 1), want = clamp(.35 + climb * .6 + (thr > 0 ? .55 : thr < 0 ? .25 : 0) + (s.speed < 70 ? .35 : 0), .08, 1.15);
    this.flap += (want - this.flap) * k(2.2); this.ph += dt * (2.6 + this.flap * 3.1); this.fold += (clamp(-s.pitch * 1.1 - .1 + (s.speed - 125) * .004, 0, .8) - this.fold) * k(3);
    const fl = this.flap, P = this.ph, beat = Math.sin(P) + .22 * Math.sin(2 * P + .6), upst = Math.max(0, Math.cos(P));
    b[0].position.y = at(0)[1] - beat * .42 * fl;
    for (const w of this.W) {
      const z = w.s, trn = clamp(s.yr, -1, 1) * w.s * .12, fo = this.fold;
      const set = (i, rx, ry, rz) => b[i].rotation.set(rx, z * ry, z * rz);
      set(w.sh, -.08 * Math.cos(P) * fl, .12 - fo * .45 - upst * .16 * fl, .12 + beat * .62 * fl + trn); set(w.el, 0, fo * .75 + upst * .24 * fl, -.06 + Math.sin(P - .7) * .3 * fl); set(w.wr, .05 * Math.cos(P - .6) * fl, -fo * 1.0 - upst * .3 * fl, -.05 + Math.sin(P - 1.15) * .34 * fl);
      w.f.forEach((f, i) => { set(f.a, 0, (i * .05) * (fo * 2) + upst * .1 * fl * i, Math.sin(P - 1.4 - i * .16) * .1 * fl); set(f.m, 0, 0, -.06 + Math.sin(P - 1.8 - i * .18) * .24 * fl + Math.sin(P * 2.3 + i * 2) * .012); });
    }
    this.hist.unshift([s.yr, s.pr]); if (this.hist.length > 60) this.hist.pop();
    const h = n => this.hist[Math.min(this.hist.length - 1, n)];
    for (let i = 1; i <= 7; i++) { const q = h(i * 5); b[i].rotation.set(clamp(q[1], -1, 1) * .12 + Math.sin(P - i * .55) * .035 * (fl + .4), -clamp(q[0], -1, 1) * .13 + Math.sin(P * .43 - i * .7) * .05, 0); }
    let ay = clamp(s.yr * .35, -.4, .4), ap = s.pr * .25;
    if (dir) { const l = V(...dir).applyQuaternion(g.quaternion.clone().invert()); ay = clamp(Math.atan2(-l.x, -l.z), -1.25, 1.25); ap = clamp(Math.asin(clamp(l.y, -1, 1)), -.85, .85); }
    this.ay += (ay - this.ay) * k(8); this.ap += (ap - this.ap) * k(8);
    const bob = beat * .028 * fl; b[8].rotation.set(bob * .6, 0, 0);
    for (let i = 9; i <= 13; i++) b[i].rotation.set(this.ap / 5 + bob * (i % 2 ? 1 : -1) + (i < 12 ? -.06 : .09) * this.open, this.ay / 5, 0);
    this.open += ((fire ? 1 : 0) - this.open) * k(fire ? 14 : 6); b[this.jaw].rotation.x = -.05 - this.open * .52;
    this.heat.value = this.open * (.75 + .25 * Math.sin(P * 11)); this.glow.intensity = this.open * (2600 + 700 * Math.sin(P * 13));
    for (const l of this.legs) { b[l.h].rotation.x = beat * .05 * fl - .05; b[l.k].rotation.x = Math.sin(P - 1) * .06; } g.updateMatrixWorld(true);
  }
}
