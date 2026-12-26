// Shaders do que fica sobre o chão: pedras, cascalho, grama, nave e veículo. A luz, o ar e as sombras das nuvens são as do próprio chão:
// o shader dele é reaproveitado, e aqui só entram a forma, a normal e a cor de cada coisa.
import { CUTS, NEAREST, PLANES } from '../planet/stones.js';
import { AIR, DECK, DEPTH } from './glsl-air.js';
import { LIGHT, NOISE, ROCK } from './glsl-planet.js';
import { rockGroundFrag, SHADOW, terrainFrag } from './glsl-terrain.js';
import { PARTS, SWEEP } from '../flight/hull.js';

const num = (x) => (Number.isInteger(x) ? `${x}.` : String(x));
/** Distância até a área que o jato da nave varreu: a mesma conta de `sweep`, em js/flight/hull.js. */
const SWEPT = `uniform vec4 uClear; uniform vec3 uClearF; float swept(vec3 at){ vec3 q=at-uClear.xyz; float k=uClear.w/${num(SWEEP.r)}, a=dot(q,uClearF); return length(max(vec2(abs(a)-${num(SWEEP.f)}*k,length(q-uClearF*a)-${num(SWEEP.x)}*k),0.)); }`;
/** Forma de uma pedra: a mesma conta de js/planet/stones.js. */
const SHAPE = /* glsl */`
const vec3 PL[12]=vec3[12](${PLANES.map((p) => `vec3(${p.map(num)})`)}); const float CT[12]=float[12](${CUTS.map(num)});
float cutOf(int i,float s){ return ${num(NEAREST)}+${num(1 - NEAREST)}*fract(s*CT[i]); }
vec3 turnBy(vec4 q,vec3 v){ vec3 t=2.*cross(q.xyz,v); return v+q.w*t+cross(q.xyz,t); }
`;
/** Distância do centro à superfície em uma direção. */
const RADIUS = /* glsl */`float stoneR(vec3 d,float s,float k){ float a=1.; for(int i=0;i<12;i++){ float x=dot(d,PL[i]); if(x>0.) a+=pow(x/cutOf(i,s),k); } return pow(a,-1./k); }`;

const KIND = {
  stone: /* glsl */`
#define GRAINY true
${SHAPE}flat varying vec4 vQt,vSz; varying vec3 vQ; uniform vec3 uStone; uniform float uOwn,uSharp;
void objectAt(inout vec3 N,inout vec3 c,vec3 up){
  float s=vSz.w, l=length(vQ); vec3 g=pow(l,uSharp-2.)*vQ; for(int i=0;i<12;i++){ float k=cutOf(i,s), x=dot(vQ,PL[i])/k; if(x>0.) g+=pow(x,uSharp-1.)/k*PL[i]; } N=normalize(turnBy(vQt,g/vSz.xyz));   // a inclinação sai da própria forma: as quinas são nítidas com qualquer número de triângulos
  float a=fract(s*57.31), b=fract(s*91.7); vec3 own=mix(c,uStone,uOwn)*mix(.62,1.22,a)*mix(vec3(1.),vec3(1.06,1.,.93),b*2.-1.); c=mix(own,c,.55*smoothstep(.72,.97,dot(N,up))*(1.-uOwn*.8)); }   // o topo guarda a poeira do lugar
vec3 objectLit(vec3 c,vec3 N,vec3 up,vec3 V,vec3 sun,vec3 around,vec3 sky){ float d=dot(N,up); return c*(sun+sky*(.55+.45*d)+uAmb+around*.3*(.55-.45*d)); }
`,
  hull: /* glsl */`
#define GRAINY false
varying vec3 vCol; varying vec2 vMat;   // vMat: brilho do material e luz própria
void objectAt(inout vec3 N,inout vec3 c,vec3 up){ c=vCol; }
vec3 objectLit(vec3 c,vec3 N,vec3 up,vec3 V,vec3 sun,vec3 around,vec3 sky){
  float d=dot(N,up), nv=max(.02,dot(N,V)), g=vMat.x; vec3 H=normalize(V+uSun), R=reflect(-V,N); float h=dot(R,up);
  vec3 env=mix(around*.16+sky*.3,sky*2.2,smoothstep(-.12,.12,h)); return c*(sun+sky*(.6+.4*d)+uAmb+around*.3*(.6-.4*d))+mix(vec3(1.),c,.35)*g*(env*(.12+.75*pow(1.-nv,4.))+sun*pow(max(0.,dot(N,H)),mix(14.,260.,g))*mix(.3,5.,g))+vCol*vMat.y; }
`,
};
const dressed = (frag, kind) => `#define OBJ\n${frag.replace('//@object', KIND[kind])}`;
export const objectFrag = { ball: { stone: dressed(terrainFrag, 'stone'), hull: dressed(terrainFrag, 'hull') }, rock: { stone: dressed(rockGroundFrag, 'stone'), hull: dressed(rockGroundFrag, 'hull') } };
export const castFrag = /* glsl */`void main(){ gl_FragColor=vec4(1.); }`;

