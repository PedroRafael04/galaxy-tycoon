// Shaders do chão de perto. As cores e a luz grande vêm do mesmo mapa que pinta o planeta visto do espaço; a forma, da malha.
import { AIR, DECK, DEPTH } from './glsl-air.js';
import { LIGHT, NOISE, ROCK } from './glsl-planet.js';

const WAVES = /* glsl */`uniform int uWaves; uniform vec4 uWave[40]; uniform float uWaveA[40];`; // as mesmas de js/planet/waves.js
const vert = (more, end, mid = '') => /* glsl */`${more}${DEPTH}
attribute vec3 low; attribute vec4 nrm, lowN; uniform vec4 uMorph; uniform vec3 uOrigin, uLocal, uCore;
centroid varying vec3 vB, vL, vV; centroid varying vec4 vN;
void main(){
  float d=length((modelViewMatrix*vec4(position,1.)).xyz); if(uMorph.w>0.) d/=length(uOrigin+position-uCore)*uMorph.w; float m=max(smoothstep(uMorph.x,uMorph.y,d),uMorph.z);   // longe, desliza para a malha do bloco maior
  vec3 p=mix(position,low,m);${mid} vec4 e=modelViewMatrix*vec4(p,1.); vB=uOrigin+p; vL=uLocal+p; vV=e.xyz; vN=mix(nrm,lowN,m);
  gl_Position=deepen(projectionMatrix*e);
  ${end}
}`;
// As ondas movem a malha só onde os triângulos são bem menores que elas; dali em diante, viram apenas brilho na água
export const terrainVert = vert(`attribute float wet; centroid varying float vW; uniform float uTall;${WAVES}`, 'vW=wet;', `
  if(uWaves>0&&wet>0.){ float deep=smoothstep(0.,8.,wet*uTall), h=0.; for(int i=0;i<uWaves;i++){ vec4 k=uWave[i]; float L=6.2831853/length(k.xyz), f=smoothstep(14.*L,7.*L,d); if(f>0.) h+=uWaveA[i]*f*(2.*exp(sin(dot(k.xyz,uLocal+p)+k.w)-1.)-.93); } p+=normalize(uOrigin+p)*h*deep; }`);
// Nas rochas, três contas pesadas são feitas por vértice, e não por ponto da tela: a sombra que uma parte faz na outra, os raios claros das
// crateras e a distância até a superfície sem os detalhes finos
export const rockGroundVert = vert(`${NOISE}\nuniform vec3 uSun; uniform float uR; centroid varying vec3 vS;${ROCK}`, 'vec3 q=vB/uR, n=normalize(vN.xyz); float r, k=clamp(rock(q,3,r),-.03,.03); q-=n*k; rock(q,6,r); vS=vec3(dot(n,uSun)>-.3?rockShade(q,n):1.,r,k);');

