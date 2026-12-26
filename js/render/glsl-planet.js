// Shaders dos planetas, luas e asteroides.
//
// 1. solidFrag e gasFrag "assam" a superfície em dois mapas equirretangulares: cor + nuvens, relevo + água + luz própria.
// 2. planetFrag desenha a esfera com esses mapas, a atmosfera, as nuvens, os anéis e as sombras.
// 3. rockFrag desenha corpos irregulares marchando raios contra uma forma deformada, sem mapa.
import { LATTICE, SAFE } from './glsl.js';
import { AIR } from './glsl-air.js';

// Regras para o compilador do Direct3D (FXC), que no Windows traduz todo shader:
// - ele desenrola todo laço de tamanho conhecido e copia toda função no lugar de cada chamada. Um laço com `+uNil`, que vale sempre 0, continua
//   sendo laço. Sem isso, o shader do solo levava mais de um minuto para compilar em um notebook, e o navegador derrubava o WebGL;
// - um shader com mais de uma saída é compilado de novo no primeiro uso, com tudo parado. Os pesados têm uma saída só (ver RAW).
export const NOISE = /* glsl */`${SAFE}
uniform int uNil;
${LATTICE}vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float fbm(vec3 p,int n){ float s=0.,a=.5,t=0.; for(int i=0;i<n+uNil;i++){ s+=a*n3(p); t+=a; p=p.yzx*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s/t; }
float ridge(vec3 p,int n){ float s=0.,a=.5,t=0.,w=1.; for(int i=0;i<n+uNil;i++){ float r=1.-abs(n3(p)*2.-1.); r*=r; s+=a*r*w; w=clamp(r*1.6,0.,1.); t+=a; p=p.yzx*2.07+vec3(5.1,2.7,8.3); a*=.5; } return s/t; }
vec3 warp3(vec3 p){ return vec3(n3(p),n3(p+17.3),n3(p+41.7))-.5; }
// Crateras: cada célula do espaço pode ter uma. ray: raios claros das mais novas.
float craters(vec3 p,float dens,inout float ray){
  vec3 i=floor(p),f=p-i,s=step(.5,f)*2.-1.; float h=0.;
  for(int k=0;k<8+uNil;k++){ vec3 g=i+vec3(k&1,(k>>1)&1,k>>2)*s, r=h33(g+3.7); if(r.z>dens) continue;
    vec3 c=g+.27+.46*h33(g+11.1); float R=.09+.27*r.x*r.x, d=length(p-c)/R; if(d>2.6) continue;
    float bowl=d<1.?(d*d-1.)*min(1.,.6+.4*r.y):0.; if(R>.2) bowl=max(bowl,-.62+.35*exp(-d*d*40.));        // fundo chato e pico central nas grandes
    float rim=exp(-sq((d-1.)*(d<1.?6.:3.2)))*.42; h+=(bowl+rim)*R;
    if(r.y>.86){ vec3 q=normalize(p-c); ray+=smoothstep(2.6,.2,d)*(.35+.65*n3(q*9.+g)); }
  } return h; }
`;

export const quadVert = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

/** Uma saída só, com até dois pontos de mapa de 8 bits por canal. joinFrag os separa */
const RAW = /* glsl */`layout(location=0) out uvec4 raw; uint byte4(vec4 v){ uvec4 b=uvec4(clamp(v,0.,1.)*255.+.5); return b.x|b.y<<8|b.z<<16|b.w<<24; }`;
const BAKE = /* glsl */`${RAW}
varying vec2 vUv; uniform vec3 uSeed,uP0,uP1,uP2,uP3,uP4; uniform float uW; uniform vec4 uMark[8]; uniform vec4 uMarkC[8]; uniform float uMarkK[8]; uniform int uMarks;
vec3 dirOf(vec2 uv){ float lon=(uv.x-.5)*6.2831853,lat=(uv.y-.5)*3.14159265,c=cos(lat); return vec3(c*cos(lon),c*sin(lon),sin(lat)); }
vec3 pal(float t){ t=clamp(t,0.,1.)*4.; return t<1.?mix(uP0,uP1,t):t<2.?mix(uP1,uP2,t-1.):t<3.?mix(uP2,uP3,t-2.):mix(uP3,uP4,t-3.); }
`;

