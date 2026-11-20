import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { U } from './world.js';
import { pass, blit, rt } from './post.js';
import * as F from '../shared/flight.js';
const u = v => ({ value: v });
// Flame footage: a small 2D combustion solver (buoyancy-free, expanding, vortical) baked on the GPU into an 8x8 flipbook.
function bake(r, seed) {
  const N = 192, T = 192, px = 1 / N, mk = () => rt(N, N);
  let V = [mk(), mk()], D = [mk(), mk()], P = [mk(), mk()]; const dv = mk(), cu = mk(), S = () => u(null);
  const h = `const float h=${px.toFixed(8)};`;
  const iv = pass(NOISE + `float q(vec2 p){return fbm(p*5.+${seed}.3,5);}void main(){float e=.01;float n=q(vUv);vec2 c=vec2(q(vUv+vec2(0,e))-n,n-q(vUv+vec2(e,0)))/e;vec2 d=vUv-.5;float r=length(d);gl_FragColor=vec4((c*.34+d*1.1)*smoothstep(.36,.06,r),0,1);}`, {});
  const id = pass(NOISE + `void main(){vec2 d=vUv-.5;float r=length(d)+(fbm(vUv*11.+${seed}.7,5)-.48)*.2;float k=smoothstep(.17,.06,r)*smoothstep(.3,.55,fbm(vUv*15.+${seed}.1,5)+.2);gl_FragColor=vec4(k,0,k,1);}`, {});
  const adv = pass(`uniform sampler2D tV,tQ;uniform float dt,k;void main(){vec2 p=vUv-dt*texture2D(tV,vUv).xy;vec4 c=texture2D(tQ,p);gl_FragColor=c*k;}`, { tV: S(), tQ: S(), dt: u(0), k: u(1) });
  const curl = pass(h + `uniform sampler2D tV;void main(){gl_FragColor=vec4((texture2D(tV,vUv+vec2(h,0)).y-texture2D(tV,vUv-vec2(h,0)).y-texture2D(tV,vUv+vec2(0,h)).x+texture2D(tV,vUv-vec2(0,h)).x)/(2.*h));}`, { tV: S() });
  const force = pass(NOISE + h + `uniform sampler2D tV,tC,tQ;uniform float dt,time;void main(){float c=texture2D(tC,vUv).r;vec2 g=vec2(abs(texture2D(tC,vUv+vec2(h,0)).r)-abs(texture2D(tC,vUv-vec2(h,0)).r),abs(texture2D(tC,vUv+vec2(0,h)).r)-abs(texture2D(tC,vUv-vec2(0,h)).r));g/=length(g)+1e-3;
    float t=texture2D(tQ,vUv).r;vec2 n=vec2(fbm(vUv*13.+time*2.,3),fbm(vUv*13.+50.-time*2.,3))-.44;
    vec2 v=texture2D(tV,vUv).xy+dt*(vec2(g.y,-g.x)*c*h*9.+n*t*7.);gl_FragColor=vec4(clamp(v,-3.,3.),0,1);}`, { tV: S(), tC: S(), tQ: S(), dt: u(0), time: u(0) });
  const div = pass(h + `uniform sampler2D tV,tQ;uniform float ex;void main(){gl_FragColor=vec4((texture2D(tV,vUv+vec2(h,0)).x-texture2D(tV,vUv-vec2(h,0)).x+texture2D(tV,vUv+vec2(0,h)).y-texture2D(tV,vUv-vec2(0,h)).y)/(2.*h)-ex*texture2D(tQ,vUv).r);}`, { tV: S(), tQ: S(), ex: u(0) });
  const jac = pass(h + `uniform sampler2D tP,tD;void main(){float s=texture2D(tP,vUv+vec2(h,0)).r+texture2D(tP,vUv-vec2(h,0)).r+texture2D(tP,vUv+vec2(0,h)).r+texture2D(tP,vUv-vec2(0,h)).r;gl_FragColor=vec4((s-texture2D(tD,vUv).r*h*h)*.25);}`, { tP: S(), tD: S() });
  const grad = pass(h + `uniform sampler2D tV,tP;void main(){vec2 g=vec2(texture2D(tP,vUv+vec2(h,0)).r-texture2D(tP,vUv-vec2(h,0)).r,texture2D(tP,vUv+vec2(0,h)).r-texture2D(tP,vUv-vec2(0,h)).r)/(2.*h);gl_FragColor=vec4(texture2D(tV,vUv).xy-g,0,1);}`, { tV: S(), tP: S() });
  const burn = pass(`uniform sampler2D tQ;uniform float dt;void main(){vec4 q=texture2D(tQ,vUv);float t=q.r;q.r=max(0.,t-dt*(.28+.75*t));q.g=q.g*(1.-dt*.35)+dt*t*1.7;gl_FragColor=q;}`, { tQ: S(), dt: u(0) });
  const out = pass(`uniform sampler2D tQ;void main(){vec4 q=texture2D(tQ,vUv);vec2 d=abs(vUv-.5)*2.;float e=smoothstep(1.,.82,max(d.x,d.y));gl_FragColor=vec4(clamp(q.r,0.,1.)*e,clamp(q.g,0.,1.)*e,0.,1.);}`, { tQ: S() });
  const atlas = new THREE.WebGLRenderTarget(T * 8, T * 8, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  blit(r, iv, V[0]); blit(r, id, D[0]); r.setRenderTarget(P[0]); r.clear();
  const ac = r.autoClear; r.autoClear = false; const dt = 0.011;
  for (let f = 0; f < 64; f++) {
    out.uniforms.tQ.value = D[0].texture; atlas.viewport.set((f % 8) * T, (f >> 3) * T, T, T); blit(r, out, atlas);
    for (let k = 0; k < 2; k++) {
      const st = (m, o, t) => { for (const n in o) m.uniforms[n].value = o[n]?.texture ?? o[n]; blit(r, m, t); };
      const tm = (f * 2 + k) * dt;
      st(adv, { tV: V[0], tQ: V[0], dt, k: Math.exp(-dt * 1.0) }, V[1]); V.reverse();
      st(curl, { tV: V[0] }, cu); st(force, { tV: V[0], tC: cu, tQ: D[0], dt, time: tm + seed }, V[1]); V.reverse();
      st(div, { tV: V[0], tQ: D[0], ex: 2.2 * Math.exp(-tm * 2.5) }, dv);
      for (let n = 0; n < 20; n++) { st(jac, { tP: P[0], tD: dv }, P[1]); P.reverse(); }
      st(grad, { tV: V[0], tP: P[0] }, V[1]); V.reverse();
      st(adv, { tV: V[0], tQ: D[0], dt, k: 1 }, D[1]); D.reverse(); st(burn, { tQ: D[0], dt }, D[1]); D.reverse();
    }
  }
  atlas.viewport.set(0, 0, T * 8, T * 8); r.setRenderTarget(null); r.autoClear = ac;
  [...V, ...D, ...P, dv, cu].forEach(t => t.dispose()); return atlas;
}
const MAX = 2600, R = Math.random, rs = () => R() * 2 - 1;
export class Fire {
  constructor(r) {
    this.atlas = [bake(r, 3), bake(r, 17)]; this.ps = []; this.scene = new THREE.Scene();
    const g = this.g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.a = [at('iP', 4), at('iA', 4), at('iV', 4)];
    this.U = { tA: u(this.atlas[0].texture), tB: u(this.atlas[1].texture), tD: u(null), uRes: u(new THREE.Vector2()), uNF: u(new THREE.Vector2()), uHeat: u(0), uSun: U.uSun };
    this.m = new THREE.ShaderMaterial({ uniforms: this.U, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 iP,iA,iV;varying vec2 vU;varying vec4 vA;varying float vZ,vW,vT;void main(){vT=iV.w<0.?1.:0.;vec4 v=viewMatrix*vec4(iP.xyz,1.);vec2 p=position.xy;float c=cos(iA.y),s=sin(iA.y);
       vec2 o=p*iP.w;if(iA.z<1.5){o=mat2(c,s,-s,c)*o;vec2 sv=(viewMatrix*vec4(iV.xyz,0.)).xy;float l=length(sv);if(l>.01){sv/=l;o+=sv*dot(o,sv)*min(.75,l*abs(iV.w));}}
       else{vec2 sv=(viewMatrix*vec4(iV.xyz,0.)).xy;float l=length(sv)+1e-4;sv/=l;o=sv*p.x*(iP.w+min(l*.014,1.6))+vec2(-sv.y,sv.x)*p.y*iP.w;}
       v.xy+=o;vZ=-v.z;vW=iP.w;vU=uv;vA=iA;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `uniform sampler2D tA,tB,tD;uniform vec2 uRes,uNF;uniform float uHeat;uniform vec3 uSun;varying vec2 vU;varying vec4 vA;varying float vZ,vW,vT;
       vec2 fr(float f){vec2 o=vec2(mod(f,8.),floor(f/8.));vec2 q=(o+clamp(vU,.01,.99))/8.;return fract(vA.z)>.15?texture2D(tA,q).rg:texture2D(tB,q).rg;}
       vec3 bb(float t){return vT>.5?vec3(.12*pow(t,3.6)+.3*pow(t,7.),.36*pow(t,1.7)+.26*pow(t,6.),1.1*pow(t,1.05)):vec3(pow(t,1.15),.47*pow(t,2.3),.16*pow(t,4.6));}
       void main(){float z=texture2D(tD,gl_FragCoord.xy/uRes).r,lz=uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));float soft=clamp((lz-vZ)/(vW*.3+.4),0.,1.)*smoothstep(1.,7.,vZ);if(soft<=0.)discard;
       if(vA.z>1.5){if(uHeat>.5)discard;vec2 d=vU-.5;float k=smoothstep(.5,0.,length(d));k*=k*(1.-vA.x);gl_FragColor=vec4((vT>.5?vec3(.25,.55,1.):vec3(1.,.34,.07))*16.*k*soft*vA.w,0.);return;}
       float f=vA.x*62.;vec2 q=mix(fr(floor(f)),fr(floor(f)+1.),fract(f));
       if(uHeat>.5){gl_FragColor=vec4(vA.z<.5?(q.r+q.g)*.4*soft:0.);return;}
       float fade=smoothstep(1.,.7,vA.x);
       if(vA.z>.5){float a=q.g*vA.w*soft*fade;vec3 s=mix(vec3(.022,.02,.02),vec3(.17,.105,.075),smoothstep(.15,.7,q.g)*.5);s+=bb(q.r*.8)*1.2;gl_FragColor=vec4(s*a,a);return;}
       float T=clamp(q.r*1.25*vA.w,0.,1.12);vec3 e=bb(T)*(1.2+15.*T*T)*smoothstep(0.,.12,q.r);
       float a=clamp(q.g*.5+T*.34,0.,.85)*fade*soft;e*=smoothstep(1.,.85,vA.x)*soft*.5;gl_FragColor=vec4(e+vec3(.02,.012,.01)*a,a);}` });
    const mesh = new THREE.Mesh(g, this.m); mesh.frustumCulled = false; this.scene.add(mesh);
  }
  add(p) { if (this.ps.length < MAX) this.ps.push(p); }
  // one frame of breath, emitted along the segment the mouth travelled
  breath(e, m0, m1, dir, vel, dt, team = 0) {
    e.acc = (e.acc || 0) + dt; const n = Math.floor(e.acc * 230); e.acc -= n / 230; e.ph = (e.ph || 0) + dt;
    const surge = 0.98 + 0.03 * Math.sin(e.ph * 9);
    for (let i = 0; i < n; i++) {
      const k = (i + R()) / n, o = m0.clone().lerp(m1, k).addScaledVector(dir, -6), a = (1 - k) * dt, sp = new THREE.Vector3(rs(), rs(), rs()).normalize().multiplyScalar(Math.sqrt(R())), w = new THREE.Vector3(rs(), rs(), rs());
      const base = { team, o, d: dir.clone(), v: vel.clone().multiplyScalar(F.INHERIT), sp, w, t: a - dt, rot: R() * 6.283, rv: rs() * 1.4 };
      this.add({ ...base, k: 0, L: F.PUFF_LIFE * (0.62 + R() * 0.5), jet: surge * (0.86 + R() * 0.2), s: 0.8 + R() * 0.55, h: 0.9 + R() * 0.25 });
      if (R() < 0.12) this.add({ ...base, k: 1, delay: 0.5 + R() * 0.45, L: 2.6 + R() * 1.3, jet: surge * 0.95, s: 1.25 + R() * 0.5, h: 0.42 });
      if (R() < 0.15) this.add({ ...base, k: 2, L: 0.8 + R() * 1.5, jet: 0.45 + R() * 0.65, s: 0.16 + R() * 0.26, h: 0.5 + R() });
    }
  }
  smolder(p, vel, n, big, team = 0) { for (let i = 0; i < n; i++) { const o = new THREE.Vector3(p.x + rs() * 5, p.y + rs() * 2.5, p.z + rs() * 5); this.ps.length < MAX && this.ps.push({ team, free: 1, o, v: vel.clone().multiplyScalar(0.5 + R() * 0.3), k: R() < 0.45 ? 2 : R() < 0.6 ? 1 : 0, L: 0.6 + R() * (big ? 1.6 : 0.8), s: 1, t: 0, rot: R() * 6.283, rv: rs(), h: 0.75, w: new THREE.Vector3(rs(), rs(), rs()), z: big ? 11 : 6 }); } }
  step(dt, camera) {
    const cd = camera.getWorldDirection(new THREE.Vector3()), cp = camera.position, out = [];
    for (const p of this.ps) {
      p.t += dt; const life = p.delay ? (p.t - p.delay) / p.L : p.t / p.L; if (life >= 1) continue; out.push(p); if (life < 0) { p.vis = 0; continue; }
      p.vis = 1; const t = p.t; let x, y, z, S, g = p.vv || (p.vv = [0, 0, 0]);
      if (p.free) { const d = (1 - Math.exp(-1.2 * t)) / 1.2; x = p.o.x + p.v.x * d + p.w.x * t * 4; y = p.o.y + p.v.y * d + t * 3; z = p.o.z + p.v.z * d + p.w.z * t * 4; S = p.k === 2 ? 0.3 : p.z * (0.5 + t); g[0] = p.v.x; g[1] = p.v.y; g[2] = p.v.z; }
      else {
        const tt = Math.min(t, 1.5), D = F.jetD(t) * p.jet, ra = F.puffR(tt), sr = ra * (p.k === 2 ? 0.95 : 0.46) * (1 - Math.exp(-tt * 5)), tw = Math.min(1, t) * ra * 0.22, iv = (1 - Math.exp(-0.16 * t)) / 0.16;
        x = p.o.x + p.v.x * iv + p.d.x * D + p.sp.x * sr + Math.sin(t * 9 + p.rot * 3) * p.w.x * tw; y = p.o.y + p.v.y * iv + p.d.y * D + p.sp.y * sr + Math.sin(t * 8 + p.rot * 5) * p.w.y * tw + t * t * (p.k === 1 ? 2.2 : 1.2); z = p.o.z + p.v.z * iv + p.d.z * D + p.sp.z * sr + Math.sin(t * 10 + p.rot * 2) * p.w.z * tw;
        S = p.k === 2 ? p.s : (4.4 + (ra - 1.2) * 2.3 + (p.k ? t * 2.5 : 0)) * p.s; const sp = F.JET * Math.exp(-F.DRAG * t);
        g[0] = p.v.x * 0.25 + p.d.x * sp; g[1] = p.v.y * 0.25 + p.d.y * sp; g[2] = p.v.z * 0.25 + p.d.z * sp;
      }
      p.x = x; p.y = y; p.z2 = z; p.S = S; p.l = life; p.dep = (x - cp.x) * cd.x + (y - cp.y) * cd.y + (z - cp.z) * cd.z;
    }
    this.ps = out; const vis = out.filter(p => p.vis && p.dep > 0).sort((a, b) => b.dep - a.dep), [A, B, C] = this.a; let n = 0;
    for (const p of vis) {
      const r = p.rot + p.rv * p.t;
      A.array.set([p.x, p.y, p.z2, p.S], n * 4); B.array.set([p.l, r, p.k + (p.rot > 3.1416 ? 0.3 : 0), p.h], n * 4); C.array.set([p.vv[0], p.vv[1], p.vv[2], (p.k ? 0.002 : 0.005) * (p.team ? -1 : 1)], n * 4); n++;
    }
    this.g.instanceCount = n; A.needsUpdate = B.needsUpdate = C.needsUpdate = true;
  }
  draw(r, camera, target, depth, heat) { this.U.tD.value = depth; this.U.uRes.value.set(target.width, target.height); this.U.uNF.value.set(camera.near, camera.far); this.U.uHeat.value = heat ? 1 : 0; r.setRenderTarget(target); r.render(this.scene, camera); }
}