/** Sombra que pedras, nave e veículo fazem: dois mapas em volta da câmera, um de perto e um de longe. q: ponto em metros a partir dela, nos eixos do corpo */
export const SHADOW = /* glsl */`
uniform highp sampler2DShadow uShadow; uniform mat3 uShA; uniform vec4 uShO; uniform vec3 uShR;
const float SHD=700.;
float shadowIn(vec2 a,float z,float i,float r){ vec2 uv=vec2(.25+.5*i,.5)+a*vec2(.25,.5), e=vec2(1./float(textureSize(uShadow,0).x),1./float(textureSize(uShadow,0).y)); float s=0.; z-=(.04+r/600.)*.5/SHD;
  for(int k=0;k<9;k++) s+=textureLod(uShadow,vec3(uv+e*vec2(float(k%3)-1.,float(k/3)-1.)*1.2,z),0.); return s/9.; }
float shadowAt(vec3 q){ if(uShR.z<=0.) return 1.; vec3 s=uShA*q; float z=.5-.5*s.z/SHD; vec2 a=(s.xy+uShO.xy)/uShR.x, b=(s.xy+uShO.zw)/uShR.y; float m=max(abs(a.x),abs(a.y)), n=max(abs(b.x),abs(b.y)); if(n>=.98||z<=0.||z>=1.) return 1.;
  float k=smoothstep(.8,.94,m), v=k<1.?shadowIn(a,z,0.,uShR.x):0.; if(k>0.) v=mix(v,mix(shadowIn(b,z,1.,uShR.y),1.,smoothstep(.75,.97,n)),k); return mix(1.,v,uShR.z); }
`;
const SOIL = /* glsl */`
#ifdef OBJ
#define AWAY(N) (N)*(GRAINY?.09:mix(.09,.42,smoothstep(20.,25.,length(vV))))
#else
#define GRAINY true
#define AWAY(N) vec3(0.)
#endif
${SHADOW}
uniform float uR,uLamp,uTone; uniform mat3 uToBody;
centroid varying vec3 vB,vL,vV; centroid varying vec4 vN;
// Ruído que se repete a cada 1.024 metros: a posição local perde a parte inteira antes de chegar à placa, e a precisão é de milímetros
float cellN(vec3 u,float per){ vec3 i=floor(u),f=u-i; f=f*f*(3.-2.*f);
#define HC(a) h31(mod(i+a,per)+.5)
  return mix(mix(mix(HC(vec3(0,0,0)),HC(vec3(1,0,0)),f.x),mix(HC(vec3(0,1,0)),HC(vec3(1,1,0)),f.x),f.y),mix(mix(HC(vec3(0,0,1)),HC(vec3(1,0,1)),f.x),mix(HC(vec3(0,1,1)),HC(vec3(1,1,1)),f.x),f.y),f.z); }
// Grão do solo, abaixo do tamanho dos triângulos. As manchas de 32 metros ou mais, vistas do alto, não podem se repetir a cada 1.024 metros: isso desenha uma
// trama no chão. Na Terra elas usam a posição no planeta, girada para não seguir os eixos dele, e só se repetem depois de 131 quilômetros
const mat3 TURN=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
void grain(float foot,inout vec3 N,inout vec3 c){ float graze=max(.12,dot(N,normalize(uToBody*-vV))), L=log2(max(foot/sqrt(graze)*5.,.05)), l0=floor(L), fr=L-l0;
  for(int i=0;i<3;i++){ float s=exp2(l0+float(i)); if(s>256.) break; float g=i==0?1.-fr:i==2?fr:1., per=1024./s; bool big=uReal>.5&&s>=32.; vec3 u=big?TURN*vB/s:vL/s; if(big) per=4096.; float n0=cellN(u,per), e=.3; vec3 gq=vec3(cellN(u+vec3(e,0,0),per),cellN(u+vec3(0,e,0),per),cellN(u+vec3(0,0,e),per))-n0; if(big) gq=gq*TURN; gq-=N*dot(gq,N); N=normalize(N-gq*.5*g*uTone*2.); c*=1.+(n0-.5)*.26*g*uGrain; } }
// Farol de pouso, no escuro
vec3 lamp(vec3 c,vec3 N,vec3 dir,float dist){ return mix(c,sqrt(max(c,0.))*.4,.5)*uLamp*max(0.,dot(N,normalize(dir)))/(1.+dist*dist/2e4); }
`;