export const solidFrag = /* glsl */`${NOISE}${BAKE}
uniform float uCrater,uRay,uCrack,uRidge,uDune,uVolc,uLava,uFreq,uRelief,uSea,uVeg,uIce,uTwo,uBelt,uMare,uEye,uHot,uSoft,uGain,uMapOn,uExtraOn,uBloom; uniform int uOct;
uniform vec3 uSeaCol,uShelf,uVegCol,uTwoCol,uCrackCol,uTint; uniform sampler2D uMap,uExtra;
float rays;
float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
float marksH(vec3 p){ float h=0.; for(int i=0;i<uMarks;i++){ float ty=uMarkC[i].w, d=acos(clamp(dot(p,uMark[i].xyz),-1.,1.))/uMark[i].w; if(d>3.) continue;
    float a=d+(n3(p*9.+float(i)*7.)-.5)*.12;
    if(ty==1.||ty==4.) h+=((a<1.?max(a*a-1.,-.55)*.8:0.)+.45*exp(-sq((a-1.)*5.))+.3*exp(-a*a*60.))*uMark[i].w*9.*(ty==4.?.5:1.);
    else if(ty==3.) h+=sin(a*26.)*.35*smoothstep(1.,.75,a)*uMarkK[i];
    else if(ty==2.) h-=.3*smoothstep(1.,.5,a)*smoothstep(.35,0.,abs(fract(p.x*7.+n3(p*6.)*.5)-.5)); }
  return h; }
float cracks(vec3 p){ float c=0.; vec3 q=p*1.7+warp3(p*2.3)*.9; for(int i=0;i<4+uNil;i++){ float w=.012+.012*float(i&1), a=abs(fbm(q,3)-.5); c=max(c,smoothstep(w*1.7,w*.2,a)*(.55+.45*n3(p*4.+float(i)*9.))); q=q.zxy*1.55+3.3; } return c; }
float height(vec3 p){
  rays=0.; vec3 q=p*uFreq+uSeed; float h;
  if(uMapOn>.5){ vec2 uv=vec2(atan(p.y,p.x)/6.2831853+.5,asin(clamp(p.z,-1.,1.))/3.14159265+.5);
    if(uExtraOn>.5){ float e=textureLod(uExtra,uv,0.).b; h=e>.1?.05+e*1.5+(fbm(q*24.,4)-.5)*.35*e:-.3; return h; }
    h=lum(textureLod(uMap,uv,0.).rgb)*1.1+(fbm(q*9.,uOct)-.5)*.7*uRelief; }
  else {
    vec3 w=q+warp3(q*1.4)*.8; h=(fbm(w,uOct)-.5)*3.;
    if(uRidge>0.){ float m=smoothstep(-.1,.6,h+(n3(q*2.1+5.)-.5)*1.2); h+=(ridge(q*3.1,uOct)-.25)*uRidge*m*.9; }
    if(uDune>0.){ float a=n3(q*2.+9.); h+=sin(dot(p,vec3(23.,9.,61.))*2.4+fbm(q*5.,3)*22.)*.05*uDune*smoothstep(.45,.65,a); }
  }
  if(uCrater>0.){ float f=2.6,a=1.; float land=uSea>-1.5?smoothstep(uSea-.05,uSea+.1,h):1.; for(int k=0;k<uOct;k++){ h+=craters(p*f+uSeed*1.3+float(k)*5.,min(.8,.42*uCrater+.05*float(k)),rays)/f*13.*min(1.,uCrater)*land*a; f*=1.95; a*=.95; } }
  if(uCrack>0.) h-=cracks(p+uSeed*.1)*.25*uCrack;
  if(uLava>0.) h-=.35*uLava*smoothstep(.12,0.,abs(fbm(q*2.6,4)-.5));
  if(uBelt>0.) h+=1.1*uBelt*exp(-sq(p.z*28.))*(.6+.8*n3(p*30.));
  return h+marksH(p);
}
void main(){
  vec3 p=dirOf(vUv), q=p*uFreq+uSeed; float lat=(vUv.y-.5)*3.14159265, h, ray, e=3.14159265*2./uW, bump=.02*uRelief; vec2 sl;
  for(int k=2+uNil;k>=0;k--){ h=height(dirOf(vUv+(k==1?vec2(e/max(cos(lat),.02)/6.2831853,0.):k==2?vec2(0.,e/3.14159265):vec2(0.)))); if(k==1) sl.x=h; else if(k==2) sl.y=h; } ray=rays; sl=(sl-h)/e*bump; // ao norte, ao leste e, por último, no ponto: em um laço, o compilador copia a conta da altura uma vez, e não três
  float fine=fbm(q*7.,4), patches=fbm(q*1.3+31.,4), sea=0., glow=0.;
  vec3 c;
  if(uMapOn>.5){ c=texture(uMap,vUv).rgb; c*=c; float l=lum(c); if(uSoft>0.) c=mix(c,mix(vec3(l),pal(l*1.6),.7),uSoft); c*=uTint*uGain*(.86+.28*fine); }
  else {
    float grit=fbm(q*19.+7.,4), t=.42+h*.36+(fine-.5)*.7; c=pal(t); c=mix(c,pal(.5+(patches-.5)*3.2),.5); c*=.8+.4*smoothstep(.25,.75,grit);
    if(uMare>0.) c*=mix(1.,.52,uMare*smoothstep(.5,.62,patches)*smoothstep(.35,-.4,h));
    c+=c*uRay*min(ray,1.6)*.75; c=mix(c,uP4,uRay*min(ray,1.)*.4);
  }
  if(uTwo>0.){ float a=smoothstep(-.22,.22,p.y+(fbm(q*2.2,4)-.5)*.9-.05+abs(p.z)*-.25*sign(p.y)); c=mix(c,uTwoCol*(.7+.6*fine),uTwo*a*(1.-smoothstep(.72,.95,abs(p.z)))); }
  if(uCrack>0.){ float k=cracks(p+uSeed*.1); c=mix(c,uCrackCol,k*uCrack*.8); }
  for(int i=0;i<uMarks;i++){ float ty=uMarkC[i].w, d=acos(clamp(dot(p,uMark[i].xyz),-1.,1.))/uMark[i].w; if(d>(ty==4.?9.:1.6)) continue; float a=d+(fbm(p*(3./uMark[i].w)+float(i)*9.,4)-.5)*.75, k=uMarkK[i];
    if(ty==0.) c=mix(c,uMarkC[i].rgb*(.85+.3*fine),k*smoothstep(1.08,.8,a));
    else if(ty==1.) c=mix(c,uMarkC[i].rgb*(.8+.4*fine),.5*k*smoothstep(1.,.7,a));
    else if(ty==2.) c=mix(c,uMarkC[i].rgb,k*.85*smoothstep(1.,.6,d)*smoothstep(.2,.0,abs(fract(p.x*7.+n3(p*6.)*.5)-.5)));
    else if(ty==3.) c*=mix(1.,.72+.4*sin(a*26.),.6*k*smoothstep(1.05,.8,a));
    else { vec3 z=normalize(p-uMark[i].xyz*dot(p,uMark[i].xyz)); float s=pow(max(0.,n3(z*8.+float(i))),2.5)*2.2; c=mix(c,uMarkC[i].rgb,k*clamp(smoothstep(1.2,.6,d)+s*smoothstep(9.,1.,d)*.55,0.,1.)); } }
  if(uVolc>0.){ // Io: caldeiras escuras com halos de enxofre
    float f=3.; for(int k=0;k<3+uNil;k++){ vec3 u=p*f+uSeed, i=floor(u), s=step(.5,u-i)*2.-1.; for(int j=0;j<8+uNil;j++){ vec3 g=i+vec3(j&1,(j>>1)&1,j>>2)*s, r=h33(g+2.2); if(r.z>.5*uVolc) continue; vec3 o=g+.3+.4*h33(g+8.); float d=length(u-o)/(.08+.2*r.x)+(n3(u*6.)-.5)*.5;
      c=mix(c,r.y>.6?uP4:r.y>.3?uP3*1.1:uP0,.75*smoothstep(1.3,.7,d)); float pit=smoothstep(.36,.22,d); c=mix(c,vec3(.02,.015,.012),pit); if(r.y>.45) glow=max(glow,pit*smoothstep(.3,.05,d+n3(u*22.)*.25)); } f*=1.9; } }
  float cold=abs(p.z)+(fbm(q*4.,4)-.5)*.16;
  if(uVeg>0.){ float wet=smoothstep(.3,.5,fbm(q*1.7+71.,4)+.07*cos(lat*6.)), warm=smoothstep(uIce+.02,uIce-.14,cold)*smoothstep(1.1,.5,h-uSea); c=mix(c,uVegCol*(.6+.8*fine),uVeg*wet*warm); }
  if(uSea>-1.5){ float d=uSea-h; sea=smoothstep(-.012,.012,d); vec3 w=mix(uShelf,uSeaCol,smoothstep(0.,.42,d))*(.92+.16*patches); if(uBloom>0.){ vec3 s=p*2.6+uSeed.yzx; s+=warp3(s*1.2)*1.6; s+=warp3(s*3.1+5.)*.5; w=mix(w,uShelf*1.15,uBloom*.8*smoothstep(.5,.74,fbm(s,6))); w*=1.-.25*uBloom*smoothstep(.5,.25,fbm(s*.6+9.,4)); } c=mix(c*mix(1.,1.18,smoothstep(.06,0.,-d)),w,sea); }
  if(uExtraOn>.5){ vec4 x=texture(uExtra,vUv); sea=x.b>.1?0.:1.; vec3 t=c; c=mix(c,mix(uSeaCol,c*1.3,.28),sea*step(lum(t),.25)); glow=x.g*(1.-sea); if(lum(t)>.3) sea=0.;
    float e=(fbm(q*9.,5)-.5)*.022, f=sea*max(smoothstep(.976,.988,p.z+e),smoothstep(.935,.955,e-p.z)); c=mix(c,vec3(.8,.86,.92)*(.82+.26*fine),f); sea*=1.-f; } /* a foto não traz o gelo que flutua no Ártico e em volta da Antártida */
  if(uIce<1.5){ float f=smoothstep(uIce-.015,uIce+.03,cold+max(0.,h-max(uSea,-.2))*.16); c=mix(c,vec3(.82,.87,.92)*(.86+.22*fine),f); sea*=1.-f; }
  if(uEye>0.){ float f=smoothstep(.12,-.1,p.x+(fbm(q*3.,4)-.5)*.35-mix(-.25,.25,uEye-.5)); c=mix(c,vec3(.78,.85,.9)*(.82+.28*fine),f); sea*=1.-f; }
  if(uLava>0.){ // rede de fendas incandescentes; nos mundos travados, um oceano de magma do lado diurno
    float a=abs(fbm(q*2.6,5)-.5), b=abs(fbm(q*6.3+4.,4)-.5), n=max(smoothstep(.07*uLava+.01,0.,a),.75*smoothstep(.045*uLava,0.,b)), pool=uHot*smoothstep(1.05-.75*uLava,1.25-.75*uLava,p.x+(fbm(q*2.4,4)-.5)*.6);
    pool=max(pool,smoothstep(.62,.72,patches)*uLava*.8*(1.-uHot)); glow=max(n*(.45+.55*uLava),pool*(.65+.45*fine-.5*smoothstep(.04,0.,b))); sl*=1.-pool; }
  if(sea>0.) sl*=1.-sea;
  raw=uvec4(byte4(vec4(sqrt(clamp(c,0.,1.)),0.)),byte4(vec4(clamp(sl,-1.,1.)*.5+.5,sea,clamp(glow,0.,1.))),0u,0u);
}`;