/** Fim comum: `p` é o ponto em relação ao centro do bloco ou objeto; `foot`, o pé dele, onde se mede a luz da rocha. cast: desenha no mapa de sombra. */
const finish = (mode) => (mode === 'cast' ? '{ vec3 sq=uShA*(uAt+p); gl_Position=vec4((sq.xy+uSlot.xy)/uSlot.z,-sq.z/SHD,1.); }' : `{ vec4 ev=modelViewMatrix*vec4(p,1.); vB=uOrigin+p; vL=uLocal+p; vV=ev.xyz; gl_Position=deepen(projectionMatrix*ev); }${mode === 'rock' ? '{ vec3 q=(uOrigin+foot)/uR, m=normalize(footN); float r, k=clamp(rock(q,3,r),-.03,.03), sh=1.; q-=m*k; if(dot(m,uSun)>-.3){ float s=.04; vec3 w=q+m*.01; for(int i=0;i<7;i++){ float h=rock(w+uSun*s,3,r); sh=min(sh,12.*h/s); if(sh<.02||s>1.6) break; s+=clamp(h*1.4,.07,.45); } rock(q,3,r); } vS=vec3(clamp(sh,0.,1.),r,k); }' : ''}`);
const head = (mode) => (mode === 'cast' ? /* glsl */`uniform mat3 uShA; uniform vec3 uSlot; const float SHD=700.;` : `${mode === 'rock' ? `${NOISE}uniform vec3 uSun; uniform float uR; centroid varying vec3 vS;${ROCK}` : ''}${DEPTH}centroid varying vec3 vB,vL,vV; centroid varying vec4 vN; uniform vec3 uOrigin,uLocal;`) + /* glsl */`uniform vec3 uAt; ${SWEPT}
/** 0 dentro do espaço que a nave pousada ocupa */
float spare(vec3 at,float s){ return uClear.w<=0.?1.:smoothstep(uClear.w,uClear.w+.4+s*.6,swept(at)); }
#define NOTHING { gl_Position=vec4(2.,2.,2.,1.); return; }
`;
/** Sorteio e ponto da malha para o cascalho e a grama: a malha do bloco vem em uma textura, com os mesmos triângulos da tela. */
const FIELD = /* glsl */`
uniform highp sampler2D uField; uniform vec4 uSub; uniform int uSalt;
vec4 dice(int i,int s){ uvec2 v=uvec2(uint(i)+uint(uSalt)*7919u,uint(s)*2654435769u^uint(uSalt)); v=v*1664525u+1013904223u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; v.x+=v.y*1664525u; v.y+=v.x*1664525u; v^=v>>16u; return vec4(v&65535u,v>>16u)/65536.; }
void onField(vec2 r,out vec3 p,out vec3 n,out vec2 cov){ vec2 g=(uSub.xy+r*uSub.z)*32.; ivec2 c=min(ivec2(g),31); vec2 f=g-vec2(c); bool lower=f.x>=f.y; vec4 a=texelFetch(uField,c,0), d=texelFetch(uField,c+1,0), b=texelFetch(uField,c+(lower?ivec2(1,0):ivec2(0,1)),0); float m=max(f.x,f.y), k=min(f.x,f.y);
  p=a.xyz*(1.-m)+b.xyz*(m-k)+d.xyz*k; n=normalize(cross(b.xyz-a.xyz,d.xyz-a.xyz))*(lower?1.:-1.); cov=vec2(floor(a.w)*(1.-m)+floor(b.w)*(m-k)+floor(d.w)*k,0.)/255.; cov.y=fract(a.w)*(1.-m)+fract(b.w)*(m-k)+fract(d.w)*k; }
`;
/** Menor tamanho desenhado, em pixels. Nas rochas cada vértice refaz a sombra do relevo, e grãos menores custariam mais do que mostram. */
export const LEAST = { ball: 1.1, rock: 2.2, cast: 1.1 };
const seen = (mode, size) => `smoothstep(${num(LEAST[mode])},${num(+(LEAST[mode] + 1.3).toFixed(1))},${size})`;
/** Nas rochas, o que está fora da tela sai antes da conta da sombra. */
const inView = (mode, at, r) => (mode === 'rock' ? `{ vec4 z=projectionMatrix*viewMatrix*vec4(mat3(modelMatrix)*${at},1.); if(z.w<-${r}||abs(z.x)>z.w+${r}*projectionMatrix[0][0]*1.5||abs(z.y)>z.w+${r}*projectionMatrix[1][1]*1.5) NOTHING }` : '');
const outs = (mode) => (mode === 'cast' ? '' : 'flat varying vec4 vQt,vSz; varying vec3 vQ;');