export const terrainFrag = /* glsl */`${NOISE}${LIGHT}
const float uGrain=1.; uniform float uReal;${SOIL}
//@object
uniform sampler2D uT0,uT1,uRing; uniform vec4 uRingR; uniform float uW,uFlat,uSpec,uGlow,uNight,uDay,uBump;${AIR}${DECK}
uniform vec3 uGlowCol,uSeed,uSeaCol,uShelf,uP2,uP3; uniform float uSea,uTall,uFreq,uIce,uEye,uRough,uSoak,uClock,uFlash; uniform vec3 uFlashAt; centroid varying float vW;${WAVES}
precision highp sampler3D; uniform sampler3D uNoise;
const float PI=3.14159265;
vec3 bump(vec3 u,float e){ float a=textureLod(uNoise,u,0.).a; return (vec3(textureLod(uNoise,u+vec3(e,0,0),0.).a,textureLod(uNoise,u+vec3(0,e,0),0.).a,textureLod(uNoise,u+vec3(0,0,e),0.).a)-a)/e; }
/** Inclinação da água em um ponto. rest: a parte menor que um ponto da tela, que vira aspereza; top: quanto o ponto está na crista */
vec3 waves(float foot,float deep,out float rest,out float top){
  vec3 g=vec3(0.); rest=.0022; top=0.; float sum=1e-4; for(int i=0;i<uWaves;i++){ vec4 k=uWave[i]; float a=uWaveA[i]*deep, l=length(k.xyz), f=smoothstep(2.6,.9,foot*l); sum+=a*a; rest+=.55*a*a*l*l*(1.-f*f); if(f<=0.) continue; float ph=dot(k.xyz,vL)+k.w, e=exp(sin(ph)-1.); g+=k.xyz*(2.*a*e*cos(ph)*f); top+=a*(2.*e-.93)*f; }
  top/=sqrt(sum)*1.6; float f1=smoothstep(3.,.8,foot), f2=smoothstep(.4,.1,foot); vec3 dr=vec3(.21,-.17,.13)*uClock;
  if(f1>0.) g+=(bump(vL/32.+dr*.045,.016)+bump(vL.yzx/16.-dr*.07,.016)*.5)*.0105*uRough*f1; if(f2>0.) g+=bump(vL.zxy/4.+dr*.22,.016)*.0042*uRough*f2; rest+=.0035*uRough*uRough*(1.-f1*f1)+.0015*uRough*(1.-f2*f2); return g; }
/** Mar coberto de gelo, como em solidFrag; na Terra, onde a foto é branca perto dos polos */
float frozen(vec3 p,vec3 c){ vec3 q=p*uFreq+uSeed; float f=0.;
  if(uReal>.5) return smoothstep(.22,.36,dot(c,vec3(.3,.55,.15)))*smoothstep(.9,.93,abs(p.z));
  if(uIce<1.5) f=smoothstep(uIce-.015,uIce+.03,abs(p.z)+(fbm(q*4.,4)-.5)*.16);
  if(uEye>0.) f=max(f,smoothstep(.12,-.1,p.x+(fbm(q*3.,4)-.5)*.35-mix(-.25,.25,uEye-.5))); return f; }
void main(){
  float dist=length(vV), foot=dist/uPx; vec3 b=vB; b.z/=1.-uFlat; vec3 p=normalize(b), Ng=normalize(vec3(p.xy,p.z/(1.-uFlat))), S=uSun;
  vec2 uv=vec2(fract(atan(p.y,p.x)/(2.*PI)+.5),asin(clamp(p.z,-1.,1.))/PI+.5); float lod=log2(max(foot/uR*uW/(2.*PI),1e-4)); vec4 a=textureLod(uT0,uv,lod), m=textureLod(uT1,uv,lod); vec3 c=a.rgb*a.rgb;
  // Água: longe, a do mapa. Perto, a margem é onde a malha encontra o nível do mar, com precisão de metros
  float wet=0., glass=0., rest=.004, top=0., foam=0.;
#ifndef OBJ
  if(uSea>-1.5){
    float far=smoothstep(.12,.6,foot/uR*uW/(2.*PI)), dry=smoothstep(.25,.75,m.z), ice=frozen(p,c), n=fbm(p*uFreq*1.3+uSeed+31.,4); wet=clamp(.5+vW*uTall/(.3+foot),0.,1.);
    vec3 sand=mix(uP2,uP3,.45)*(.8+.4*n), land=c;
    if(dry>0.&&far<1.&&wet<1.){ // o mapa tem pontos de dezenas de quilômetros: na margem, a terra que ele pinta de mar toma a cor da terra vizinha
      vec2 e=vec2(1.5/uW,3./uW); float l1=max(lod,1.); vec2 g=vec2(textureLod(uT1,uv-vec2(e.x,0.),l1).z-textureLod(uT1,uv+vec2(e.x,0.),l1).z,textureLod(uT1,uv-vec2(0.,e.y),l1).z-textureLod(uT1,uv+vec2(0.,e.y),l1).z); land=sand;
      if(dot(g,g)>1e-5){ vec2 s=normalize(g)*e; for(int i=3;i>0;i--){ vec2 at=uv+s*(float(i)*1.1); float z=textureLod(uT1,at,lod).z; vec3 k=textureLod(uT0,at,lod).rgb; land=mix(k*k,land,smoothstep(.1,.5,z)); } } land=mix(c,land,dry); }
    land=mix(land,sand,smoothstep(-20.,-2.,vW*uTall)*(1.-ice)*smoothstep(400.,60.,foot));   // praia
    vec3 w=mix(uShelf,uSeaCol,smoothstep(0.,.42,vW))*(.92+.16*n); w=mix(sand*uShelf*2.2,w,1.-exp(-max(0.,vW*uTall)*.22));   // no raso, o fundo aparece
    w=mix(w,vec3(.82,.87,.92)*(.75+.3*n),ice);
    c=mix(mix(land,w,wet),c,far); wet*=1.-ice; wet=mix(wet,m.z,far); glass=wet*(1.-far); }
#endif
  vec3 N=normalize(vN.xyz); N=normalize(Ng+(N-Ng*dot(N,Ng))/max(.05,dot(N,Ng))*uBump);                                 // do alto, o relevo é realçado como no mapa; perto, é o real
#ifdef OBJ
  objectAt(N,c,Ng);
#endif
  c*=1.+vN.w*uTone*(1.-wet);
  vec3 N0=N; if(GRAINY) grain(foot,N,c); if(wet>0.) N=normalize(mix(N,N0,wet*.9));
#ifndef OBJ
  if(glass>.01){ float deep=vW*uTall; vec3 g=waves(foot/sqrt(max(.08,dot(Ng,normalize(uToBody*-vV)))),smoothstep(0.,8.,deep),rest,top); g-=Ng*dot(g,Ng); vec3 Nw=normalize(Ng-g); N=normalize(mix(N,Nw,glass));
    float lace=textureLod(uNoise,vL/16.+uClock*.006,0.).b*.6+textureLod(uNoise,vL/4.-uClock*.011,0.).b*.4, near=smoothstep(6.,1.,foot), edge=exp(-deep*.9)*(.55+.45*sin(deep*2.6+uClock*.9+lace*5.));   // espuma nas cristas, com vento forte, e na margem
    foam=clamp(smoothstep(1.15-uRough*.32,1.9-uRough*.32,top+lace*.8)*smoothstep(.9,1.6,uRough)+smoothstep(.35,.75,edge*(.4+lace)),0.,1.)*smoothstep(.38,.85,lace+.18*edge)*near*glass; c=mix(c,vec3(.78,.84,.86),foam*.85); c+=uShelf*max(0.,top)*.1*glass*near; }
#endif
  if(uSoak>0.&&uVol>0.) c*=1.-.38*uSoak*(1.-wet)*skyAt(p).g;   // chão molhado
#ifndef OBJ
  float slope=1.-dot(N,Ng); c*=1.+.35*smoothstep(.08,.45,slope)*(1.-glass);
#endif
                                                        // encostas perdem a poeira escura
  float ndl=dot(Ng,S), shade=max(0.,dot(N,S))*smoothstep(-.02,.06,ndl)*shadowAt(uToBody*vV+AWAY(N)), ec=eclipse(vB/uR);
  if(uRingR.y>0.&&abs(S.z)>1e-3){ float k=-p.z/S.z; if(k>0.){ float r=length((p+S*k).xy); if(r>uRingR.x&&r<uRingR.y) ec*=1.-.9*textureLod(uRing,vec2((r-uRingR.x)/(uRingR.y-uRingR.x),.5),0.).a*uRingR.z; } }
  // Do ponto até a nave, nas unidades de planetFrag: raios, com o achatamento desfeito
  vec3 V=normalize(uToBody*-vV), light=uSunCol*ec*sunTint(ndl), sky=uSunCol*ec*skyGlow(ndl), way=uToBody*vV/uR, o=uCam; way.z/=1.-uFlat; o.z/=1.-uFlat; float len=length(way); way/=len;
  float open=1.; if(uCloudH>0.){ if(uCloudFull>.5){ sky=sky*.6+uCloudCol*light*pow(max(0.,ndl*.92+.08),.9)*.34; light*=.12; } else { vec3 q=normalize(p+S*(uVol>0.?uCloudH*.35:uDeckH)/max(ndl,.12)); float k=1.-.6*deckMap(q,foot/uR)*smoothstep(0.,.2,ndl);
    if(uVol>0.){ vec4 w=skyAt(q); k=mix(k,1.-shadeOf(w)*smoothstep(0.,.12,ndl),uVol*smoothstep(1.,.5,length(q*uR-uCam*uR)/uRng)); } open=smoothstep(.1,.75,k); light*=k; sky*=mix(1.,k,.5); } }
#ifdef OBJ
  vec3 r=objectLit(c,N,Ng,V,shade*light,light*max(0.,ndl),sky);
#else
  vec3 r=c*(shade*light+sky*(.8+.2*dot(N,Ng))+uAmb);
#endif
  if(wet>0.){ vec3 H=normalize(V+S); float nh=max(0.,dot(N,H)), nv=max(.02,dot(V,N)), fh=.02+.98*pow(1.-max(0.,dot(V,H)),5.), fr=.02+.98*pow(1.-nv,5.)/(1.+22.*rest), n2=max(nh*nh,1e-3); // reflexo mais largo quanto mais áspera a água
    float far=(pow(nh,520.)*fh*26.+pow(nh,60.)*.04), shine=min(exp((n2-1.)/(n2*2.*rest))/(6.2831853*rest*n2*n2)*fh/(4.*max(nv,.12)),60.); r+=light*wet*mix(far,shine,glass)*(1.-foam)*open*exp(-uFogK*2.5e4)*smoothstep(0.,.1,ndl);
    if(glass>.01&&uH>0.){ vec3 At,R=reflect(-V,N); R=normalize(R+Ng*max(0.,.03-dot(R,Ng))); float t=uTop/max(dot(R,Ng),.12); bool roof=uCloudFull>.5&&uCloudH>0.; vec3 a1,b1,s=airTo(p,R,0.,roof?t*uCloudH/uTop:t,-1.,roof?1.+uCloudH:0.,6,At,a1,b1); if(roof) s+=At*mix(uCloudDark,uCloudCol,.6)*light*3.2;
      if(uVol>0.&&!roof&&uCloudH>0.){ vec4 w=skyAt(normalize(p+R*uCloudH*.45/max(dot(R,Ng),.06))); s=mix(s,uCloudCol*(uSunCol*ec*sunTint(ndl)*max(0.,ndl*.9+.1)*mix(.75,.2,max(w.g,w.r*w.r))+sky*.8),smoothstep(.2,.7,w.r)*.85*uVol); } r=mix(r,s,glass*fr*(1.-foam)*smoothstep(.02,.004,len)); } }   // o céu refletido na água
  if(uSpec>0.){ vec3 H=normalize(V+S); r+=light*uSpec*pow(max(0.,dot(N,H)),18.)*.25*shade; }
  if(uGlow>0.){ float g=m.w*(.55+.9*fbm(vL/64.,4)); if(uNight>0.) g*=mix(1.,2.6*step(.8,cellN(vL/16.,64.))*smoothstep(.42,.6,cellN(vL/256.,4.)*.6+cellN(vL/64.,16.)*.4),smoothstep(90.,10.,foot)); r+=uGlowCol*uGlow*g*g*mix(1.,smoothstep(.12,-.1,ndl),uNight)*(1.-wet); }
  r+=lamp(c,N,V+Ng*.8,dist);
  if(uFlash>0.){ vec3 f=uFlashAt-vB, k=normalize(f); r+=c*vec3(.6,.75,1.)*uFlash*max(0.,dot(N,k))*2.4/(1.+dot(f,f)/4e6); }   // clarão de um raio
  if(uH>0.){ vec3 pass; float t0=0., D=length(o), R2=1.+uTop; if(D>R2){ float tc=-dot(o,way); t0=max(0.,tc-sqrt(max(0.,R2*R2-dot(o,o)+tc*tc))); } r=veil(o,way,min(t0,len),len,10,r,pass)*uGain; }
  gl_FragColor=safe(vec4(r,1.));
}`;