/** As nuvens do mapa, em um shader próprio: dois médios compilam bem mais rápido que um enorme, e ao mesmo tempo */
export const deckFrag = /* glsl */`${NOISE}${BAKE}
uniform float uFreq,uExtraOn,uCover,uStyle,uLayers; uniform sampler2D uExtra;
vec3 tiers=vec3(0.);
/** De ruído a fração: o ruído somado se acumula perto de 0,5, e aqui cada valor de 0 a 1 passa a cobrir a mesma área */
float even(float x,float w){ return smoothstep(.5-w,.5+w,x); }
/**
 * Nuvens separadas, em três alturas. Os grandes sistemas (sys) só aumentam ou diminuem a chance de haver nuvem: quem decide onde cada uma está é um
 * ruído bem menor que um continente. Por isso nenhuma região inteira fica sem nada nem fechada por completo. photo: nuvens da foto da Terra
 */
float skies(vec3 p,float lat,float photo){
  float wet=.5+.5*cos(lat*6.); vec3 z=p*2.2+uSeed.zxy; z+=warp3(z*1.1)*1.5; z+=warp3(z*2.7+7.)*.55;   // chuvosas no equador e a 60 graus, secas a 30
  float sys=even(fbm(z*vec3(1.,1.,1.5),6),.24), g=fbm(p*vec3(8.,8.,11.)+uSeed+warp3(p*3.)*1.5+warp3(p*9.+3.)*.7,6), s=fbm(p*46.+uSeed.yzx+warp3(p*17.)*1.8,5);
  float want=clamp(uCover*(.5+.42*wet)+(sys-.5)*.62*min(1.,uCover*2.),uCover*.38,.9), u=even(g*.66+s*.34,.2);
  float low=smoothstep(.88-want,1.42-want*.8,u)*mix(.72,1.,smoothstep(.45,.9,sys))*mix(.7,1.12,smoothstep(.35,.62,s)); low=min(1.,low); if(uLayers<.5) return low*.8;
  float mid=0., high=0.; { vec3 m=p*3.4+uSeed.yzx*1.3; m+=warp3(m*1.4)*1.3; float v=even(fbm(m*vec3(1.,1.,1.7),5)*.55+fbm(p*24.+warp3(p*9.)*2.2,4)*.45,.19), w=.1+uCover*(.3+.35*sys); mid=smoothstep(1.-w,1.3-w,v)*.9; }
  { vec3 m=vec3(p.xy,p.z*2.6)*2.4+uSeed.zxy; m+=warp3(p*2.6+uSeed)*1.8; vec3 r=p+warp3(p*2.2+uSeed.yzx)*.16+warp3(p*9.)*.035; float v=even(fbm(m,5)*.75+fbm(p*17.+uSeed,4)*.25,.2), f=even(fbm(vec3(r.xy*9.,r.z*50.)+uSeed,6),.26), w=.3+uCover*.5; high=smoothstep(1.-w,1.6-w,v*.72+f*.28)*(.6+.4*f); }
  if(uExtraOn>.5){ low=max(photo,low*.55*smoothstep(.35,.05,photo)); mid*=.55; high*=.8; }
  tiers=vec3(low,mid,high); return 1.-(1.-low)*(1.-.62*mid); }
void main(){
  vec3 p=dirOf(vUv), q=p*uFreq+uSeed; float lat=(vUv.y-.5)*3.14159265;
  float cl=0.;
  if(uCover>0.){
    if(uExtraOn>.5) cl=texture(uExtra,vUv).r;
    else if(uStyle>.5){ vec3 z=vec3(p.xy*mat2(cos(lat*lat*2.),-sin(lat*lat*2.),sin(lat*lat*2.),cos(lat*lat*2.)),p.z*(uStyle>1.5?2.5:4.)); z+=warp3(z*1.6+uSeed)*.9; cl=.55+.45*smoothstep(.3,.72,fbm(z*vec3(1.3,1.3,2.2)+uSeed,5)); if(uStyle>1.5) cl=mix(.85,cl,.35); if(uCover<.99) cl*=smoothstep(uCover,uCover-.35,fbm(q*1.4+5.,4)); }
    if(uStyle<.5) cl=skies(p,lat,cl);
  }
  raw=uvec4(byte4(vec4(tiers,cl)),0u,0u,0u);
}`;

