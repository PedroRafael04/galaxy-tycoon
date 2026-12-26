// Shaders do chão de perto. As cores e a luz grande vêm do mesmo mapa que pinta o planeta visto do espaço; a forma, da malha.
import { LIGHT, NOISE, ROCK } from './glsl-planet.js';

const vert = (more, end) => /* glsl */`${more}
attribute vec3 low; attribute vec4 nrm, lowN; uniform vec4 uMorph; uniform vec3 uOrigin, uLocal, uCore; uniform float uFar;
centroid varying vec3 vB, vL, vV; centroid varying vec4 vN;
void main(){
  float d=length((modelViewMatrix*vec4(position,1.)).xyz); if(uMorph.w>0.) d/=length(uOrigin+position-uCore)*uMorph.w; float m=max(smoothstep(uMorph.x,uMorph.y,d),uMorph.z);   // longe, desliza para a malha do bloco maior
  vec3 p=mix(position,low,m); vec4 e=modelViewMatrix*vec4(p,1.); vB=uOrigin+p; vL=uLocal+p; vV=e.xyz; vN=mix(nrm,lowN,m);
  gl_Position=projectionMatrix*e; gl_Position.z=(2.*log2(max(1e-6,1.+gl_Position.w))/uFar-1.)*gl_Position.w;            // profundidade logarítmica: de centímetros a milhares de quilômetros
  ${end}
}`;
export const terrainVert = vert('', '');
// Nas rochas, três contas pesadas são feitas por vértice, e não por ponto da tela: a sombra que uma parte faz na outra, os raios claros das
// crateras e a distância até a superfície sem os detalhes finos
export const rockGroundVert = vert(`${NOISE}\nuniform vec3 uSun; uniform float uR; centroid varying vec3 vS;${ROCK}`, 'vec3 q=vB/uR, n=normalize(vN.xyz); float r, k=clamp(rock(q,3,r),-.03,.03); q-=n*k; rock(q,6,r); vS=vec3(dot(n,uSun)>-.3?rockShade(q,n):1.,r,k);');

const SOIL = /* glsl */`
uniform float uR,uLamp,uTone; uniform mat3 uToBody;
centroid varying vec3 vB,vL,vV; centroid varying vec4 vN;
// Ruído que se repete a cada 1.024 metros: a posição local perde a parte inteira antes de chegar à placa, e a precisão é de milímetros
float cellN(vec3 u,float per){ vec3 i=floor(u),f=u-i; f=f*f*(3.-2.*f);
#define HC(a) h31(mod(i+a,per)+.5)
  return mix(mix(mix(HC(vec3(0,0,0)),HC(vec3(1,0,0)),f.x),mix(HC(vec3(0,1,0)),HC(vec3(1,1,0)),f.x),f.y),mix(mix(HC(vec3(0,0,1)),HC(vec3(1,0,1)),f.x),mix(HC(vec3(0,1,1)),HC(vec3(1,1,1)),f.x),f.y),f.z); }
// Grão do solo, abaixo do tamanho dos triângulos
void grain(float foot,inout vec3 N,inout vec3 c){ float graze=max(.12,dot(N,normalize(uToBody*-vV))), L=log2(max(foot/sqrt(graze)*5.,.05)), l0=floor(L), fr=L-l0;
  for(int i=0;i<3;i++){ float s=exp2(l0+float(i)); if(s>256.) break; float g=i==0?1.-fr:i==2?fr:1., per=1024./s; vec3 u=vL/s; float n0=cellN(u,per), e=.3; vec3 gq=vec3(cellN(u+vec3(e,0,0),per),cellN(u+vec3(0,e,0),per),cellN(u+vec3(0,0,e),per))-n0; gq-=N*dot(gq,N); N=normalize(N-gq*.5*g*uTone*2.); c*=1.+(n0-.5)*.26*g*uGrain; } }
// Farol de pouso, no escuro
vec3 lamp(vec3 c,vec3 N,vec3 dir,float dist){ return mix(c,sqrt(max(c,0.))*.4,.5)*uLamp*max(0.,dot(N,normalize(dir)))/(1.+dist*dist/2e4); }
`;

