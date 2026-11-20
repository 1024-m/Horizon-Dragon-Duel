export const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p,int o){float s=0.,a=.5;for(int i=0;i<8;i++){if(i>=o)break;s+=a*vn(p);p=mat2(1.62,1.22,-1.22,1.62)*p+7.3;a*=.5;}return s;}
`;
export const SKY = `
uniform vec3 uSun;
vec3 skyBase(vec3 d){
  float h=max(d.y,0.),mu=dot(d,uSun),az=.5+.5*mu;
  vec3 hor=mix(vec3(.30,.34,.46),vec3(1.25,.60,.27),pow(az,3.5));
  vec3 zen=mix(vec3(.055,.13,.29),vec3(.13,.2,.36),az);
  vec3 c=mix(hor,zen,1.-exp(-h*4.2));
  float m=max(mu,0.);
  return c+vec3(1.,.5,.2)*(.28*pow(m,7.)+.6*pow(m,60.)+1.6*pow(m,700.));
}
vec3 fogCol(vec3 d){return skyBase(normalize(vec3(d.x,max(d.y,.015),d.z)));}
vec3 applyFog(vec3 c,vec3 cam,vec3 d,float dist){
  float b=.0011,k=d.y*b;k=abs(k)<1e-7?1e-7:k;
  float od=.000115*exp(-max(cam.y,0.)*b)*(1.-exp(-dist*k))/k;
  return mix(c,fogCol(d),1.-exp(-max(od,0.)));
}
`;