/** Separa o que solidFrag, deckFrag e gasFrag calcularam nos mapas do corpo: cor + nuvens, relevo + água + luz própria e, com um terceiro mapa, as três alturas de nuvens */
export const joinFrag = /* glsl */`precision highp usampler2D; uniform usampler2D uSurf,uSkies; uniform float uDeck; uniform int uFrom;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
vec4 part(uint b){ return vec4(b&255u,b>>8&255u,b>>16&255u,b>>24)/255.; }
void main(){ ivec2 at=ivec2(gl_FragCoord.xy)-ivec2(0,uFrom); uvec4 s=texelFetch(uSurf,at,0); vec4 k=uDeck>.5?part(texelFetch(uSkies,at,0).x):vec4(0.); o0=part(s.x); if(uDeck>=0.) o0.a=k.a; o1=part(s.y); o2=vec4(k.rgb,1.); }`;

export const gasFrag = /* glsl */`${NOISE}${BAKE}
uniform float uBands,uTurb,uContrast,uWisps,uHex,uPolar,uMapOn,uWash,uSwirl,uGrad,uAurora; uniform vec3 uTint; uniform sampler2D uMap; uniform int uStorms; uniform vec4 uStorm[8]; uniform vec4 uStormC[8];
float band(float y){ return n3(vec3(y*uBands*.5+uSeed.x,uSeed.y,3.)); }
void main(){
  vec3 p=dirOf(vUv); float lat=(vUv.y-.5)*3.14159265, storm=0.; vec3 stain=vec3(0.); vec3 q=p;
  for(int i=0;i<uStorms;i++){ // tempestades: o fluxo gira em torno do centro
    vec3 c=uStorm[i].xyz; vec3 ex=normalize(cross(vec3(0.,0.,1.),c)), ey=cross(c,ex), d=q-c; float x=dot(d,ex)*.58,y=dot(d,ey),r=length(vec2(x,y))/uStorm[i].w; if(r>3.||dot(q,c)<0.) continue;
    float a=uStormC[i].w*4.2*exp(-r*r*1.5)*(c.z>0.?-1.:1.), s=sin(a),k=cos(a); q=normalize(q+ex*((x*k-y*s)-x)/.58+ey*((x*s+y*k)-y));
    float w=smoothstep(1.05,.72,r+(fbm(p*vec3(14.)/(uStorm[i].w*6.)+a*.4,3)-.5)*.35); storm=max(storm,w); stain=mix(stain,uStormC[i].rgb*(.8+.45*smoothstep(.2,.9,r)*n3(vec3(r*9.,a*2.,1.))),w); }
  vec3 u=q; if(uSwirl>0.){ vec3 s=q*vec3(1.5,1.5,2.4)+uSeed; vec3 a=warp3(s); u+=(a*1.1+warp3(s*2.2+a*3.)*.6)*vec3(1.,1.,.75)*uSwirl; }
  for(int i=0;i<4+uNil;i++){ float f=3.5*exp2(float(i)*1.05); vec3 w=warp3(u*vec3(f*.55,f*.55,f*1.5)+uSeed); float edge=.35+.65*smoothstep(.02,.25,abs(band(q.z+.02)-band(q.z-.02))*uBands*.4); u+=vec3(w.x,w.y,w.z*.42)*uTurb*.42/f*edge*3.2; }
  float y=u.z, b=band(y), fineband=n3(vec3(y*uBands*2.6+7.,uSeed.z,1.)), thread=fbm(vec3(u.xy*3.,y*uBands*5.)+uSeed,5), wisp=fbm(vec3(u.xy*5.,u.z*26.)+uSeed.yzx,5);
  float t=.5+((b-.5)*1.5+(fineband-.5)*.42)*uContrast+(thread-.5)*.5*uContrast*(.35+.65*uTurb);
  if(uHex>0.&&p.z>.9){ float an=atan(p.y,p.x), hx=length(p.xy)*cos(mod(an,1.0471976)-.5235988); t+=.28*(smoothstep(.235,.228,hx)-smoothstep(.21,.2,hx)); }
  float cap=smoothstep(.72,.98,abs(p.z)); t=mix(t,.36+(fbm(q*9.+uSeed+warp3(q*6.)*2.,5)-.5)*1.1*uContrast,cap*.7); t+=uPolar*cap*.4;
  vec3 c=pal(t); c=mix(c,uP4,smoothstep(.62,.8,fineband)*.35*uContrast);
  if(uMapOn>.5){ vec2 v=vec2(atan(u.y,u.x)/6.2831853+.5,asin(clamp(q.z+(u.z-q.z)*.5,-1.,1.))/3.14159265+.5); vec3 m=textureLod(uMap,v,0.).rgb; m*=m; float l=dot(m,vec3(.3,.55,.15)); m=mix(m,vec3(l),uWash)*1.35; m*=.82+.36*thread; c=mix(m*uTint,c,.12); }
  if(uGrad>0.) c=mix(c,mix(uP4,uP0,.35)*(.75+.5*thread),uGrad*smoothstep(.25,.95,abs(p.z)+(wisp-.5)*.2));
  c=mix(c,stain,storm*.88); c=mix(c,vec3(.93,.95,.98),uWisps*smoothstep(.62,.8,wisp)*.6*smoothstep(.85,.3,abs(p.z)));
  float lum=clamp(.25+.75*smoothstep(.75,.15,t)+(wisp-.5)*.4,0.,1.);
  if(uAurora>.5){ float la=abs(p.z)+(n3(p*5.+uSeed)-.5)*.045; lum=exp(-sq((la-.925)*34.))*(.35+.65*smoothstep(.25,.7,fbm(vec3(normalize(p.xy+1e-5)*9.,p.z*6.)+uSeed,4))); } // auroras
  raw=uvec4(byte4(vec4(sqrt(clamp(c,0.,1.)),clamp(t,0.,1.))),byte4(vec4(.5,.5,0.,lum)),0u,0u);
}`;

