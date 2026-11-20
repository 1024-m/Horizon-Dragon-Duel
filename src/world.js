import * as THREE from 'three';
import { height, INNER } from '../shared/world.js';
import { NOISE, SKY } from './glsl.js';
export const SUN = new THREE.Vector3(0.12, 0.15, -1).normalize();
export const U = { uSun: { value: SUN }, uTime: { value: 0 }, uFire: { value: [new THREE.Vector4(0, -999, 0, 0), new THREE.Vector4(0, -999, 0, 0)] }, uFireC: { value: [new THREE.Vector3(1, .36, .09), new THREE.Vector3(.18, .45, 1)] } };
const FIRE = `uniform vec4 uFire[2];uniform vec3 uFireC[2];vec3 fireLight(vec3 p,vec3 n){vec3 c=vec3(0);for(int i=0;i<2;i++){vec3 l=uFire[i].xyz-p;float d2=dot(l,l);c+=uFire[i].w*uFireC[i]*max(.15,dot(n,normalize(l)))*2200./(d2+900.);}return c;}`;
function grid(N, ext, hole) {
  const H = new Float32Array(N * N), pos = new Float32Array(N * N * 3), sh = new Float32Array(N * N), idx = [], c = 2 * ext / (N - 1);
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const x = -ext + i * c, z = -ext + j * c; H[k] = height(x, z); pos.set([x, H[k], z], k * 3); }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { // baked sun shadow
    let s = 1; if (H[k] > -30) for (let n = 1; n < 34; n++) {
      const t = n * 1.3, gi = Math.round(i + SUN.x * t), gj = Math.round(j + SUN.z * t); if (gi < 0 || gj < 0 || gi >= N || gj >= N) break;
      s = Math.min(s, 1 - Math.max(0, Math.min(1, (H[gj * N + gi] - (H[k] + SUN.y * t * c)) / (4 + t * c * 0.05)))); }
    sh[k] = s;
    if (i < N - 1 && j < N - 1 && Math.max(H[k], H[k + 1], H[k + N], H[k + N + 1]) > -50) {
      const x = pos[k * 3], z = pos[k * 3 + 2];
      if (!(hole && Math.abs(x) < hole && Math.abs(z) < hole)) idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('sh', new THREE.BufferAttribute(sh, 1)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
export function buildWorld(scene) {
  const mat = new THREE.ShaderMaterial({ uniforms: U,
    vertexShader: `attribute float sh;varying vec3 vP,vN;varying float vS;void main(){vP=position;vN=normal;vS=sh;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + SKY + FIRE + `varying vec3 vP,vN;varying float vS;
    float tri(vec3 p,vec3 w,int o){float s=0.;if(w.x>.04)s+=fbm(p.zy,o)*w.x;if(w.y>.04)s+=fbm(p.xz,o)*w.y;if(w.z>.04)s+=fbm(p.xy,o)*w.z;return s;}
    void main(){vec3 n=normalize(vN),w=pow(abs(n),vec3(6.));w/=w.x+w.y+w.z;w=max(w-.04,0.);w/=w.x+w.y+w.z;float dist=distance(cameraPosition,vP);
    float far=smoothstep(2600.,500.,dist);
    float e=1.6,a=tri(vP*.06,w,5);float a0=tri(vP*.06,w,3);vec3 g=vec3(tri((vP+vec3(e,0,0))*.06,w,3),tri((vP+vec3(0,e,0))*.06,w,3),tri((vP+vec3(0,0,e))*.06,w,3))-a0;
    float nr=smoothstep(700.,60.,dist),fd=.5;if(nr>0.){float f0=tri(vP*.5,w,2);fd=mix(.5,f0*1.2,nr);g+=nr*.5*(vec3(tri((vP+vec3(.3,0,0))*.5,w,2),tri((vP+vec3(0,.3,0))*.5,w,2),tri((vP+vec3(0,0,.3))*.5,w,2))-f0);}
    n=normalize(n-(g-dot(g,n)*n)*(3.2*far+.8));
    float big=fbm(vP.xz*.006,4),strata=fbm(vec2(vP.y*.07+big*5.,big*3.),4);
    vec3 rock=mix(vec3(.085,.07,.065),vec3(.26,.21,.175),strata*.6+a*.6-.1);
    vec3 grass=mix(vec3(.045,.06,.022),vec3(.12,.115,.04),a+big-.5);
    float gr=smoothstep(.62,.82,n.y+(a-.5)*.35)*smoothstep(380.,200.,vP.y+big*120.);
    vec3 c=mix(rock,grass,gr);c=mix(c,vec3(.62,.66,.74),smoothstep(.5,.75,n.y+(a-.5)*.4)*smoothstep(330.,470.,vP.y+(big-.5)*160.));
    c*=mix(.35,1.,smoothstep(0.,16.,vP.y+a*8.));
    c*=.6+.8*fd;float nl=max(dot(n,uSun),0.)*vS;
    vec3 L=vec3(1.,.58,.3)*4.2*nl+mix(vec3(.1,.085,.08),vec3(.24,.3,.43),n.y*.5+.5)*(.65+.5*a)+vec3(.4,.2,.1)*.25*max(dot(n,-uSun*vec3(1,0,1)),0.);
    c=c*(L+fireLight(vP,n));vec3 d=(vP-cameraPosition)/dist;gl_FragColor=vec4(applyFog(c,cameraPosition,d,dist),1.);}` });
  scene.add(new THREE.Mesh(grid(400, INNER), mat), new THREE.Mesh(grid(260, 16000, INNER - 200), mat));
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(70000, 70000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: U,
    vertexShader: `varying vec3 vP;void main(){vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: NOISE + SKY + FIRE + `varying vec3 vP;uniform float uTime;
    float wv(vec2 p){float t=uTime;return fbm(p*.012+vec2(t*.05,t*.03),4)*9.+fbm(p*.07-vec2(t*.22,-t*.16),4)*1.7+fbm(p*.4+vec2(t*.7,t*.5),3)*.22;}
    void main(){vec3 d=vP-cameraPosition;float dist=length(d);d/=dist;float e=mix(.5,14.,smoothstep(100.,4000.,dist)),f=1./(1.+dist*dist*1.2e-7);
    float h0=wv(vP.xz);vec3 n=normalize(vec3((h0-wv(vP.xz+vec2(e,0)))/e*.75*f,1.,(h0-wv(vP.xz+vec2(0,e)))/e*.75*f));
    float fr=.02+.98*pow(1.-max(dot(n,-d),0.),5.);vec3 r=reflect(d,n);r.y=abs(r.y);
    float gl=pow(max(dot(normalize(uSun-d),n),0.),mix(500.,90.,smoothstep(0.,6000.,dist)));
    vec3 c=mix(vec3(.008,.03,.042)+vec3(.0,.02,.02)*max(0.,h0-5.)*.25,skyBase(r),fr*.9)+vec3(1.,.5,.2)*gl*9.;
    c+=fireLight(vP,normalize(n+vec3(0,.5,0)))*.09;
    gl_FragColor=vec4(applyFog(c,cameraPosition,d,dist),1.);}` }));
  sea.frustumCulled = false; scene.add(sea); return sea;
}
