import { height, ARENA, CEILING } from './world.js';
export const HP = 100, BREATH = 100, BREATH_DRAIN = 27, BREATH_REGEN = 15, BREATH_MIN = 12, BODY_R = 8.5;
// breath kinematics: the flame you see is the flame that hits
export const JET = 300, DRAG = 1.35, INHERIT = 0.92, PUFF_LIFE = 1.35, PUFF_RATE = 20, PUFF_DMG = 1.25, RANGE = 190, AIM_CONE = 0.42;
export const puffR = t => 1.2 + 9.5 * t;
export const jetD = t => JET / DRAG * (1 - Math.exp(-DRAG * t));
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function fwd(s) { const c = Math.cos(s.pitch); return [-Math.sin(s.yaw) * c, Math.sin(s.pitch), -Math.cos(s.yaw) * c]; }
export const spawn = side => ({ x: side ? 1500 : -1500, y: 520, z: 0, yaw: side ? Math.PI / 2 : -Math.PI / 2, pitch: 0, roll: 0, yr: 0, pr: 0, speed: 88, crash: 0 });
export function stepFlight(s, { thr, turn, climb }, dt) {
  const r = Math.hypot(s.x, s.z);
  s.out = r > ARENA;
  if (r > ARENA + 250) turn = clamp(wrap(Math.atan2(s.x, s.z) - s.yaw) * 2, -1, 1);
  if (s.y > CEILING) climb = Math.min(climb, -clamp((s.y - CEILING) / 80, 0, 1));
  const target = thr > 0 ? 136 : thr < 0 ? 50 : 88;
  s.speed += (target - s.speed) * (1 - Math.exp(-dt * (thr < 0 ? 1.1 : 0.75)));
  s.speed = clamp(s.speed - Math.sin(s.pitch) * 15 * dt, 42, 168);
  const ag = 1.2 - 0.5 * clamp((s.speed - 50) / 100, 0, 1);
  s.yr += (turn * 0.98 * ag - s.yr) * (1 - Math.exp(-dt * 4));
  s.yaw = wrap(s.yaw + s.yr * dt);
  const pt = climb ? climb * 0.85 * ag : clamp(-s.pitch * 1.1, -0.5, 0.5);
  s.pr += (pt - s.pr) * (1 - Math.exp(-dt * 5));
  s.pitch = clamp(s.pitch + s.pr * dt, -1.1, 1.1);
  s.roll += (clamp(s.yr * 1.25, -1.15, 1.15) - s.roll) * (1 - Math.exp(-dt * 4.5));
  const f = fwd(s);
  s.x += f[0] * s.speed * dt; s.y += f[1] * s.speed * dt; s.z += f[2] * s.speed * dt;
  s.crash = Math.max(0, s.crash - dt);
  const g = height(s.x, s.z); let hit = false;
  if (g > 1 && s.y < g + 7) {
    s.y = g + 7; s.pitch = Math.max(s.pitch, 0.75); s.pr = 0.4;
    if (s.crash <= 0) { hit = true; s.crash = 1.6; s.speed *= 0.7; }
  }
  if (s.y < 40 && s.pitch < 0) s.pitch *= Math.exp(-dt * (40 - s.y) * 0.16);
  if (s.y < 8) { s.y = 8; s.pitch = Math.max(s.pitch, 0); }
  return hit;
}
// where the head may point: yaw/pitch offsets from the flight heading, inside an ellipse
export const LOOK_YAW = 0.78, LOOK_PITCH = 0.5;
export function clampLook(ay, ap) { const k = Math.hypot(ay / LOOK_YAW, ap / LOOK_PITCH); return k > 1 ? [ay / k, ap / k] : [ay, ap]; }
export function lookDir(s, l) { return fwd({ yaw: s.yaw + l[0], pitch: clamp(s.pitch + l[1], -1.5, 1.5) }); }
export function mouth(s) { const f = fwd(s); return [s.x + f[0] * 16, s.y + f[1] * 16 + 2, s.z + f[2] * 16]; }
// the neck tracks a rival inside the forward cone, leading the shot
export function aim(s, e) {
  const f = fwd(s);
  if (!e) return { dir: f, locked: false };
  const m = mouth(s), ef = fwd(e);
  let dx = e.x - m[0], dy = e.y - m[1], dz = e.z - m[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist > 520) return { dir: f, locked: false };
  const t = dist < RANGE ? -Math.log(1 - Math.min(0.9, dist * DRAG / JET)) / DRAG : PUFF_LIFE;
  dx += (ef[0] * e.speed - f[0] * s.speed * INHERIT) * t; dy += (ef[1] * e.speed - f[1] * s.speed * INHERIT) * t; dz += (ef[2] * e.speed - f[2] * s.speed * INHERIT) * t;
  const l = Math.hypot(dx, dy, dz) || 1, d = [dx / l, dy / l, dz / l];
  const ang = Math.acos(clamp(d[0] * f[0] + d[1] * f[1] + d[2] * f[2], -1, 1));
  if (ang > 1.1) return { dir: f, locked: false };
  if (ang > AIM_CONE) {
    const k = AIM_CONE / ang;
    for (let j = 0; j < 3; j++) d[j] = f[j] + (d[j] - f[j]) * k;
    const n = Math.hypot(...d); for (let j = 0; j < 3; j++) d[j] /= n;
  }
  return { dir: d, locked: ang < AIM_CONE && l < RANGE };
}
export function botInput(s, e, b, dt) {
  b.t = (b.t || 0) - dt;
  if (b.t <= 0) { b.t = 0.8 + Math.random() * 1.6; b.jink = Math.random() < 0.35 ? (Math.random() - 0.5) * 2.4 : 0; b.hold = Math.random() < 0.25; }
  const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z, d = Math.hypot(dx, dy, dz) || 1;
  const ef = fwd(e), f = fwd(s), lead = clamp(d / 260, 0, 1.2);
  const tx = dx + ef[0] * e.speed * lead, ty = dy + ef[1] * e.speed * lead, tz = dz + ef[2] * e.speed * lead;
  let dyaw = wrap(Math.atan2(-tx, -tz) - s.yaw), dp = Math.atan2(ty, Math.hypot(tx, tz)) - s.pitch;
  const facing = (dx * f[0] + dy * f[1] + dz * f[2]) / d, headOn = ef[0] * f[0] + ef[2] * f[2] < -0.5 && facing > 0.8;
  if (d < 70 && headOn) { dyaw += 1.2; dp += 0.4; }
  if (facing < -0.2 && d < 350) dyaw += b.jink;
  let climb = clamp(dp * 2.6, -1, 1);
  for (const t of [0.8, 1.6, 2.6]) if (s.y + f[1] * s.speed * t < Math.max(0, height(s.x + f[0] * s.speed * t, s.z + f[2] * s.speed * t)) + 60) { climb = 1; break; }
  return { thr: d > 500 ? 1 : (facing > 0.8 && d < 120 && !headOn) || Math.abs(dyaw) > 1 ? -1 : 0, turn: clamp(dyaw * 2.2, -1, 1), climb, fire: aim(s, e).locked && !b.hold };
}