export const bodyVert = /* glsl */`uniform vec4 uRect; uniform mat3 uCamRot; uniform vec2 uTan; varying vec3 vD;
void main(){ vec2 s=mix(uRect.xy,uRect.zw,position.xy*.5+.5); vD=uCamRot*vec3(s*uTan,-1.); gl_Position=vec4(s,0.,1.); }`;

export const LIGHT = /* glsl */`
varying vec3 vD; uniform vec3 uCam,uSun,uSunCol; uniform float uPx,uFade,uSunSize,uTime,uAmb; uniform vec4 uOcc[4];
float eclipse(vec3 p){ float l=1.; for(int i=0;i<4;i++){ if(uOcc[i].w<=0.) continue; vec3 v=uOcc[i].xyz-p; float a=dot(v,uSun); if(a<=0.) continue; float b=length(v-uSun*a), pen=max(a*uSunSize,uOcc[i].w*.02); l*=mix(1.,smoothstep(uOcc[i].w-pen,uOcc[i].w+pen,b),min(1.,sq(uOcc[i].w/max(pen,1e-6)))); } return l; }
`;

export const planetFrag = /* glsl */`${NOISE}${LIGHT}${AIR}
uniform sampler2D uT0,uT1,uT2,uRing; uniform vec4 uRingR; uniform vec3 uRingTint; uniform float uW,uFlat,uSpin,uCloudSpin,uCloudH,uDeckH,uHighH,uCloudFull,uGas,uSpec,uGlow,uNight,uDay,uFlow,uDetail,uBands,uGrow,uGone;
uniform vec3 uGlowCol,uCloudCol,uCloudDark;
const float PI=3.14159265;
vec2 uvOf(vec3 p,float a){ return vec2(fract((atan(p.y,p.x)-a)/(2.*PI)+.5),asin(clamp(p.z,-1.,1.))/PI+.5); }
vec4 ringAt(float r,float foot){ if(r<uRingR.x||r>uRingR.y) return vec4(0.); float u=(r-uRingR.x)/(uRingR.y-uRingR.x), l=log2(max(1.,foot/(uRingR.y-uRingR.x)*float(textureSize(uRing,0).x))); vec4 c=textureLod(uRing,vec2(u,.5),l); return vec4(c.rgb,c.a*uRingR.z); }
void main(){
  float z=1./(1.-uFlat); vec3 o=uCam,d=normalize(vD); float foot0=1./uPx; o.z*=z; d.z*=z; float dl=length(d); d/=dl; vec3 S=uSun;
  float D=length(o), tc=-dot(o,d), b2=max(0.,dot(o,o)-tc*tc), b=sqrt(b2); vec3 col=vec3(0.); float T=1.;   // T: quanto do fundo passa
  float px=max(abs(tc),.02)*foot0, cover=tc>0.||D<1.?1.-smoothstep(1.-px*.6,1.+px*.6,b):0., th=tc-sqrt(max(0.,1.-min(b2,.99999)));
  if(uGone>.5) cover=0.;   // a malha do chão e o céu dela estão no lugar da esfera e do ar, e sobram os anéis
  // Anel no caminho do raio
  vec4 ring=vec4(0.); float tr=-1.; if(uRingR.y>0.&&abs(d.z)>1e-6){ tr=-o.z/d.z; if(tr>0.){ vec3 P=o+d*tr; float r=length(P.xy), f=tr*foot0/max(.08,abs(d.z)); ring=ringAt(r,f);
      if(ring.a>0.){ bool same=(o.z>0.)==(S.z>0.); float sh=1., a=dot(P,S); if(a<0.) sh=smoothstep(.985,1.015,length(P-S*a)); float face=.5+.5*smoothstep(0.,.35,abs(S.z)); float fw=pow(max(0.,dot(d,S)),6.);
        ring.rgb*=uSunCol*sh*face*(same?1.2:.12+.5*(1.-ring.a)+fw*1.5*(1.-ring.a*.6))+uAmb; float gr=n3(vec3(P.xy*(220./max(.2,uRingR.y-uRingR.x)),1.)); ring.rgb*=mix(1.,.8+.4*gr,smoothstep(.004,.0005,f)); } } else ring=vec4(0.); }
  bool front=ring.a>0.&&(cover<=0.||tr<th);
  if(front){ col+=ring.rgb*ring.a; T*=1.-ring.a; }
  if(cover>0.){
    vec3 p=normalize(o+d*th), Ng=normalize(vec3(p.xy,p.z*z)), V=-normalize(vec3(d.xy,d.z/z)); float mu=max(dot(Ng,V),.02), foot=max(th,.0)*foot0/sqrt(mu), lod=log2(max(foot*uW/(2.*PI),1e-4));
    vec2 uv=uvOf(p,uSpin); vec4 a,m; float ndl=dot(Ng,S), lit;
    if(uGas>.5){
      float sp=(n3(vec3(p.z*uBands*.5+3.,1.,7.))-.5), ph=uTime*.012, f0=fract(ph), f1=fract(ph+.5), w=abs(f0*2.-1.); vec2 k=vec2(sp*uFlow,0.);
      a=mix(textureLod(uT0,uv+k*f0,lod),textureLod(uT0,uv+k*f1,lod),w); m=mix(textureLod(uT1,uv+k*f0,lod),textureLod(uT1,uv+k*f1,lod),w);
    } else { a=textureLod(uT0,uv,lod); m=textureLod(uT1,uv,lod); }
    vec3 c=a.rgb*a.rgb; vec3 N=Ng;
    float det=smoothstep(.5,-1.5,lod)*uDetail; vec3 q=vec3(cos(-uSpin)*p.x-sin(-uSpin)*p.y,sin(-uSpin)*p.x+cos(-uSpin)*p.y,p.z);
    if(uGas<.5){ vec2 s=(m.xy-.5)*2.; vec3 E=normalize(vec3(-p.y,p.x,1e-5)), U=cross(p,E); float sea=m.z;
      if(det>0.){ float L=log2(.35/max(foot,1e-7)), l0=floor(L), fr=L-l0; for(int i=0;i<2;i++){ float f=exp2(l0-float(i)), g=i==0?fr:1.; vec3 u=q*f; float n0=n3(u), e=.35; vec3 gq=vec3(n3(u+vec3(e,0,0))-n0,n3(u+vec3(0,e,0))-n0,n3(u+vec3(0,0,e))-n0); float ca=cos(uSpin),sa=sin(uSpin); gq=vec3(ca*gq.x-sa*gq.y,sa*gq.x+ca*gq.y,gq.z); s-=vec2(dot(gq,E),dot(gq,U))*-.5*g*det*(1.-sea); c*=1.+(n0-.5)*.34*g*det*(1.-sea*.7); } }
      N=normalize(Ng-(E*s.x+U*s.y)); }
    float shade=max(0.,dot(N,S)); lit=shade*smoothstep(-.02,.06,ndl); if(uGas>.5) lit=.86*pow(max(0.,ndl*.94+.06),.9)*(.66+.34*sqrt(mu));
    float ec=eclipse(p); if(uRingR.y>0.&&abs(S.z)>1e-3){ float k=-p.z/S.z; if(k>0.) ec*=1.-.9*ringAt(length((p+S*k).xy),foot*2.).a; }
    vec3 light=uSunCol*ec*sunTint(ndl), sky=uGas>.5?vec3(0.):uSunCol*ec*skyGlow(ndl);
    vec3 r=c*(lit*light+sky+uAmb);
    if(uSpec>0.||m.z>0.){ vec3 H=normalize(V+S); float nh=max(0.,dot(m.z>.5?Ng:N,H)), fr=.02+.98*pow(1.-max(0.,dot(V,H)),5.); r+=light*m.z*(pow(nh,520.)*fr*26.+pow(nh,60.)*.04)*smoothstep(0.,.1,ndl); r+=light*uSpec*pow(nh,18.)*.25*shade*(1.-m.z); }
    if(uGlow>0.){ float g=m.w, dark=mix(1.,smoothstep(.12,-.1,ndl),uNight), hot=mix(1.,.25+1.4*smoothstep(-.35,1.,ndl),uDay); r+=uGlowCol*uGlow*g*g*dark*hot; }
    // Nuvens: uma camada um pouco acima do chão, com sombra e relevo, e os véus das altas por cima dela
    if(uCloudH>0.){ vec3 pc=normalize(p+V*uDeckH/mu); vec2 u0=uvOf(pc,uCloudSpin), u1=uvOf(normalize(pc+S*uCloudH*2.5),uCloudSpin); float k=textureLod(uT0,u0,lod).a, k1=textureLod(uT0,u1,lod+.5).a;
      if(det>0.&&k>.02&&k<.98) k=clamp(k+(fbm(q*exp2(floor(log2(.12/max(foot,1e-7)))),3)-.5)*.35*det,0.,1.);
      if(uCloudFull>.5){ vec3 cc=mix(uCloudDark,uCloudCol,smoothstep(.5,1.,k)); r=mix(r,cc*(pow(max(0.,ndl*.92+.08),.9)*light+sky*.7),min(1.,k*3.)); }
      else { float high=0.; if(uHighH>0.){ vec3 ph=normalize(p+V*uHighH/mu); high=textureLod(uT2,uvOf(ph,uCloudSpin),lod).b; if(det>0.&&high>.02) high=clamp(high+(fbm(vec3(q.xy,q.z*4.)*exp2(floor(log2(.1/max(foot,1e-7)))),3)-.5)*.4*det,0.,1.); r*=1.-.14*high*smoothstep(0.,.2,ndl); }
        r*=1.-.55*k1*smoothstep(0.,.2,ndl); float cs=clamp(1.+(k-k1)*1.4,.55,1.35), al=(uHighH>0.?smoothstep(.02,.8,k)*.96:k)*mix(1.,.9,mu); r=mix(r,uCloudCol*(max(0.,ndl)*light*1.05*cs+sky*1.2+uAmb),al);
        if(high>0.) r=mix(r,uCloudCol*(pow(max(0.,ndl*.95+.05),.9)*light+sky*1.3+uAmb),high*.55*mix(1.25,.9,mu)); } }
    vec3 At=vec3(1.),As=vec3(0.); if(uH>0.){ float R2=1.+uTop, q0=R2*R2-b2, t0=max(0.,tc-sqrt(max(0.,q0))); As=air(o,d,t0,th,12,At); }
    col+=T*cover*(r*At+As);
  }
  if(cover<1.&&uH>0.&&uGone<.5){ float R2=1.+uTop, q0=R2*R2-b2; if(q0>0.&&(tc>0.||D<R2)){ float s=sqrt(q0), t0=max(0.,tc-s), t1=tc+s; vec3 At, As=air(o,d,t0,t1,12,At); float k=T*(1.-cover); if(!front&&ring.a>0.){ col+=k*(As+At*ring.rgb*ring.a); T*=mix(1.,(1.-ring.a)*dot(At,vec3(.333)),1.-cover); ring.a=0.; } else { col+=k*As; T*=mix(1.,dot(At,vec3(.333)),1.-cover); } } }
  if(!front&&ring.a>0.){ col+=T*(1.-cover)*ring.rgb*ring.a; T*=mix(1.,1.-ring.a,1.-cover); }
  T*=1.-cover; gl_FragColor=safe(vec4(col,1.-T)*uFade);
}`;

