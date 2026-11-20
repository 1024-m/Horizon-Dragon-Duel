import '@fontsource/marcellus/400.css'; import '@fontsource/barlow-condensed/500.css'; import '@fontsource/barlow-condensed/600.css'; import './style.css';
import * as THREE from 'three';
import * as F from '../shared/flight.js';
import { buildWorld, SUN, U } from './world.js';
import { SKY } from './glsl.js';
import { Post } from './post.js';
import { Fire } from './fire.js';
import { Dragon } from './dragon.js';
import * as A from './audio.js';
import { Lobby } from './lobby.js';
import QRCode from 'qrcode';
const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), canvas = $('c');
const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 1.5, 45000); cam.position.set(0, 530, 60);
const sky = new THREE.Scene(); sky.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY + 'varying vec3 d;void main(){vec3 n=normalize(d);gl_FragColor=vec4(n.y<0.?mix(skyBase(vec3(n.x,.02,n.z))*.55,vec3(.03,.05,.06),-n.y):skyBase(n),1.);}' })));
const env = new THREE.PMREMGenerator(r).fromScene(sky, 0, .1, 100).texture;
const sun = new THREE.DirectionalLight('#ffb073', 4.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0012; sun.shadow.normalBias = .12; Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 10, far: 200 }); scene.add(sun, sun.target);
const dome = new THREE.Mesh(new THREE.SphereGeometry(30000, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: SKY + 'varying vec3 d;void main(){gl_FragColor=vec4(skyBase(normalize(d)),1.);}' })); dome.renderOrder = -9; dome.frustumCulled = false; scene.add(dome, new THREE.HemisphereLight('#9db2d6', '#8a5c3e', 1.1));
const sea = buildWorld(scene), post = new Post(r), fire = new Fire(r), D = [new Dragon(0, env), new Dragon(1, env)]; D.forEach(d => scene.add(d.group));
{ // share code on the home menu only; the menu is hidden during a match
  const url = /^(localhost|127\.)/.test(location.hostname) ? 'https://1024m-horizon-dragon-duel.hf.space' : location.origin, q = document.createElement('a');
  q.id = 'qr'; q.href = url; q.target = '_blank'; q.rel = 'noopener'; q.title = 'Scan to open the game on another device';
  QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1b1418', light: '#f6eadb' } }).then(svg => { q.innerHTML = svg + '<span>Scan to play</span>'; });
  $('sub').after(q);
}
for (const id of ['lob', 'time', 'aim']) { const e = document.createElement('div'); e.id = id; $('hud').append(e); }
{ const t = document.createElement('div'); t.className = 't br ghost'; document.querySelector('.bar.foe').append(t); }
let q = 1; function size() { const w = innerWidth, h = innerHeight, p = Math.min(devicePixelRatio, 1.25) * q; r.setPixelRatio(p); r.setSize(w, h, false); post.size(Math.round(w * p) & ~1, Math.round(h * p) & ~1); cam.aspect = w / h; cam.updateProjectionMatrix(); } addEventListener('resize', size); size();