/** mode: 'ball' mundos redondos, 'rock' corpos irregulares, 'cast' sombra */
export const stoneVert = (mode) => /* glsl */`${head(mode)}${SHAPE}${RADIUS}${outs(mode)}
attribute vec3 sPos; attribute vec4 sQuat,sSize; attribute float sD; uniform float uSharp,uRange,uGrow,uPx;
void main(){
  vec3 at=uAt+sPos; float d=length(at), k=uGrow*smoothstep(uRange,uRange*.75,d)*${seen(mode, 'sD*uPx/d')}*spare(at,sD); if(k<=0.) NOTHING ${inView(mode, 'at', 'sD')}
  vec3 dir=normalize(position), s=dir*stoneR(dir,sSize.w,uSharp), p=sPos+turnBy(sQuat,s*sSize.xyz)*k, foot=sPos, footN=turnBy(sQuat,vec3(0.,0.,1.)); ${mode === 'cast' ? '' : 'vQ=s; vQt=sQuat; vSz=sSize; vN=vec4(0.);'}
  ${finish(mode)}
}`;
export const pebbleVert = (mode) => /* glsl */`${head(mode)}${SHAPE}${RADIUS}${FIELD}${outs(mode)}
uniform float uSharp,uRange,uGrow,uPx;
void main(){
  int i=gl_InstanceID; vec4 r=dice(i,1), t=dice(i,2); vec3 at,n; vec2 cov; onField(r.xy,at,n,cov); vec3 e=uAt+at; float D=min(.25,.07*pow((float(i)+.5)/uSub.w,-.4348)), d=length(e), k=uGrow*smoothstep(uRange,uRange*.7,d)*${seen(mode, 'D*uPx/d')}*spare(e,D); if(r.z>=cov.y||k<=0.) NOTHING ${inView(mode, 'e', 'D')}
  vec4 q=normalize(t-.5+1e-4); vec3 dir=normalize(position), S=D*.5*vec3(1.15,.9,.68), s=dir*stoneR(dir,r.w,uSharp), foot=at, footN=n, p=at+n*D*.05+turnBy(q,s*S)*k; ${mode === 'cast' ? '' : 'vQ=s; vQt=q; vSz=vec4(S,r.w); vN=vec4(0.);'}
  ${finish(mode)}
}`;
export const hullVert = (mode) => /* glsl */`${head(mode)}
attribute vec3 aCol; attribute vec2 aMat; attribute float aPart; uniform mat3 uPose[${PARTS}]; uniform vec3 uMove[${PARTS}]; ${mode === 'cast' ? '' : 'varying vec3 vCol; varying vec2 vMat;'} ${mode === 'rock' ? 'uniform vec3 uUp;' : ''}
void main(){ int part=int(aPart+.5); vec3 p=uPose[part]*position+uMove[part], foot=vec3(0.), footN=${mode === 'rock' ? 'uUp' : 'vec3(0.)'}; ${mode === 'cast' ? '' : 'vCol=aCol; vMat=aMat; vN=vec4(uPose[part]*normal,0.);'} ${finish(mode)} }`;