/** Forma e cor dos corpos irregulares, para o corpo visto do espaço e para o chão dele. A forma é repetida em js/planet/rock.js: mude as duas juntas. */
export const ROCK = /* glsl */`
uniform vec3 uSeed,uAx,uP0,uP1,uP2,uP3,uP4; uniform float uRough,uCrater,uBoulder,uBilobe,uRavioli,uTopShape,uBend,uSpec; uniform vec4 uMark[4]; uniform vec4 uMarkC[4]; uniform int uMarks;
float ell(vec3 p,vec3 r){ float k0=length(p/r),k1=length(p/(r*r)); return k0*(k0-1.)/max(k1,1e-4); }
float shape(vec3 p){
  if(uBend>0.) p.y+=uBend*(p.x*p.x-.33)*.9;
  if(uBilobe>0.){ float s=.62-.1*uBilobe; vec3 a=vec3(1.-s,0.,0.), ra=vec3(s,uAx.y,uAx.z), rb=vec3(s*.8,uAx.y*.78,uAx.z*.86); float d1=ell(p+a*vec3(1.,0.,0.),ra), d2=ell(p-vec3(1.-s*.8,0.,.05),rb), k=.16/uBilobe*.6, h=clamp(.5+.5*(d2-d1)/k,0.,1.), d=mix(d2,d1,h)-k*h*(1.-h), w=.43*uAx.z*smoothstep(.7,.95,uBilobe);
    if(w>0.){ float n=length(p-vec3(clamp(p.x,s-1.,1.-s*.8),0.,0.))-w; h=clamp(.5+.5*(d-n)/.08,0.,1.); d=mix(d,n,h)-.08*h*(1.-h); } return d; }   // pescoço: sem ele, lóbulos muito separados não se tocariam
  if(uTopShape>0.){ float r=length(p.xy); return max(ell(p,uAx),(r*.72+abs(p.z)*.86-.75)*.95); }
  float d=ell(p,uAx); if(uRavioli>0.){ float r=length(p.xy); d=min(ell(p,uAx*vec3(.8,.82,1.)),max(abs(p.z)-.12*uAx.z*3.,r-.98)*.8); } return d; }
float rock(vec3 p,int oct,out float ray){
  ray=0.; float d=shape(p); if(d>.5) return d-.32; vec3 q=p*1.7+uSeed; d-=(fbm(q,3)-.5)*.42*uRough; d-=(fbm(q*4.3,oct)-.5)*.09*(.4+uRough);
  float f=2.1; for(int k=0;k<oct-1;k++){ d-=craters(p*f+uSeed+float(k)*3.,min(.85,.5*uCrater),ray)/f*.5; f*=2.05; }
  for(int i=0;i<uMarks;i++){ float a=length(p-uMark[i].xyz*uAx)/uMark[i].w; if(a<1.7) d-=((a<1.?max(a*a-1.,-.7):0.)*.42+.14*exp(-sq((a-1.)*5.)))*uMark[i].w*.8; }
  if(uBoulder>0.){ vec3 u=p*17.+uSeed; d-=smoothstep(.62,.95,n3(u))*.03*uBoulder; if(oct>4) d-=smoothstep(.6,.9,n3(u*2.7))*.013*uBoulder; }
  return d; }
vec3 rockColor(vec3 p,float ray,out float n){
  vec3 q=p*1.7+uSeed; n=fbm(q*3.,5); float m=fbm(q*1.1+20.,3), low=shape(p); float k=clamp(.5+low*3.5+(n-.5)*.9+(m-.5)*.6,0.,1.)*4.; vec3 c=k<1.?mix(uP0,uP1,k):k<2.?mix(uP1,uP2,k-1.):k<3.?mix(uP2,uP3,k-2.):mix(uP3,uP4,k-3.); c=mix(c,uP4,min(ray,1.)*.25);
  for(int i=0;i<uMarks;i++) if(uMarkC[i].w<.5) c=mix(c,uMarkC[i].rgb,.8*smoothstep(1.,.75,length(p-uMark[i].xyz*uAx)/uMark[i].w+(n-.5)*.6)); return c; }
// Sombra que a própria rocha projeta
float rockShade(vec3 p,vec3 N){ float s=.02,sh=1.,r; vec3 w=p+N*.01; for(int i=0;i<14;i++){ float h=rock(w+uSun*s,3,r); sh=min(sh,12.*h/s); if(sh<.02||s>1.6) break; s+=clamp(h,.03,.25); } return clamp(sh,0.,1.); }
`;