export const terrainFrag = /* glsl */`${NOISE}${LIGHT}
const float uGrain=1.;${SOIL}
uniform sampler2D uT0,uT1,uRing; uniform vec4 uRingR; uniform float uW,uFlat,uSpec,uGlow,uBump; uniform vec3 uGlowCol;
const float PI=3.14159265;
void main(){
  float dist=length(vV), foot=dist/uPx; vec3 b=vB; b.z/=1.-uFlat; vec3 p=normalize(b), Ng=normalize(vec3(p.xy,p.z/(1.-uFlat))), S=uSun;
  vec2 uv=vec2(fract(atan(p.y,p.x)/(2.*PI)+.5),asin(clamp(p.z,-1.,1.))/PI+.5); float lod=log2(max(foot/uR*uW/(2.*PI),1e-4)); vec4 a=textureLod(uT0,uv,lod), m=textureLod(uT1,uv,lod); vec3 c=a.rgb*a.rgb;
  vec3 N=normalize(vN.xyz); N=normalize(Ng+(N-Ng*dot(N,Ng))/max(.05,dot(N,Ng))*uBump);                                 // do alto, o relevo é realçado como no mapa; perto, é o real
  c*=1.+vN.w*uTone;
  grain(foot,N,c);
  float slope=1.-dot(N,Ng); c*=1.+.35*smoothstep(.08,.45,slope);                                                       // encostas perdem a poeira escura
  float ndl=dot(Ng,S), shade=max(0.,dot(N,S))*smoothstep(-.02,.06,ndl), ec=eclipse(vB/uR);
  if(uRingR.y>0.&&abs(S.z)>1e-3){ float k=-p.z/S.z; if(k>0.){ float r=length((p+S*k).xy); if(r>uRingR.x&&r<uRingR.y) ec*=1.-.9*textureLod(uRing,vec2((r-uRingR.x)/(uRingR.y-uRingR.x),.5),0.).a*uRingR.z; } }
  vec3 V=normalize(uToBody*-vV), light=uSunCol*ec; vec3 r=c*(shade*light+uAmb);
  if(uSpec>0.){ vec3 H=normalize(V+S); r+=light*uSpec*pow(max(0.,dot(N,H)),18.)*.25*shade; }
  if(uGlow>0.){ float g=m.w*(.55+.9*fbm(vL/64.,4)); r+=uGlowCol*uGlow*g*g; }
  r+=lamp(c,N,V+Ng*.8,dist); gl_FragColor=safe(vec4(r,1.));
}`;

// O chão dos corpos irregulares: sem mapa, a cor, a luz e a sombra são as contas de rockFrag, que desenha o corpo visto do espaço
export const rockGroundFrag = /* glsl */`${NOISE}${LIGHT}${ROCK}
#define uGrain min(1.,uTone*2.)
${SOIL}
uniform vec3 uUp; centroid varying vec3 vS;
void main(){
  float dist=length(vV), ray=vS.y, n, r2; vec3 p=vB/uR, N=normalize(vN.xyz), V=normalize(uToBody*-vV);
  // O ponto volta à superfície sem os detalhes finos, onde rockFrag faz as contas. Longe, os triângulos são maiores que as crateras pequenas: a inclinação vem da própria conta da forma, como no corpo visto do espaço
  p-=N*vS.z; float far=smoothstep(.08,.25,dist/uR); if(far>0.){ float h0=rock(p,6,r2); ray=mix(ray,r2,far); float e=max(dist/uPx/uR*1.1,.0012); vec3 G=vec3(rock(p+vec3(e,0,0),6,r2),rock(p+vec3(0,e,0),6,r2),rock(p+vec3(0,0,e),6,r2))-h0; N=normalize(mix(N,normalize(G),far)); }
  vec3 c=rockColor(p,ray,n); c*=1.+vN.w*uTone; grain(dist/uPx,N,c); c*=1.+.5*uTone*smoothstep(.08,.45,1.-dot(N,uUp));
  float ndl=dot(N,uSun), sh=clamp(vS.x,0.,1.), L=max(0.,ndl); L=mix(L,sqrt(L)*.85,.35); vec3 H=normalize(V+uSun);
  vec3 r=c*(L*sh*uSunCol*eclipse(p)+uAmb)+uSunCol*uSpec*pow(max(0.,dot(N,H)),22.)*.4*L*sh;
  r+=lamp(c,N,V+uUp*.8,dist); gl_FragColor=safe(vec4(r,1.));
}`;

export const coverVert = /* glsl */`varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const coverFrag = /* glsl */`uniform sampler2D uTex; uniform float uA; varying vec2 vUv; void main(){ gl_FragColor=texture2D(uTex,vUv)*uA; }`;