// O chão dos corpos irregulares: sem mapa, a cor, a luz e a sombra são as contas de rockFrag, que desenha o corpo visto do espaço
export const rockGroundFrag = /* glsl */`${NOISE}${LIGHT}${ROCK}
#define uGrain min(1.,uTone*2.)
#define uReal 0.
${SOIL}
uniform vec3 uUp; centroid varying vec3 vS;
//@object
void main(){
  float dist=length(vV), ray=vS.y, n, r2; vec3 p=vB/uR, V=normalize(uToBody*-vV), N;
#ifdef OBJ
  N=dot(vN.xyz,vN.xyz)>0.?normalize(vN.xyz):uUp; p-=uUp*vS.z;   // as pedras não trazem inclinação no vértice: ela sai da forma, em objectAt
#else
  N=normalize(vN.xyz);
  // O ponto volta à superfície sem os detalhes finos, onde rockFrag faz as contas. Longe, os triângulos são maiores que as crateras pequenas: a inclinação vem da própria conta da forma, como no corpo visto do espaço
  p-=N*vS.z; float far=smoothstep(.08,.25,dist/uR); if(far>0.){ float h0=rock(p,6,r2); ray=mix(ray,r2,far); float e=max(dist/uPx/uR*1.1,.0012); vec3 G=vec3(rock(p+vec3(e,0,0),6,r2),rock(p+vec3(0,e,0),6,r2),rock(p+vec3(0,0,e),6,r2))-h0; N=normalize(mix(N,normalize(G),far)); }
#endif
  vec3 c=rockColor(p,ray,n);
#ifdef OBJ
  objectAt(N,c,uUp);
#endif
  c*=1.+vN.w*uTone; if(GRAINY) grain(dist/uPx,N,c); c*=1.+.5*uTone*smoothstep(.08,.45,1.-dot(N,uUp));
  float ndl=dot(N,uSun), sh=clamp(vS.x,0.,1.)*shadowAt(uToBody*vV+AWAY(N)), L=max(0.,ndl); L=mix(L,sqrt(L)*.85,.35); vec3 H=normalize(V+uSun);
#ifdef OBJ
  vec3 light=uSunCol*eclipse(p)*clamp(vS.x,0.,1.), r=objectLit(c,N,uUp,V,L*sh*uSunCol*eclipse(p),light*max(0.,dot(uUp,uSun)),vec3(0.));
#else
  vec3 r=c*(L*sh*uSunCol*eclipse(p)+uAmb)+uSunCol*uSpec*pow(max(0.,dot(N,H)),22.)*.4*L*sh;
#endif
  r+=lamp(c,N,V+uUp*.8,dist); gl_FragColor=safe(vec4(r,1.));
}`;

