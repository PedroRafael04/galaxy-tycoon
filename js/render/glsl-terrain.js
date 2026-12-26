// Shaders do chão de perto. As cores e a luz grande vêm do mesmo mapa que pinta o planeta visto do espaço; a forma, da malha.
import { AIR, DECK } from './glsl-air.js';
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
export const terrainVert = vert('attribute float wet; centroid varying float vW;', 'vW=wet;');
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
uniform sampler2D uT0,uT1,uRing; uniform vec4 uRingR; uniform float uW,uFlat,uSpec,uGlow,uNight,uDay,uBump;${AIR}${DECK}
uniform vec3 uGlowCol,uSeed,uSeaCol,uShelf,uP2,uP3; uniform float uSea,uTall,uFreq,uIce,uEye,uReal; centroid varying float vW;
const float PI=3.14159265;
/** Mar coberto de gelo, como em solidFrag; na Terra, onde a foto é branca perto dos polos */
float frozen(vec3 p,vec3 c){ vec3 q=p*uFreq+uSeed; float f=0.;
  if(uReal>.5) return smoothstep(.22,.36,dot(c,vec3(.3,.55,.15)))*smoothstep(.8,.86,abs(p.z));
  if(uIce<1.5) f=smoothstep(uIce-.015,uIce+.03,abs(p.z)+(fbm(q*4.,4)-.5)*.16);
  if(uEye>0.) f=max(f,smoothstep(.12,-.1,p.x+(fbm(q*3.,4)-.5)*.35-mix(-.25,.25,uEye-.5))); return f; }
