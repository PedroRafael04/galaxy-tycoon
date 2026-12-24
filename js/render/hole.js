// Buraco negro estelar visto de perto.
//
// É um passe sobre a cena pronta: para cada pixel, segue o raio de luz pela métrica de Schwarzschild e lê a cena no ponto do céu de onde
// ele realmente veio. Por isso, as estrelas, as nebulosas e a companheira que aparecem distorcidas são as mesmas que estão ali atrás.
// Nas fotos da ficha não há cena por trás, e o fundo é um campo de estrelas inventado.
import * as THREE from 'three';
import { ACCRETION } from './glsl.js';
import { starFrame, starRadius } from './star-body.js';
import { isco } from '../stellar/binary.js';

const val = (value) => ({ value }), OUT = 15, REACH = 40; // em raios de Schwarzschild: borda do disco e distância em que o raio começa a ser seguido
const uniforms = () => ({ tDiffuse: val(null), uScene: val(1), uCamRot: val(new THREE.Matrix3()), uCam: val(new THREE.Vector3(0, 0, 30)), uTan: val(new THREE.Vector2(1, 1)), uPx: val(1), uTime: val(0), uRin: val(3), uRout: val(OUT), uTemp: val(16000), uDiskI: val(0), uSeed: val(0) });

export const LENS = {
  uniforms: uniforms(),
  vertexShader: /* glsl */`uniform mat3 uCamRot; uniform vec2 uTan; varying vec3 vD; varying vec2 vUv;
void main(){ vUv=position.xy*.5+.5; vD=uCamRot*vec3(position.xy*uTan,-1.); gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: /* glsl */`
varying vec3 vD; varying vec2 vUv; uniform sampler2D tDiffuse; uniform mat3 uCamRot; uniform vec3 uCam; uniform vec2 uTan;
uniform float uScene,uPx,uTime,uRin,uRout,uTemp,uDiskI,uSeed;${ACCRETION}
// Fundo na direção v. Fora da tela não há cena para ler: a imagem é espelhada, e a emenda se perde na distorção.
vec3 back(vec3 v){
  if(uScene>.5){ vec3 c=v*uCamRot; vec2 s=c.xy/max(abs(c.z),.02)/uTan*.5+.5; if(c.z>0.) s=1.-s; return texture2D(tDiffuse,abs(mod(s+1.,2.)-1.)).rgb; }
  vec3 c=mix(vec3(.05,.06,.12),vec3(.16,.09,.07),fbm(v.yz*2.+uSeed+3.))*pow(fbm(v.xy*2.6+v.z*2.+uSeed),2.)*1.5;
  for(int l=0;l<3;l++){ float s=14.*pow(1.9,float(l)); vec3 p=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*v*s+uSeed+float(l)*19.,i=floor(p),h=h33(i),f=fract(p)-.5; float r=length(f-(h-.5)*.8), w=max(.03,s/uPx);
    c+=step(.8,h.x)*mix(vec3(1.,.75,.5),vec3(.6,.75,1.),h.y)*exp(-r*r/(w*w))*(.12+2.4*pow(h.z,7.)); }
  return c; }
void main(){
  vec3 d=normalize(vD),o=uCam; float R=length(o),tc=-dot(o,d); vec3 cl=o+d*tc; float b=length(cl); vec3 raw=uScene>.5?texture2D(tDiffuse,vUv).rgb:vec3(0.);
  vec3 v=d,glow=vec3(0.); float a=0.; bool cap=false; const float reach=float(${REACH});
  if(b<reach&&(tc>0.||R<reach)){
    vec3 p=o; if(R>reach) p=o+d*(tc-sqrt(max(reach*reach-b*b,0.)));
    vec3 hv=cross(p,v); float h2=dot(hv,hv);
    for(int i=0;i<190;i++){
      float r=length(p); if(r<1.01){ cap=true; break; } if(r>reach*1.02&&dot(p,v)>0.) break;
      float dt=clamp(.13*(r-.85),.03,3.2); if(p.z*v.z<0.) dt=min(dt,max(abs(p.z/v.z)*1.02,.04));
      vec3 vh=v-.75*h2*p/pow(r,5.)*dt,q=p+vh*dt; float rq=length(q); v=vh-.75*h2*q/pow(max(rq,.5),5.)*dt;
      if(uDiskI>0.&&p.z*q.z<=0.&&p.z!=q.z){ vec4 c=disk(mix(p,q,p.z/(p.z-q.z)),v); glow+=(1.-a)*c.rgb; a+=(1.-a)*c.a; }
      p=q; if(a>.985) break; }
    if(!cap&&R>reach) v=normalize(normalize(v)-normalize(cl)*2./max(b,1.)*(1.-sqrt(max(0.,1.-b*b/(reach*reach)))));   // o resto do desvio, fora da região seguida
  } else if(tc>0.) v=normalize(d-normalize(cl)*2./b);
  vec3 col=cap?vec3(0.):(b>6000.&&uScene>.5?raw:back(normalize(v)))*(1.-a); col+=glow;
  if(uDiskI>0.&&tc>0.){ float bpx=uPx/R; col+=bb(uTemp)*uDiskI*(.05*exp(-b/(uRout*.8))*(cap?0.:1.)+.8*(1.-smoothstep(.25,3.,bpx*uRout*.2))*exp(-b*b*bpx*bpx/6.)); }
  gl_FragColor=safe(vec4(col,1.)); }`,
};

/** Prepara os uniforms para um buraco negro. rel: vetor câmera->buraco, em anos-luz. */
export function dressHole(u, st, rel, cam, px, time) {
  const R = starRadius(st), base = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...diskFrame(st)))).transpose(), t = Math.tan(cam.fov * Math.PI / 360);
  u.uCam.value.set(-rel[0] / R, -rel[1] / R, -rel[2] / R).applyMatrix3(base); u.uCamRot.value.copy(base).multiply(new THREE.Matrix3().setFromMatrix4(cam.matrixWorld)); u.uTan.value.set(t * cam.aspect, t);
  u.uPx.value = px; u.uTime.value = time % 5714.2857; u.uRin.value = Math.max(1.6, isco(st.s.spin)); u.uDiskI.value = st.s.acc ? 0.55 + 0.6 * st.s.acc : 0; u.uTemp.value = 13000 + 9000 * st.s.acc + (st.seed % 1000) * 3; u.uSeed.value = (st.seed % 613) * 0.21;
}
/** O disco fica no plano da órbita da companheira. */
export function diskFrame(st) { const p = st.pair; if (!p) return starFrame(st); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(...['x', 'y', 'z'].map((k) => new THREE.Vector3(...p.frame[k])))).toArray(); }
/** Tamanho na tela a partir do qual vale a pena curvar a luz: o raio de 30 horizontes passa de um pixel. */
export const lensed = (st, d, px) => starRadius(st) * 30 / d * px > 1;