export const coverVert = /* glsl */`varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
/** O que cobre a esfera: a malha do chão e, em volta dela, o céu. Enquanto a malha ainda aparece aos poucos, o ar é o da esfera. */
export const coverFrag = /* glsl */`${NOISE}${LIGHT}
uniform sampler2D uTex,uT0,uT1,uVolT,uVolD,uDepth; uniform mat3 uToBody; uniform vec2 uTan; uniform float uA,uW,uR,uFlat,uFloor,uVolOn,uGas,uGasTop,uBands,uFlow,uGlow,uNight,uDay; uniform vec3 uGlowCol;${DEPTH}${AIR}${DECK}
varying vec2 vUv;
/** Nuvens, desenhadas com menos pontos: dos quatro vizinhos, valem os que estão à mesma distância, para as montanhas não ganharem halo */
vec4 volume(vec2 uv,float here){ ivec2 S=textureSize(uVolT,0); vec2 q=uv*vec2(S)-.5, i=floor(q), f=q-i; vec4 c=vec4(0.); float t=0.; for(int k=0;k<4;k++){ ivec2 g=ivec2(k&1,k>>1), at=clamp(ivec2(i)+g,ivec2(0),S-1); vec2 b=mix(1.-f,f,vec2(g)); float w=(b.x*b.y+.002)*exp(-min(abs(texelFetch(uVolD,at,0).g-here)*5.,20.))+1e-7; c+=w*texelFetch(uVolT,at,0); t+=w; } return c/t; }
/** Topo opaco de um gigante gasoso: o mapa, como em planetFrag, com faixas e redemoinhos menores que os pontos dele */
vec3 gasFloor(vec3 p,vec3 V,float t){ float mu=max(dot(p,V),.02), foot=t/uPx/sqrt(mu), lod=log2(max(foot*uW/6.2831853,1e-4)); vec2 uv=vec2(fract(atan(p.y,p.x)/6.2831853+.5),asin(clamp(p.z,-1.,1.))/3.14159265+.5);
  float sp=(n3(vec3(p.z*uBands*.5+3.,1.,7.))-.5), ph=uTime*.012, f0=fract(ph), f1=fract(ph+.5), w=abs(f0*2.-1.); vec2 k=vec2(sp*uFlow,0.); vec4 a=mix(textureLod(uT0,uv+k*f0,lod),textureLod(uT0,uv+k*f1,lod),w), m=mix(textureLod(uT1,uv+k*f0,lod),textureLod(uT1,uv+k*f1,lod),w); vec3 c=a.rgb*a.rgb;
  float f=uW*.08, amp=.5, n=0., near=smoothstep(.17,.05,uAlt); if(near>0.){ vec3 u=p*vec3(1.,1.,2.4); u+=(vec3(n3(p*f*.5),n3(p*f*.5+7.),n3(p*f*.5+19.))-.5)*1.6/f; for(int i=0;i<8+uNil;i++){ float g=amp*smoothstep(1.2,.3,foot*f); if(g<=0.) break; n+=g*(n3(u*f+float(i)*7.3)-.5); f*=2.05; amp*=.6; } } c*=1.+n*.9*near;
  float ndl=dot(p,uSun), lit=.86*pow(max(0.,ndl*.94+.06),.9)*(.66+.34*sqrt(mu)); vec3 r=c*(lit*uSunCol*eclipse(p)*sunTint(ndl)*mix(1.,.62,near*uVol)+uAmb);
  if(uGlow>0.){ float g=m.w, dark=mix(1.,smoothstep(.12,-.1,ndl),uNight), hot=mix(1.,.25+1.4*smoothstep(-.35,1.,ndl),uDay); r+=uGlowCol*uGlow*g*g*dark*hot; } return r; }