void main(){
  float dist=length(vV), foot=dist/uPx; vec3 b=vB; b.z/=1.-uFlat; vec3 p=normalize(b), Ng=normalize(vec3(p.xy,p.z/(1.-uFlat))), S=uSun;
  vec2 uv=vec2(fract(atan(p.y,p.x)/(2.*PI)+.5),asin(clamp(p.z,-1.,1.))/PI+.5); float lod=log2(max(foot/uR*uW/(2.*PI),1e-4)); vec4 a=textureLod(uT0,uv,lod), m=textureLod(uT1,uv,lod); vec3 c=a.rgb*a.rgb;
  // Água: longe, a do mapa. Perto, a margem é onde a malha encontra o nível do mar, com precisão de metros
  float wet=0., glass=0.; if(uSea>-1.5){
    float far=smoothstep(.12,.6,foot/uR*uW/(2.*PI)), dry=smoothstep(.25,.75,m.z), ice=frozen(p,c), n=fbm(p*uFreq*1.3+uSeed+31.,4); wet=clamp(.5+vW*uTall/(.3+foot),0.,1.);
    vec3 sand=mix(uP2,uP3,.45)*(.8+.4*n), land=c;
    if(dry>0.&&far<1.&&wet<1.){ // o mapa tem pontos de dezenas de quilômetros: na margem, a terra que ele pinta de mar toma a cor da terra vizinha
      vec2 e=vec2(1.5/uW,3./uW); float l1=max(lod,1.); vec2 g=vec2(textureLod(uT1,uv-vec2(e.x,0.),l1).z-textureLod(uT1,uv+vec2(e.x,0.),l1).z,textureLod(uT1,uv-vec2(0.,e.y),l1).z-textureLod(uT1,uv+vec2(0.,e.y),l1).z); land=sand;
      if(dot(g,g)>1e-5){ vec2 s=normalize(g)*e; for(int i=3;i>0;i--){ vec2 at=uv+s*(float(i)*1.1); float z=textureLod(uT1,at,lod).z; vec3 k=textureLod(uT0,at,lod).rgb; land=mix(k*k,land,smoothstep(.1,.5,z)); } } land=mix(c,land,dry); }
    land=mix(land,sand,smoothstep(-20.,-2.,vW*uTall)*(1.-ice)*smoothstep(400.,60.,foot));   // praia
    vec3 w=mix(uShelf,uSeaCol,smoothstep(0.,.42,vW))*(.92+.16*n); w=mix(w,vec3(.82,.87,.92)*(.75+.3*n),ice);
    c=mix(mix(land,w,wet),c,far); wet*=1.-ice; wet=mix(wet,m.z,far); glass=wet*(1.-far); }
  vec3 N=normalize(vN.xyz); N=normalize(Ng+(N-Ng*dot(N,Ng))/max(.05,dot(N,Ng))*uBump);                                 // do alto, o relevo é realçado como no mapa; perto, é o real
  c*=1.+vN.w*uTone*(1.-wet);
  vec3 N0=N; grain(foot,N,c); if(wet>0.) N=normalize(mix(N,N0,wet*.9));
  float slope=1.-dot(N,Ng); c*=1.+.35*smoothstep(.08,.45,slope);                                                       // encostas perdem a poeira escura
  float ndl=dot(Ng,S), shade=max(0.,dot(N,S))*smoothstep(-.02,.06,ndl), ec=eclipse(vB/uR);
  if(uRingR.y>0.&&abs(S.z)>1e-3){ float k=-p.z/S.z; if(k>0.){ float r=length((p+S*k).xy); if(r>uRingR.x&&r<uRingR.y) ec*=1.-.9*textureLod(uRing,vec2((r-uRingR.x)/(uRingR.y-uRingR.x),.5),0.).a*uRingR.z; } }
  // Do ponto até a nave, nas unidades de planetFrag: raios, com o achatamento desfeito
  vec3 V=normalize(uToBody*-vV), light=uSunCol*ec*sunTint(ndl), sky=uSunCol*ec*skyGlow(ndl), way=uToBody*vV/uR, o=uCam; way.z/=1.-uFlat; o.z/=1.-uFlat; float len=length(way); way/=len;
  if(uCloudH>0.){ if(uCloudFull>.5){ sky=sky*.6+uCloudCol*light*pow(max(0.,ndl*.92+.08),.9)*.34; light*=.12; } else { float k=1.-.6*deckMap(normalize(p+S*uCloudH/max(ndl,.12)),foot/uR)*smoothstep(0.,.2,ndl); light*=k; sky*=mix(1.,k,.5); } }
  vec3 r=c*(shade*light+sky*(.8+.2*dot(N,Ng))+uAmb);
  if(wet>0.){ vec3 H=normalize(V+S); float nh=max(0.,dot(N,H)), fr=.02+.98*pow(1.-max(0.,dot(V,N)),5.); r+=light*wet*(pow(nh,520.)*(.02+.98*pow(1.-max(0.,dot(V,H)),5.))*26.+pow(nh,60.)*.04)*smoothstep(0.,.1,ndl);
    if(glass>.01&&uH>0.){ vec3 At,R=reflect(-V,N); R=normalize(R+Ng*max(0.,.03-dot(R,Ng))); float t=uTop/max(dot(R,Ng),.12); bool roof=uCloudFull>.5&&uCloudH>0.; vec3 a1,b1,s=airTo(p,R,0.,roof?t*uCloudH/uTop:t,-1.,roof?1.+uCloudH:0.,6,At,a1,b1); if(roof) s+=At*mix(uCloudDark,uCloudCol,.6)*light*3.2; r=mix(r,s,glass*fr*smoothstep(.02,.004,len)); } }   // o céu refletido na água
  if(uSpec>0.){ vec3 H=normalize(V+S); r+=light*uSpec*pow(max(0.,dot(N,H)),18.)*.25*shade; }
  if(uGlow>0.){ float g=m.w*(.55+.9*fbm(vL/64.,4)); if(uNight>0.) g*=mix(1.,2.6*step(.8,cellN(vL/16.,64.))*smoothstep(.42,.6,cellN(vL/256.,4.)*.6+cellN(vL/64.,16.)*.4),smoothstep(90.,10.,foot)); r+=uGlowCol*uGlow*g*g*mix(1.,smoothstep(.12,-.1,ndl),uNight)*(1.-wet); }
  r+=lamp(c,N,V+Ng*.8,dist);
  if(uH>0.){ vec3 pass; float t0=0., D=length(o), R2=1.+uTop; if(D>R2){ float tc=-dot(o,way); t0=max(0.,tc-sqrt(max(0.,R2*R2-dot(o,o)+tc*tc))); } r=veil(o,way,min(t0,len),len,10,r,pass)*uGain; }
  gl_FragColor=safe(vec4(r,1.));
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
/** O que cobre a esfera: a malha do chão e, em volta dela, o céu. Enquanto a malha ainda aparece aos poucos, o ar é o da esfera. */
export const coverFrag = /* glsl */`${NOISE}${LIGHT}
uniform sampler2D uTex,uT0; uniform mat3 uToBody; uniform vec2 uTan; uniform float uA,uW,uR,uFlat,uFloor;${AIR}${DECK}
varying vec2 vUv;
void main(){
  vec4 g=texture2D(uTex,vUv); if(uH<=0.||uA<1.||g.a>.999){ gl_FragColor=g*uA; return; }
  float z=1./(1.-uFlat); vec3 o=uCam, d=uToBody*vec3((vUv*2.-1.)*uTan,-1.); o.z*=z; d.z*=z; d=normalize(d);
  float R2=1.+uTop, tc=-dot(o,d), b2=max(0.,dot(o,o)-tc*tc), q=R2*R2-b2, s=sqrt(max(0.,q)); vec3 pass=vec3(1.), c=vec3(0.);
  if(q>0.&&tc+s>0.){ float t1=tc+s, f=uFloor*uFloor-b2; if(f>0.&&tc>0.) t1=tc-sqrt(f); c=veil(o,d,max(0.,tc-s),t1,20,vec3(0.),pass); }
  float a=1.-dot(pass,vec3(.3333)); gl_FragColor=safe(vec4(g.rgb+(1.-g.a)*c*uGain,g.a+(1.-g.a)*a));
}`;