export const rockFrag = /* glsl */`${NOISE}${LIGHT}${ROCK}
void main(){
  vec3 o=uCam,d=normalize(vD); float tc=-dot(o,d), b2=dot(o,o)-tc*tc; if(b2>1.44||tc<0.&&dot(o,o)>1.44){ gl_FragColor=vec4(0.); return; }
  float t=max(0.,tc-sqrt(1.44-b2)), t1=tc+sqrt(1.44-b2), ray, px=1./uPx, hit=-1.;
  for(int i=0;i<70;i++){ float h=rock(o+d*t,3,ray); if(h<max(t*px*.6,2e-4)){ hit=t; break; } t+=h*.72; if(t>t1) break; }
  if(hit<0.){ gl_FragColor=vec4(0.); return; }
  vec3 p=o+d*hit; float e=max(hit*px*1.1,.0012), r2, h0=rock(p,6,ray); vec3 N=normalize(vec3(rock(p+vec3(e,0,0),6,r2)-h0,rock(p+vec3(0,e,0),6,r2)-h0,rock(p+vec3(0,0,e),6,r2)-h0));
  float n; vec3 c=rockColor(p,ray,n); float ndl=dot(N,uSun), sh=ndl>0.?rockShade(p,N):1.;
  float L=max(0.,ndl); L=mix(L,sqrt(L)*.85,.35); vec3 V=-d,H=normalize(V+uSun);
  vec3 col=c*(L*sh*uSunCol*eclipse(p)+uAmb)+uSunCol*uSpec*pow(max(0.,dot(N,H)),22.)*.4*L*sh;
  gl_FragColor=safe(vec4(col,1.)*uFade);
}`;

export const lineVert = /* glsl */`attribute float aT; uniform vec3 uFrom; varying float vT; void main(){ vec3 p=position+uFrom; float d=max(length(p),1e-24); vT=aT; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(p/d,1.); }`;
export const lineFrag = /* glsl */`uniform vec3 uCol; uniform float uA; varying float vT; void main(){ gl_FragColor=vec4(uCol*uA*(.25+.75*vT),0.); }`;
export const beltVert = /* glsl */`attribute vec2 aData; uniform vec3 uFrom,uTint; uniform mat3 uInv; uniform float uDpr,uSunR,uA; varying vec3 vC;
void main(){ vec3 p=position+uFrom; float d=max(length(p),1e-24); vC=uTint*uA*(.5+.8*aData.x)*smoothstep(0.,uSunR*.0008,d); gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(p/d,1.); gl_Position.z=0.; gl_PointSize=uDpr*(1.+aData.y*1.1+smoothstep(uSunR*.05,0.,d)*1.2); }`;
export const beltFrag = /* glsl */`varying vec3 vC; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(vC*(1.-r),0.); }`;