void main(){
  vec4 g=texture2D(uTex,vUv); if(uGas<.5&&(uH<=0.&&uFogK<=0.||uA<1.)){ gl_FragColor=g*uA; return; }
  float z=1./(1.-uFlat); vec3 o=uCam, d=uToBody*vec3((vUv*2.-1.)*uTan,-1.); o.z*=z; d.z*=z; float dl=length(d); d/=dl; vec4 far=vec4(0.);
  if(g.a<.999){
  float R2=1.+uTop, tc=-dot(o,d), b2=max(0.,dot(o,o)-tc*tc), q=R2*R2-b2, s=sqrt(max(0.,q)); vec3 pass=vec3(1.), c=vec3(0.);
  float rf=1.; if(uGas>.5&&uVol>0.&&tc>0.){ float r1=1.+min(uGasTop*.45/uR,uAlt*.85), q1=r1*r1-b2; if(q1>0.){   // longe, o piso sobe até a altura média das nuvens que ele representa; a busca acha onde o raio o encontra
    float lo=tc-sqrt(q1), hi=tc-sqrt(max(0.,1.-b2)); for(int i=0;i<10+uNil;i++){ float t=.5*(lo+hi), e=tc-t; rf=1.+(r1-1.)*uVol*smoothstep(.3,.8,t*uR/uRng); if(b2+e*e<rf*rf) hi=t; else lo=t; } rf=1.+(r1-1.)*uVol*smoothstep(.3,.8,hi*uR/uRng); } }
  if(uGas>.5&&b2<rf*rf&&tc>0.){ float t1=tc-sqrt(rf*rf-b2); vec3 p=normalize(o+d*t1), back=gasFloor(p,-d,t1); c=veil(o,d,max(0.,tc-s),t1,12,back,pass); pass=vec3(0.);
    float rim=mix(1.,smoothstep(0.,.035,-dot(p,d)),uVol); if(rim<1.){ vec3 ps=vec3(1.), sk=veil(o,d,max(0.,tc-s),tc+s,20,vec3(0.),ps); c=mix(sk,c,rim); pass=ps*(1.-rim); } }   // a borda do piso se desfaz no céu, como nuvens ao longe
  else if(q>0.&&tc+s>0.){ float t1=tc+s, f=uFloor*uFloor-b2; if(f>0.&&tc>0.) t1=tc-sqrt(f); c=veil(o,d,max(0.,tc-s),t1,20,vec3(0.),pass); }
  far=vec4(c*uGain,1.-dot(pass,vec3(.3333))); if(uVolOn>.5){ vec4 v=volume(vUv,log2(1e9)); far=v+(1.-v.a)*far; } }   // o que está atrás do chão, já com as nuvens: na borda de um morro ou do mar, só a parte de céu do ponto recebe isto
  if(uVolOn>.5&&g.a>0.){ ivec2 at=ivec2(gl_FragCoord.xy); float dep=texelFetch(uDepth,at,0).r; if(dep>=1.) dep=min(min(texelFetch(uDepth,at+ivec2(1,0),0).r,texelFetch(uDepth,at-ivec2(1,0),0).r),min(texelFetch(uDepth,at+ivec2(0,1),0).r,texelFetch(uDepth,at-ivec2(0,1),0).r)); vec4 v=volume(vUv,log2(1.+(dep>=1.?1e9:metres(dep)*dl))); g=v*g.a+(1.-v.a)*g; }
  vec4 outc=g+(1.-g.a)*far;
  gl_FragColor=safe(outc*uA);
}`;
