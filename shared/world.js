// Deterministic terrain shared by client and server.
export const ARENA = 4000, INNER = 4400, CEILING = 1500;
function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function ridged(x, z, oct) {
  let s = 0, a = 0.5, w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(vnoise(x, z) * 2 - 1);
    n *= n * w; w = Math.min(1, n * 1.6); s += n * a; a *= 0.5;
    const nx = x * 1.62 - z * 1.22 + 17.3; z = x * 1.22 + z * 1.62 - 9.1; x = nx;
  }
  return s;
}
function fbm(x, z, oct) {
  let s = 0, a = 0.5;
  for (let i = 0; i < oct; i++) {
    s += (vnoise(x, z) - 0.5) * a; a *= 0.5;
    const nx = x * 1.62 - z * 1.22 + 5.1; z = x * 1.22 + z * 1.62 + 3.7; x = nx;
  }
  return s;
}
const ISLANDS = [[-120,-900,900,620],[620,-1350,620,430],[-950,-1500,560,360],[350,820,720,470],[-620,1250,820,640],[1250,1500,560,380],[2350,-900,820,640],[2700,900,640,470],[-2300,700,800,600],[-2500,-1100,640,420],[150,2600,900,700],[-1800,2500,600,400],[1900,2700,640,420],[300,-2900,760,520],[-1700,-2900,560,360],[1900,-2500,480,320]];
export function height(x, z) {
  const r2 = x * x + z * z;
  if (r2 < 4200 * 4200) {
    if (!ISLANDS.some(i => (x - i[0]) ** 2 + (z - i[1]) ** 2 < (i[2] * 1.3) ** 2)) return -60;
    const wx = x + fbm(x / 420, z / 420, 4) * 330, wz = z + fbm(x / 420 + 40, z / 420 - 12, 4) * 330;
    const rg = ridged(x / 520, z / 520, 6);
    let h = -60;
    for (const i of ISLANDS) {
      const d = Math.hypot(wx - i[0], wz - i[1]) / i[2];
      if (d >= 1) continue;
      const k = 1 - d, s = k * k * (3 - 2 * k);
      h = Math.max(h, -60 + i[3] * (Math.min(1, s * 7) * 0.16 + Math.pow(s, 1.25) * (0.42 + rg * 0.95)) + Math.min(1, s * 9) * 45);
    }
    return h;
  }
  const r = Math.sqrt(r2);
  if (r < 7600) return -60;
  const open = Math.min(1, Math.max(0, (Math.abs(Math.atan2(x, -z)) - 0.35) / 0.5));
  const ramp = Math.min(1, (r - 7600) / 2600) * Math.max(0, 1 - Math.max(0, r - 12500) / 3000);
  return -60 + ramp * open * Math.max(0, vnoise(x / 3600 + 9, z / 3600) - 0.22) * 1.5 * (250 + 1500 * ridged(x / 2600, z / 2600, 6));
}