/** Grama: cada unidade é um tufo de lâminas. A luz e a névoa são calculadas por vértice, porque uma lâmina tem poucos pixels. */
export const grassVert = /* glsl */`${NOISE}${LIGHT}
uniform sampler2D uT0; uniform float uW,uR;${DEPTH}${AIR}${DECK}${FIELD}
attribute vec3 aBlade;   // lado de -1 a 1, altura de 0 a 1 e número da lâmina
uniform float uFlat,uReal,uLamp,uFlash,uClock,uTall0,uWindK,uRange,uGrow,uFull,uWide; uniform vec3 uOrigin,uLocal,uAt,uVegCol,uWindTo,uFlashAt; ${SWEPT} uniform mat3 uToBody; varying vec3 vC,vSunny,vAt;
#define NOTHING { gl_Position=vec4(2.,2.,2.,1.); vC=vSunny=vAt=vec3(0.); return; }
void main(){
  int i=gl_InstanceID; vec4 r=dice(i,3); vec3 root,n; vec2 cov; onField(r.xy,root,n,cov); vec3 at=uAt+root; float dist=length(at), rank=(float(i)+.5)/uSub.w, keep=min(1.,uFull/dist), k=uGrow*smoothstep(uRange,uRange*.72,dist)*smoothstep(keep,keep*.8,rank);
  if(uClear.w>0.) k*=smoothstep(uClear.w*.8,uClear.w+.6,swept(at)); if(k<=0.||r.z>cov.x*1.25) NOTHING
  vec3 b=uOrigin+root; b.z/=1.-uFlat; vec3 p=normalize(b), Ng=normalize(vec3(p.xy,p.z/(1.-uFlat))), S=uSun; vec2 uv=vec2(fract(atan(p.y,p.x)/6.2831853+.5),asin(clamp(p.z,-1.,1.))/3.14159265+.5); vec4 a=textureLod(uT0,uv,0.); vec3 land=a.rgb*a.rgb;
  float lush=1.; if(uReal>.5){ lush=smoothstep(-.16,.12,(land.g-max(land.r*.92,land.b*1.15))/(land.g+.004))*smoothstep(.3,.16,land.r); if(r.z>cov.x*lush*1.25) NOTHING }   // na Terra, a foto diz onde é verde
  vec4 w=dice(i*16+int(aBlade.z),4), z=dice(i*16+int(aBlade.z),5); vec3 E=normalize(cross(vec3(.31,.17,.93),Ng)), F=cross(Ng,E); float t=aBlade.y, turnA=w.x*6.2831853, h=uTall0*(.45+.75*w.y)*(.55+.6*cov.x*lush)*k, wide=max(.0055+.006*w.z,.0)*uWide/sqrt(max(keep,.08));
  vec3 lean=E*cos(turnA)+F*sin(turnA), side=cross(Ng,lean), pos=root+(E*(z.x-.5)+F*(z.y-.5))*.34; float bend=.18+.55*z.z;
  vec3 where=uLocal+root; float g1=sin(dot(where,uWindTo)*.35-uClock*1.7), g2=sin(dot(where,uWindTo.yzx+uWindTo)*1.1-uClock*3.3+w.w*2.), gust=uWindK*(.45+.4*g1+.22*g2);   // as rajadas andam com o vento
  vec3 q=pos-n*.03+(Ng*t*(1.-.22*bend*t)+lean*bend*t*t+uWindTo*gust*t*t)*h; vec3 rel=uAt+q; wide=max(wide,dist*.62/uPx); q+=side*aBlade.x*wide*(1.-t*t);
  vec3 V=normalize(-(uAt+q)), N=normalize(Ng*1.2+lean*(.5-t*.3)+side*aBlade.x*.35), near=mix(land*1.7,uVegCol*mix(1.,1.5,w.z),uReal>.5?.3:.62), c=mix(near*(.75+.5*w.y),near*vec3(1.5,1.28,.72),t*.45*z.w*z.w)*mix(.42,1.18,t);
  float ndl=dot(Ng,S), ec=eclipse(b/uR), lit=(max(0.,dot(N,S))*.85+.12)*smoothstep(-.02,.06,ndl); vec3 light=uSunCol*ec*sunTint(ndl), sky=uSunCol*ec*skyGlow(ndl);
  if(uCloudH>0.){ if(uCloudFull>.5){ sky=sky*.6+uCloudCol*light*pow(max(0.,ndl*.92+.08),.9)*.34; light*=.12; } else { vec3 u=normalize(p+S*(uVol>0.?uCloudH*.35:uDeckH)/max(ndl,.12)); float o=1.-.6*deckMap(u,.01/uR)*smoothstep(0.,.2,ndl); if(uVol>0.){ vec4 y=skyAt(u); o=mix(o,1.-shadeOf(y)*smoothstep(0.,.12,ndl),uVol); } light*=o; sky*=mix(1.,o,.5); } }
  vec3 col=c*(sky*.95+uAmb), sun=c*lit*light+c*vec3(1.1,1.25,.5)*light*pow(max(0.,dot(-V,S)),4.)*t*.9*smoothstep(-.02,.06,ndl);   // contra o Sol, a lâmina deixa passar luz
  col+=mix(c,sqrt(max(c,0.))*.4,.5)*uLamp*max(0.,dot(N,normalize(V+Ng*.8)))/(1.+dist*dist/2e4); if(uFlash>0.){ vec3 f=uFlashAt-uOrigin-q; col+=c*vec3(.6,.75,1.)*uFlash*max(0.,dot(Ng,normalize(f)))*2.4/(1.+dot(f,f)/4e6); }
  // A sombra fica para o pixel: compará-la no vértice derruba o driver no Direct3D
  vec3 ps; vC=mist(col,dot(Ng,-V),dist,ps)*uGain; vSunny=sun*ps*uGain; vAt=uAt+q; gl_Position=deepen(projectionMatrix*modelViewMatrix*vec4(q,1.));
}`;
export const grassFrag = /* glsl */`${NOISE}${SHADOW}varying vec3 vC,vSunny,vAt; void main(){ gl_FragColor=safe(vec4(vC+vSunny*shadowAt(vAt),1.)); }`;