// network
let ws, epoch = 0; const G = { mode: 'menu', side: 0, me: F.spawn(0), foe: F.spawn(1), hp: 100, fhp: 100, br: 100, mf: 0, ff: 0, buf: [], off: 1e15, burn: [0, 0], dead: [0, 0], shake: 0 };
function connect() { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'); addEventListener('pointerdown', A.init); addEventListener('keydown', A.init); ws.onmessage = e => msg(JSON.parse(e.data)); ws.onclose = () => { G.mode = 'menu'; $('hud').hidden = true; lobby.closed(); }; }
const send = m => { A.init(); if (ws?.readyState === 1) ws.send(JSON.stringify(m)); }, lobby = new Lobby(send); lobby.ready.then(connect);
function say(t, ms = 1400) { $('msg').textContent = t; clearTimeout(say.t); if (ms) say.t = setTimeout(() => { $('msg').textContent = ''; }, ms); }
function menu(t, after) { G.mode = after ? 'over' : 'menu'; $('menu').hidden = false; $('hud').hidden = true; $('lobbies').hidden = !!after; $('after').hidden = !after; $('again').hidden = after === 'gone'; $('again').textContent = 'Rematch'; $('sub').textContent = t; }
function msg(m) {
  if (m.t === 'me' || m.t === 'lobbies' || m.t === 'err') { lobby.handle(m); return; }
  if (m.t === 'start' || m.t === 'end') lobby.handle(m);
  if (m.t === 'start') { epoch = m.e; Object.assign(G, { mode: 'count', side: m.side, me: F.spawn(m.side), foe: F.spawn(1 - m.side), hp: 100, fhp: 100, br: 100, mf: 0, ff: 0, buf: [], off: 1e15, burn: [0, 0], dead: [0, 0], go: performance.now() + m.in * 1000, introT: 0 }); fire.ps = []; $('menu').hidden = true; $('hud').hidden = false; $('myname').textContent = lobby.name || 'You'; $('foename').textContent = m.foe; $('lob').textContent = 1001 + (m.lobby || 0); G.t0 = 0; $('time').textContent = '0:00'; document.querySelector('.bar.me').className = 'bar me ' + (m.side ? 'r blue' : 'l red'); document.querySelector('.bar.foe').className = 'bar foe ' + (m.side ? 'l red' : 'r blue'); canvas.focus(); A.horn(); }
  else if (m.t === 'go') { G.mode = 'live'; G.t0 = performance.now(); say('Fight'); }
  else if (m.t === 's') { const now = performance.now(); G.off = Math.min(G.off + .05, now - m.n); G.buf.push(m); if (G.buf.length > 30) G.buf.shift(); if (Array.isArray(m.fa)) G.flook = m.fa; Object.assign(G, { hp: m.h, fhp: m.fh, br: m.b, mf: m.mf, ff: m.ff }); }
  else if (m.t === 'hit') { G.burn[m.side] = m.why === 'fire' ? .9 : .25; A.hit(m.why, m.side === G.side); if (m.side === G.side) { G.shake = m.why === 'fire' ? .35 : 1.2; if (m.why !== 'fire') say(m.why === 'crash' ? 'Struck the rock' : 'Collision'); } }
  else if (m.t === 'end') { document.exitPointerLock?.(); if (m.draw) G.dead = [1, 1]; else if (!m.fled) G.dead[m.win ? 1 - G.side : G.side] = 1; A.end(m.win); $('menu').hidden = true; G.mode = 'over'; G.mf = G.ff = 0; say('', 0); setTimeout(() => { if (G.mode === 'over') menu(m.draw ? 'You fell together.' : m.fled ? 'Your rival fled. The sky is yours.' : m.win ? 'Victory. The sky is yours.' : 'You were burned from the sky.', m.fled ? 'gone' : 'x'); }, m.fled ? 300 : 2600); }
  else if (m.t === 'again') $('sub').textContent = 'Your rival wants a rematch.';
  else if (m.t === 'gone') menu('Your rival left.', 'gone');
}
$('again').onclick = () => { send({ t: 'again' }); $('again').textContent = 'Waiting for your rival'; }; $('back').onclick = () => { G.dead = [0, 0]; G.mode = 'menu'; $('hud').hidden = true; lobby.leave(); };
const K = {}; addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; K[e.code] = 1; if (/^(Arrow|Key[WASDX]|Space)/.test(e.code) && G.mode !== 'menu' && G.mode !== 'over') e.preventDefault(); }); addEventListener('keyup', e => { K[e.code] = 0; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; }); canvas.onclick = () => canvas.focus();
const mouse = { x: 0, y: 0, ay: 0, ap: 0 };
addEventListener('pointermove', e => {
  if (document.pointerLockElement === canvas) { [mouse.ay, mouse.ap] = F.clampLook(mouse.ay - e.movementX * .0025, mouse.ap - e.movementY * .0025); }
  else { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; [mouse.ay, mouse.ap] = F.clampLook(-mouse.x * F.LOOK_YAW, mouse.y * F.LOOK_PITCH); }
});
canvas.addEventListener('pointerdown', () => { if (G.mode === 'live' || G.mode === 'count') canvas.requestPointerLock?.()?.catch?.(() => {}); });
const lookFrom = () => F.clampLook(mouse.ay, mouse.ap);
const input = () => ({ thr: (K.KeyW || 0) - (K.KeyS || 0), turn: (K.KeyA || 0) - (K.KeyD || 0), climb: (K.ArrowUp || 0) - (K.ArrowDown || 0) });

