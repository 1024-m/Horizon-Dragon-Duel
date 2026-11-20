// All synthesized. A small room reverb, stereo for the rival, no samples.
let c, out, verb, wind, fire = [], last = [0, 0];
const buf = (sec, f) => { const b = c.createBuffer(1, Math.floor(c.sampleRate * sec), c.sampleRate), d = b.getChannelData(0); f(d); return b; };
let WHITE, BROWN, PINK, CRACK;
const src = (b, loop = true) => { const s = c.createBufferSource(); s.buffer = b; s.loop = loop; return s; };
const filt = (type, f, q = .7) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
const gain = v => { const g = c.createGain(); g.gain.value = v; return g; };
export function init() {
  if (c) { if (c.state !== 'running') c.resume(); return; }
  c = new AudioContext(); out = c.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 5; const m = gain(.8); out.connect(m).connect(c.destination);
  WHITE = buf(4, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  BROWN = buf(6, d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });
  PINK = buf(5, d => { let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = .997 * b0 + w * .029; b1 = .985 * b1 + w * .032; b2 = .95 * b2 + w * .048; d[i] = (b0 + b1 + b2 + w * .02) * 2.2; } });
  CRACK = buf(3, d => { for (let i = 0; i < d.length; i++) if (Math.random() < .0016) { const a = Math.random() ** 2, n = 40 + Math.random() * 260; for (let k = 0; k < n && i + k < d.length; k++) d[i + k] += (Math.random() * 2 - 1) * a * Math.exp(-k / (n / 5)); } });
  verb = c.createConvolver(); verb.buffer = (() => { const b = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); } return b; })(); verb.connect(gain(.22)).connect(out);
  // wind: two layers, a low rumble and a whistling band that rises with speed
  const wl = src(BROWN), wh = src(PINK), wlf = filt('lowpass', 220), whf = filt('bandpass', 700, 1.1); wind = { lo: gain(0), hi: gain(0), whf };
  wl.connect(wlf).connect(wind.lo).connect(out); wh.connect(whf).connect(wind.hi).connect(out); wl.start(); wh.start(0, 1.3);
  for (let i = 0; i < 2; i++) { // a fire voice per dragon: deep roar, mid-band breath, hiss, crackle
    const pan = c.createStereoPanner(), bus = gain(0), flut = gain(1), mk = (b, type, f, q, v) => { const s = src(b), fl = filt(type, f, q), g = gain(v); s.connect(fl).connect(g).connect(flut); s.start(0, Math.random() * 2); return fl; };
    const lo = mk(BROWN, 'lowpass', 320, .8, 1.5), mid = mk(PINK, 'bandpass', 650, .6, .55); mk(WHITE, 'bandpass', 3200, .8, .05); mk(CRACK, 'highpass', 1200, .5, .9);
    // flutter: slow noise shaping the amplitude so the roar breathes instead of droning
    const lfo = src(buf(4, d => { let v = 0; for (let k = 0; k < d.length; k++) { if (k % 900 === 0) v = Math.random(); d[k] = v; } })), lg = gain(.35), lf = filt('lowpass', 7); lfo.connect(lf).connect(lg).connect(flut.gain); lfo.start(); flut.gain.value = .8;
    flut.connect(bus).connect(pan); pan.connect(out); pan.connect(verb); fire.push({ bus, pan, lo, mid });
  }
}
export function frame(speed, lv, pan = 0) {
  if (!c) return; const t = c.currentTime, s = Math.max(0, (speed - 40) / 120);
  wind.lo.gain.setTargetAtTime(.05 + s * s * .3, t, .3); wind.hi.gain.setTargetAtTime(s * s * .05, t, .3); wind.whf.frequency.setTargetAtTime(500 + s * 900, t, .3);
  fire[1].pan.pan.setTargetAtTime(pan, t, .05);
  fire.forEach((f, i) => { const v = lv[i]; if (v > .5 && last[i] <= .5) ignite(f, i ? pan : 0, i ? Math.max(.25, v) : 1); last[i] = v; f.bus.gain.setTargetAtTime(v * .55, t, v > last[i] ? .04 : .12); f.lo.frequency.setTargetAtTime(240 + v * 220, t, .1); f.mid.frequency.setTargetAtTime(520 + v * 260, t, .1); });
}
function ignite(f, pan, v) { // the intake gulp and whoomp as the flame catches
  const t = c.currentTime, s = src(BROWN, false), fl = filt('lowpass', 120, 1.2), g = gain(0), p = c.createStereoPanner(); p.pan.value = pan;
  fl.frequency.setValueAtTime(90, t); fl.frequency.exponentialRampToValueAtTime(1400, t + .09); fl.frequency.exponentialRampToValueAtTime(300, t + .55);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 1.6, t + .05); g.gain.exponentialRampToValueAtTime(.001, t + .7);
  s.connect(fl).connect(g).connect(p); p.connect(out); p.connect(verb); s.start(t, Math.random()); s.stop(t + .8);
}
// one downstroke: a heavy cloth thump with a low body and a short membrane snap
export function flap(v, pan = 0) {
  if (!c || v < .015) return; const t = c.currentTime + .02, p = c.createStereoPanner(); p.pan.value = pan; p.connect(out); p.connect(verb);
  const n = src(PINK, false), lp = filt('lowpass', 160, 1.1), g = gain(0);
  lp.frequency.setValueAtTime(110, t); lp.frequency.linearRampToValueAtTime(380, t + .11); lp.frequency.exponentialRampToValueAtTime(120, t + .45);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 1.5, t + .1); g.gain.exponentialRampToValueAtTime(.001, t + .55);
  n.connect(lp).connect(g).connect(p); n.start(t, Math.random() * 3); n.stop(t + .6);
  const o = c.createOscillator(), og = gain(0); o.frequency.setValueAtTime(62, t + .05); o.frequency.exponentialRampToValueAtTime(38, t + .3); og.gain.setValueAtTime(0, t + .05); og.gain.linearRampToValueAtTime(v * .45, t + .09); og.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(og).connect(p); o.start(t + .05); o.stop(t + .4);
  const sn = src(WHITE, false), bp = filt('bandpass', 1100, 2), sg = gain(0); sg.gain.setValueAtTime(0, t + .1); sg.gain.linearRampToValueAtTime(v * .12, t + .115); sg.gain.exponentialRampToValueAtTime(.001, t + .2); sn.connect(bp).connect(sg).connect(p); sn.start(t + .1, Math.random() * 3); sn.stop(t + .25);
}
let hitT = 0;
export function hit(why, me) { // sizzle when burned, a dull crunch for rock or collision
  if (!c) return; const t = c.currentTime; if (why === 'fire' && t - hitT < .18) return; hitT = t; const v = me ? 1 : .45;
  if (why === 'fire') { const s = src(CRACK, false), hp = filt('highpass', 1800), g = gain(0); g.gain.setValueAtTime(v * 1.4, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); s.connect(hp).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + .4); return; }
  const s = src(BROWN, false), lp = filt('lowpass', 600, 1), g = gain(0); g.gain.setValueAtTime(v * 2.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .7); s.connect(lp).connect(g); g.connect(out); g.connect(verb); s.start(t, Math.random()); s.stop(t + .8);
}
function tone(fs, dur, v) { const t = c.currentTime; fs.forEach((f, i) => { const o = c.createOscillator(), o2 = c.createOscillator(), g = gain(0), lp = filt('lowpass', 900); o.type = o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 1.004; const s = t + i * .02; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + .25); g.gain.setTargetAtTime(0, s + dur * .5, dur * .25); o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(out); g.connect(verb); o.start(s); o2.start(s); o.stop(s + dur * 1.6); o2.stop(s + dur * 1.6); }); }
export function horn() { if (c) tone([73.4, 110, 146.8], 2.2, .045); } // low brass fifth for the countdown
export function end(win) { if (c) tone(win ? [98, 146.8, 196, 246.9] : [73.4, 87.3, 110], 3, .05); }
