import * as THREE from 'three';
import { NOISE, SKY } from './glsl.js';
import { U } from './world.js';
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), tri = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); tri.frustumCulled = false;
export const VS = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export const pass = (fs, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: 'varying vec2 vUv;' + fs, depthTest: false, depthWrite: false });
export function blit(r, mat, target) { tri.material = mat; r.setRenderTarget(target); r.render(tri, cam); }
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
const u = v => ({ value: v });
export class Post {
  constructor(r) {
    this.r = r; this.main = rt(4, 4, { depthBuffer: true, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.hdr = rt(4, 4); this.heat = rt(4, 4); this.mips = Array.from({ length: 6 }, () => rt(4, 4));
    this.comp = pass(NOISE + SKY + `uniform sampler2D t,tD;uniform mat4 uInv;uniform vec3 uCam;uniform float uTime;
      vec3 clouds(vec3 d,vec3 c){if(d.y<.012)return c;float t=(2600.-uCam.y)/d.y;vec2 p=(uCam.xz+d.xz*t)*.00017+vec2(uTime*.0012,0);
       vec2 q=p+.55*vec2(fbm(p*1.7,3),fbm(p*1.7+31.,3));float n=fbm(q*vec2(1.1,2.1),6),n2=fbm((q+uSun.xz*.09)*vec2(1.1,2.1),4);
       float cov=smoothstep(.46,.72,n);float lit=clamp(.5+(n-n2)*5.,0.,1.);float mu=max(dot(d,uSun),0.);
       vec3 cl=mix(vec3(.23,.21,.28),vec3(1.15,.66,.42),lit*(.45+.55*mu))+vec3(1.,.5,.2)*pow(mu,14.)*(1.-cov)*1.5;
       return mix(c,cl,cov*.85*smoothstep(.012,.16,d.y));}
      void main(){float z=texture2D(tD,vUv).r;vec3 c=texture2D(t,vUv).rgb;
      if(z>=1.){vec4 p=uInv*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(p.xyz/p.w-uCam);c=clouds(d,skyBase(d))+vec3(1.,.72,.42)*22.*smoothstep(.99977,.99986,dot(d,uSun));}
      gl_FragColor=vec4(min(c,60.),1.);}`, { ...U, t: u(this.main.texture), tD: u(this.main.depthTexture), uInv: u(new THREE.Matrix4()), uCam: u(new THREE.Vector3()) });
    this.down = pass(`uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){float w=(2.-abs(float(i)))*(2.-abs(float(j)))/16.;vec3 s=texture2D(t,vUv+vec2(i,j)*px).rgb;if(th>0.){float m=max(s.r,max(s.g,s.b));s*=max(0.,m-th)/max(m,1e-3);s=s/(1.+m*.03);}c+=s*w;}gl_FragColor=vec4(c,1.);}`, { t: u(null), px: u(new THREE.Vector2()), th: u(0) });
    this.up = pass(`uniform sampler2D t;uniform vec2 px;void main(){vec3 c=vec3(0);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)c+=texture2D(t,vUv+vec2(i,j)*px).rgb*(2.-abs(float(i)))*(2.-abs(float(j)))/16.;gl_FragColor=vec4(c*.85,1.);}`, { t: u(null), px: u(new THREE.Vector2()) });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.fin = pass(NOISE + `uniform sampler2D t,tB,tH;uniform float uTime;
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      void main(){float h=min(texture2D(tH,vUv).r,1.2);vec2 o=(vec2(fbm(vUv*vec2(70.,42.)+vec2(0,-uTime*5.),3),fbm(vUv*vec2(70.,42.)+vec2(9,-uTime*5.5),3))-.44)*h*.014;
      vec3 c=texture2D(t,vUv+o).rgb+texture2D(tB,vUv+o).rgb*.085;vec2 q=vUv-.5;c*=1.-dot(q,q)*.55;c=aces(c*1.05);c=pow(c,vec3(1./2.2));c+=(h21(vUv*800.+fract(uTime))-.5)*.012;gl_FragColor=vec4(c,1.);}`, { t: u(this.hdr.texture), tB: u(this.mips[0].texture), tH: u(this.heat.texture), uTime: U.uTime });
  }
  size(w, h) { this.main.setSize(w, h); this.hdr.setSize(w, h); this.heat.setSize(w >> 2, h >> 2); this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); }
  render(scene, camera, fire) {
    const r = this.r; r.autoClear = true; r.setRenderTarget(this.main); r.render(scene, camera);
    const c = this.comp.uniforms; c.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); c.uCam.value.copy(camera.position);
    blit(r, this.comp, this.hdr);
    r.autoClear = false; fire.draw(r, camera, this.hdr, this.main.depthTexture, false);
    r.setRenderTarget(this.heat); r.setClearColor(0, 0); r.clear(); fire.draw(r, camera, this.heat, this.main.depthTexture, true);
    r.autoClear = true; let src = this.hdr;
    this.mips.forEach((m, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.th.value = i ? 0 : 1.6; blit(r, this.down, m); src = m; });
    r.autoClear = false; for (let i = 5; i > 0; i--) { const s = this.mips[i]; this.up.uniforms.t.value = s.texture; this.up.uniforms.px.value.set(1 / s.width, 1 / s.height); blit(r, this.up, this.mips[i - 1]); }
    blit(r, this.fin, null); r.autoClear = true;
  }
}