function foeAt(now) { const b = G.buf; if (!b.length) return; const t = now - G.off - 100; let i = b.length - 1; while (i > 0 && b[i].n > t) i--; const a = b[i], c = b[Math.min(i + 1, b.length - 1)], k = c === a ? 0 : F.clamp((t - a.n) / (c.n - a.n), 0, 1), n = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'speed', 'yr', 'pr']; n.forEach((p, j) => { G.foe[p] = j === 3 ? a.f[3] + F.wrap(c.f[3] - a.f[3]) * k : a.f[j] + (c.f[j] - a.f[j]) * k; }); if (c === a) { const ex = Math.min(.25, Math.max(0, t - a.n) / 1000), f = F.fwd(G.foe); G.foe.x += f[0] * G.foe.speed * ex; G.foe.y += f[1] * G.foe.speed * ex; G.foe.z += f[2] * G.foe.speed * ex; } }
const em = [{}, {}], prev = [null, null], camP = V(), camL = V(); let last = performance.now(), sendT = 0, snap = 1, ft = 16, ftN = 0, lastBeat = 0;
let demo = [F.spawn(0), F.spawn(1)]; Object.assign(demo[0], { x: -300, y: 420, z: 250 }); const dbg = {};
function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now; const dt = Math.min(.05, raw / 1000); U.uTime.value += dt; tick(now, dt); post.render(scene, cam, fire);
  if (raw < 200) { ft += (raw - ft) * .05; if (++ftN > 90) { ftN = 0; if (ft > 24 && q > .5) { q = Math.max(.5, q - .13); size(); } else if (ft < 13 && q < 1) { q = Math.min(1, q + .07); size(); } } }
}
function tick(now, dt) {
  const menuLook = () => G.mode === 'menu' ? [Math.sin(now * .0004) * .35, Math.sin(now * .00031) * .15 - .05] : [0, 0];
  let me = G.me, foe = G.foe, mi = G.side, i = { thr: 0, turn: 0, climb: 0 }, crash = false, mf = false, ff = false; const live = G.mode === 'live';
  if (G.mode === 'menu') { mi = 0; me = demo[0]; foe = demo[1]; const t = now / 1000; i = { thr: -1, turn: Math.sin(t * .23) * .3 + .12, climb: Math.sin(t * .4) * .25 + (me.y < 330 ? .7 : me.y > 560 ? -.5 : 0) }; F.stepFlight(me, i, dt); Object.assign(foe, { y: -500 }); mf = t % 9 > 6.3; }
  else if (G.mode === 'count') { G.introT += dt; const n = Math.ceil((G.go - now) / 1000); say(n > 0 ? String(n) : '', 0); }
  else { if (live) { i = input(); G.look = lookFrom(); crash = F.stepFlight(me, i, dt); mf = !!K.KeyX && G.br > 0 && (G.mf || G.br > F.BREATH_MIN); foeAt(now); ff = !!G.ff; sendT += dt; if (crash) G.crashQ = 1; if (sendT > 1 / 30) { sendT %= 1 / 30; send({ t: 'i', e: epoch, f: K.KeyX ? 1 : 0, a: G.look.map(v => Math.round(v * 1e4) / 1e4), c: G.crashQ || 0, s: [me.x, me.y, me.z, me.yaw, me.pitch, me.roll, me.speed, me.yr, me.pr] }); G.crashQ = 0; } } else for (const s of [me, foe]) { const dead = G.dead[s === me ? mi : 1 - mi]; F.stepFlight(s, { thr: 0, turn: dead ? .5 : .15, climb: dead ? -1 : 0 }, dt); if (dead) s.roll += now * 0 + 1.6 * dt + .04; } }
  if (!G.look) G.look = [0, 0]; if (!live) G.look = menuLook(); const looks = []; looks[mi] = G.look; looks[1 - mi] = G.flook || [0, 0];
  const st = []; st[mi] = me; st[1 - mi] = foe; const on = []; on[mi] = mf; on[1 - mi] = ff; const lv = [0, 0], menuM = G.mode === 'menu';
  for (let k = 0; k < 2; k++) {
    const s = st[k], a = { dir: F.lookDir(s, looks[k]) }, dir = a.dir, d = D[k]; d.group.visible = !(menuM && k === 1); d.pose(s, dt, dir, on[k], k === mi ? i.thr : s.speed > 105 ? 1 : 0);
    const m = d.mouth(), f = F.fwd(s), vel = V(...f).multiplyScalar(s.speed), p = prev[k] && prev[k].distanceTo(m) < 60 ? prev[k] : m;
    if (on[k]) fire.breath(em[k], p, m, V(...a.dir), vel, dt, k); prev[k] = m.clone();
    const L = U.uFire.value[k], c = m.clone().addScaledVector(V(...a.dir), 70); L.set(c.x, c.y, c.z, d.open * (3.2 + Math.sin(now * .03) * .6)); lv[k] = d.open * (k === mi ? 1 : 1 / (1 + (m.distanceTo(cam.position) / 130) ** 2));
    G.burn[k] = Math.max(0, G.burn[k] - dt); const hurt = (k === mi ? G.hp : G.fhp) < 35; const rate = G.dead[k] ? 90 : G.burn[k] > 0 ? 70 : hurt && !menuM ? 9 : 0; if (Math.random() < rate * dt) fire.smolder(s, vel, G.dead[k] ? 3 : 2, G.dead[k], 1 - k); else if (rate * dt > 1) fire.smolder(s, vel, Math.ceil(rate * dt), G.dead[k], 1 - k);
  }
  const beat = Math.floor((D[mi].ph - Math.PI / 2) / (Math.PI * 2)); if (beat !== lastBeat) { lastBeat = beat; A.flap(D[mi].flap * .55, 0); }
  const b2 = Math.floor((D[1 - mi].ph - Math.PI / 2) / (Math.PI * 2)); if (b2 !== G.beat2) { G.beat2 = b2; if (!menuM) A.flap(D[1 - mi].flap * .8 / (1 + (D[1 - mi].group.position.distanceTo(cam.position) / 70) ** 2), G.pan || 0); }
  // camera
  const f = V(...F.fwd(me)), flat = V(f.x, 0, f.z).normalize(), side = V(-flat.z, 0, flat.x); let want, look;
  if (menuM) { const t = now * .00011, w = D[0].group.position; want = w.clone().add(V(Math.cos(t + .9) * 62, 8 + Math.sin(t * 2) * 8, Math.sin(t + .9) * 62)); look = w.clone().addScaledVector(side, 0).add(V(Math.sin(t + .9) * -0, 0, 0)); const rt = look.clone().sub(want).cross(V(0, 1, 0)).normalize(); look.addScaledVector(rt, -11); camP.copy(want); camL.copy(look); }
  else { const lf = V(...F.lookDir(me, G.look || [0, 0])); const hd = V(...F.mouth(me)).addScaledVector(f, -3), off = Math.min(1, Math.hypot(...(G.look || [0, 0])) / .78); want = hd.clone().addScaledVector(lf, -24 - (me.speed - 88) * .05 + off * 6).add(V(0, 9 + off * 7, 0)); look = hd.clone().addScaledVector(lf, 90).add(V(0, 3, 0)); if (G.mode === 'count') { const k = Math.min(1, G.introT / 2.6), e = 1 - k * k * (3 - 2 * k), an = e * 2.5; const o = want.clone().sub(V(me.x, me.y, me.z)).applyAxisAngle(V(0, 1, 0), an); want = V(me.x, me.y, me.z).add(o); look.lerp(V(me.x, me.y + 2, me.z), e); } const snapNow = camP.distanceTo(want) > 250 || G.mode === 'count'; if (G.dead[mi]) look = V(me.x, me.y, me.z); 
    if (snapNow) { camP.copy(want); camL.copy(look); } else { camP.add(f.clone().multiplyScalar(me.speed * dt)); camL.add(f.clone().multiplyScalar(me.speed * dt)); if (!G.dead[mi]) { camP.lerp(want, 1 - Math.exp(-dt * 5)); camL.lerp(look, 1 - Math.exp(-dt * 7)); } else camL.copy(look); } }
  if (camP.y < 3) camP.y = 3; G.shake *= Math.exp(-dt * 4); const sh = G.shake + D[mi].open * .12; cam.position.copy(camP).add(V((Math.random() - .5) * sh, (Math.random() - .5) * sh, 0)); cam.up.set(0, 1, 0); if (!menuM) cam.up.applyAxisAngle(f, me.roll * .16 * -1 * -1 * -1); cam.lookAt(camL); const fov = menuM ? 45 : 60 + (me.speed - 88) * .11; cam.fov += (fov - cam.fov) * .08; cam.updateProjectionMatrix();
  if (dbg.cam) dbg.cam(cam, D, me, foe); cam.updateMatrixWorld();
  sun.target.position.set(me.x, me.y, me.z); sun.position.set(me.x, me.y, me.z).addScaledVector(SUN, 100); dome.position.copy(cam.position); sea.position.set(cam.position.x, 0, cam.position.z); fire.step(dt, cam); { const fp = V(foe.x, foe.y, foe.z).applyMatrix4(cam.matrixWorldInverse); G.pan = THREE.MathUtils.clamp(fp.x / (Math.abs(fp.z) + 20), -1, 1) * .8; } A.frame(me.speed, [lv[mi], lv[1 - mi]], G.pan);
  document.body.classList.toggle('playing', live); const qr = $('qr'); if (qr) qr.hidden = G.mode !== 'menu'; if (!$('hud').hidden) hud(me, foe, dt);
}
function onTarget(me, foe, d) {
  if (d > F.RANGE) return false; const m = F.mouth(me), l = F.lookDir(me, G.look), v = [foe.x - m[0], foe.y - m[1], foe.z - m[2]], n = Math.hypot(...v);
  const t = -Math.log(1 - Math.min(.9, n * F.DRAG / F.JET)) / F.DRAG; return Math.acos(F.clamp((v[0] * l[0] + v[1] * l[1] + v[2] * l[2]) / n, -1, 1)) < Math.atan((F.BODY_R + F.puffR(t) * .8) / n);
}
function hud(me, foe) {
  if (G.mode === 'live') { const t = Math.floor((performance.now() - G.t0) / 1000); $('time').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; }
  $('hp').style.width = G.hp + '%'; $('fhp').style.width = G.fhp + '%'; $('br').style.width = G.br + '%'; $('br').parentElement.className = 't br' + (G.br < F.BREATH_MIN && !G.mf ? ' out' : ''); $('burn').style.opacity = G.burn[G.side] * .7; $('stat').textContent = me.out ? 'Turn back' : `${Math.round(me.speed * 3.6)} km/h  ${Math.round(me.y)} m`;
  const d = Math.hypot(me.x - foe.x, me.y - foe.y, me.z - foe.z), p = V(foe.x, foe.y, foe.z).applyMatrix4(cam.matrixWorldInverse), behind = p.z > 0; p.applyMatrix4(cam.projectionMatrix); let x = p.x, y = p.y; if (behind) { x = -x; y = -y; } const off = behind || Math.abs(x) > .94 || Math.abs(y) > .9; if (off) { const m = Math.max(Math.abs(x) / .92, Math.abs(y) / .84, 1e-3); x /= m; y /= m; }
  $('mark').style.transform = `translate(${(x * .5 + .5) * innerWidth}px,${(.5 - y * .5) * innerHeight}px)`; const on = onTarget(me, foe, d); $('mark').className = off ? 'off' : on ? 'hot' : ''; const ap = V(...F.mouth(me)).addScaledVector(V(...F.lookDir(me, G.look)), Math.min(d, F.RANGE)).project(cam); $('aim').className = on ? 'hot' : ''; $('aim').style.transform = `translate(${(ap.x * .5 + .5) * innerWidth}px,${(.5 - ap.y * .5) * innerHeight}px)`; $('mark').lastElementChild.textContent = d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m';
}
window.__g = { G, D, fire, dbg, K, cam, r, post, F, demo, tick, q: () => [q, ft] }; frame(performance.now());
