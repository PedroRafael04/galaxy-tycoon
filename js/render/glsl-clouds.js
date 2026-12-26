// Nuvens com volume. Perto delas, este desenho toma o lugar da camada fina de glsl-air.js; as formas grandes são as mesmas, porque as duas
// leem o mapa de nuvens do planeta pela função deckAt.
//
// Em cada quadro: 1) weatherFrag desenha o tempo em volta da nave, visto de cima; 2) cloudFrag caminha por cada raio, com metade da
// resolução; 3) resolveFrag junta o quadro com os anteriores, o que apaga o granulado; 4) coverFrag põe o resultado sobre o chão e o céu.
import { LIGHT, NOISE } from './glsl-planet.js';
import { AIR, DECK, DEPTH } from './glsl-air.js';

export const passVert = /* glsl */`varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;

/** Ruído em 3D que se repete sem emenda, uma fatia por vez. r: massas arredondadas; g e b: gomos, dos grandes aos pequenos; a: ruído liso */
export const noiseFrag = /* glsl */`varying vec2 vUv; uniform float uZ;
uvec3 mixer(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 rnd(vec3 i,float n){ return vec3(mixer(uvec3(ivec3(mod(i,n)))+uvec3(uint(n)*7u)))*(1./4294967295.); }
float cells(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i; float d=1.; for(int k=0;k<27;k++){ vec3 g=vec3(k%3,(k/3)%3,k/9)-1.; vec3 r=g+rnd(i+g,n)-f; d=min(d,dot(r,r)); } return 1.-sqrt(d); }
float grad(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); float s=0.; for(int k=0;k<8;k++){ vec3 g=vec3(k&1,(k>>1)&1,k>>2), w=mix(1.-u,u,g); s+=w.x*w.y*w.z*dot(rnd(i+g,n)*2.-1.,f-g); } return s; }
void main(){ vec3 p=vec3(vUv,uZ); float a=grad(p,4.)+grad(p,8.)*.5+grad(p,16.)*.25, w=cells(p,4.)*.625+cells(p,8.)*.25+cells(p,16.)*.125, m=clamp(.5+a*.75,0.,1.);
  gl_FragColor=vec4(clamp((mix(m,1.,w*.55)-.42)/.5,0.,1.)*.55+w*.45,cells(p,8.)*.6+cells(p,16.)*.3+cells(p,32.)*.1,cells(p,16.)*.65+cells(p,32.)*.35,clamp(.5+(grad(p,8.)+grad(p,16.)*.5+grad(p,32.)*.25)*.8,0.,1.)); }`;

/** O tempo em volta da nave. r: nuvem; g: chuva; b: nuvens médias, onde há camadas; a: altura dos topos */
export const weatherFrag = /* glsl */`${NOISE}${LIGHT}
uniform sampler2D uT0; uniform float uW,uR;${AIR}${DECK}
uniform float uKind,uShare,uDrift; varying vec2 vUv;
void main(){
  vec2 y=vUv*2.-1.; float s1=min(length(y),1.2), s=.25*s1/(1.25-s1); vec2 v=y/max(length(y),1e-6)*s*uRng/uR; vec3 c=cross(uSkyE,uSkyF), p=c*sqrt(max(0.,1.-dot(v,v)))+uSkyE*v.x+uSkyF*v.y;
  float foot=.3125/((1.25-s1)*(1.25-s1))*(2./float(${512}))*uRng/uR, k, far, mid=0.; vec3 q=vec3(cos(uCloudSpin)*p.x+sin(uCloudSpin)*p.y,cos(uCloudSpin)*p.y-sin(uCloudSpin)*p.x,p.z);
  float cell=uR/(uKind>1.5&&uKind<2.5?uRng*.3:7e4), st=n3(q*cell+vec3(0.,0.,uDrift))*.65+n3(q*cell*2.7+vec3(uDrift*1.6,9.,0.))*.35;
  if(uKind>1.5&&uKind<2.5){ // gigante gasoso: faixas esticadas pelo vento e torres onde o mapa é claro
    float t=deckMap(p,foot), f=uW*.08, a=.5, n=0.; vec3 u=q*vec3(1.,1.,2.4); u+=(vec3(n3(q*f*.5),n3(q*f*.5+7.),n3(q*f*.5+19.))-.5)*1.6/f; for(int i=0;i<8;i++){ float g=a*smoothstep(1.2,.3,foot*f); if(g<=0.) break; n+=g*(n3(u*f+float(i)*7.3)-.5); f*=2.05; a*=.6; }
    k=clamp(.52+(t-.5)*.35+n*1.5,0.,1.); far=k; }
  else { far=deckMap(p,3./uW); if(uHighH>0.){ vec2 t=textureLod(uT2,cloudUv(p),cloudLod(foot)).rg; k=frayed(t.r,p,foot); mid=frayed(t.g,p.yzx,foot); } else k=deckAt(p,foot); }
  float rain=smoothstep(1.02-uShare,1.2-uShare,st+.28*smoothstep(.45,.95,k)+.12*far); if(uKind<.5) rain*=smoothstep(.12,.4,k); if(uKind<2.5) k=max(k,rain*.97);
  gl_FragColor=vec4(k,rain,mid,smoothstep(.25,.75,n3(q*uR/uRng*7.+31.)*.6+n3(q*uR/uRng*17.+3.)*.4));
}`;

const MARCH = /* glsl */`
precision highp sampler3D; uniform sampler3D uNoise;
uniform vec3 uNA,uNB,uNC; uniform float uLA,uBase,uTopM,uSig,uJit,uAltM,uKind,uShafts; uniform int uSteps; uniform vec4 uBolt; uniform vec3 uBoltCol;
/** Altura do ponto a t metros da nave, sem subtrair números enormes */
float rise(float t,float mu){ float r=uR+uAltM; return uAltM+(t*t+2.*r*mu*t)/(sqrt(max(0.,r*r+2.*r*mu*t+t*t))+r); }
/** Entrada e saída da esfera de altura h */
vec2 shell(float h,float mu){ float r=uR+uAltM, c=(uAltM-h)*(r+uR+h), b=r*mu, q=b*b-c; if(q<0.) return vec2(1e9,-1e9); q=sqrt(q); float a=b>0.?-b-q:q-b; return b>0.?vec2(a,c/a):vec2(c/a,a); }
/** Densidade, de 0 a 1. q: metros no referencial das nuvens; y: altura na camada; w: tempo; t: distância, para dispensar o detalhe que não se vê */
float puff(vec3 q,float y,vec4 w,float t){
  float k=w.r, rep=1., fine=1., thin=1.; if(y<=0.||y>=1.||max(k,uKind<.5?w.b:0.)<.05) return 0.; float prof, cov;
  if(uKind<.5){ // em camadas: embaixo, as densas e rasas; no meio, as médias, em bancos de flocos; e só as de tempestade atravessam tudo, como torres
    float tower=smoothstep(.3,.8,w.g), tall=mix(mix(.11,.3,smoothstep(.15,.8,k))*mix(.7,1.2,w.a),mix(.6,1.,w.a),tower);
    if(y<tall){ y/=tall; prof=smoothstep(0.,.1,y)*(1.-smoothstep(mix(.6,.45,tower),1.,y)); cov=smoothstep(.06,.6,k); rep=2.; }
    else { y=(y-.46)/.15; if(y<=0.||y>=1.) return 0.; prof=smoothstep(0.,.35,y)*smoothstep(1.,.45,y); cov=smoothstep(.08,.8,w.b)*.86; rep=3.; thin=.5; y=1.; } fine=2.; }
  else if(uKind<1.5){ prof=smoothstep(0.,.25,y)*smoothstep(1.,.72+.2*k,y); cov=.92; }
  else if(uKind<2.5){ float tall=.18+.82*smoothstep(.35,.95,k)*mix(.45,1.,w.a); y/=tall; if(y>=1.) return 0.; prof=1.-smoothstep(.55,1.,y); cov=mix(1.,.62,y); }
  else { prof=smoothstep(0.,.4,y)*smoothstep(1.,.5,y); cov=smoothstep(.1,.8,k)*.8; q.xy*=.5; }
  cov*=prof; if(cov<.02) return 0.; vec4 n=textureLod(uNoise,(uNA+q/uLA)*rep,0.); float s=n.r*.72+n.g*.28, d=(s-(1.-cov)*.82)/.3; if(d<=0.) return 0.;
  float e=(1.-textureLod(uNoise,(uNB+q*7./uLA)*fine,0.).g)*.55; float nr=uLA/16.; if(t<nr) e=mix(e,e*.65+(1.-textureLod(uNoise,(uNC+q*43./uLA)*fine,0.).g)*.3,smoothstep(nr,nr*.4,t));
  return clamp((d-e*(1.-.6*min(d,1.)))*1.6,0.,1.)*thin*(uKind>2.5?1.:mix(.55,1.,clamp(y*2.,0.,1.))); }
`;

export const cloudFrag = /* glsl */`${NOISE}${LIGHT}
uniform sampler2D uT0; uniform float uW,uR,uFlat; uniform mat3 uToBody; uniform vec2 uTan; uniform sampler2D uDepth;${DEPTH}${AIR}${DECK}${MARCH}
varying vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
/** Luz da estrela a uma altura h, já filtrada pelo ar acima dela */
vec3 sunAt(float c,float y){ return exp(-(uRay+uMie*.6)*min(chap(1./uH,max(c,0.)),40.)*.75*exp(-y/(uH*uR))); }
void main(){
  float z=1./(1.-uFlat); vec3 o=uCam, d=uToBody*vec3((vUv*2.-1.)*uTan,-1.); o.z*=z; d.z*=z; float dl=length(d); d/=dl;
  float dep=textureLod(uDepth,vUv,0.).r, seen=dep>=1.?1e9:metres(dep)*dl; vec3 up=normalize(o); float mu=dot(up,d); o1=vec4(16.,log2(1.+min(seen,1e9)),0.,1.); o0=vec4(0.);
  vec2 T=shell(uTopM,mu), B=shell(uBase,mu); if(uKind>1.5&&uKind<2.5&&mu<0.&&B.y>B.x) seen=min(seen,max(B.x,0.));
  float t0,t1; bool under=uAltM<uBase, over=uAltM>uTopM; if(under){ t0=B.y; t1=T.y; } else if(over){ if(T.y<T.x||T.y<0.) { return; } t0=T.x; t1=B.y>B.x&&B.x>0.?B.x:T.y; } else { t0=0.; t1=B.y>B.x&&B.x>0.?B.x:T.y; }
  t1=min(min(t1,seen),uRng); vec3 col=vec3(0.); float tr=1., tm=0.;
  { float t; vec4 h=cirrus(o,d,uAlt>uHighH?min(seen,uRng)/uR:-1.,true,t); if(h.a>0.){ col=h.a*h.rgb; tr=1.-h.a; tm=h.a*t*uR; } }   // por cima das outras, os véus altos. A chamada fica fora de qualquer if: dentro de um, ela derruba o compilador da placa
  float cs=cos(uCloudSpin), sn=sin(uCloudSpin), thick=uTopM-uBase, m=dot(d,uSun), hg=mix((1.-.36)/pow(1.36-1.2*m,1.5),.51/pow(1.49+1.4*m,1.5)*.55+.45,.45), day=max(0.,dot(up,uSun)*.9+.1); vec3 S=uSun, Sq=vec3(cs*S.x+sn*S.y,cs*S.y-sn*S.x,S.z), dq=vec3(cs*d.x+sn*d.y,cs*d.y-sn*d.x,d.z), L0=uSunCol*eclipse(up);
  if(t1>t0){ float N=float(uSteps), pw=t0<thick*.5?1.8:1.2; vec3 cc=uCloudCol; if(uKind>1.5&&uKind<2.5){ vec3 g=textureLod(uT0,vec2(fract(atan(o.y+d.y*t0/uR,o.x+d.x*t0/uR)/6.2831853+.5),asin(clamp(normalize(o+d*t0/uR).z,-1.,1.))/3.14159265+.5),1.).rgb; cc=g*g; }
    for(int i=0;i<uSteps;i++){ float a=(float(i)+uJit0(gl_FragCoord.xy))/N, t=t0+(t1-t0)*pow(a,pw), ds=(t1-t0)*pw*pow(a,pw-1.)/N, h=rise(t,mu), y=(h-uBase)/thick; vec3 p=normalize(o+d*(t/uR)); vec4 w=skyAt(p); vec3 q=dq*t; float k=puff(q,y,w,t); if(k<.004) continue;
      float su=dot(p,S), tau=0., sd=thick*.035; vec3 lq=q; float ly=y; for(int j=0;j<5;j++){ lq+=Sq*sd; ly+=su*sd/thick; tau+=puff(lq,ly,j<2?w:skyAt(normalize(p+S*(length(lq-q)/uR))),1e9)*sd; sd*=1.9; } tau*=uSig;
      float lt=exp(-tau*1.2)*.66+exp(-tau*.3)*.26+exp(-tau*.07)*.08, sil=mix(1.,hg,exp(-tau*.6)*.55), pd=1.-.45*exp(-k*uSig*thick*.09); vec3 c, sl=L0*sunAt(su,h), sk=L0*skyGlow(su);
      if(uKind>.5&&uKind<1.5){ vec3 full=mix(uCloudDark,uCloudCol,smoothstep(.2,.95,y+(k-.5)*.3)); float dd=pow(max(0.,su*.92+.08),.9); c=full*(dd*sl*mix(.32,.94,lt)+sk*mix(.4,.7,y)); }
      else if(uKind>1.5&&uKind<2.5){ float dd=pow(max(0.,su*.94+.06),.9); c=mix(cc*vec3(.72,.7,.72),mix(cc,vec3(1.),.3)*1.2,smoothstep(.05,.9,y)); c*=sl*dd*mix(.2,1.05,lt)*sil*pd+uAmb*.6+L0*dd*.1; }
      else { float gl=mix(.3,.13,w.g); c=uCloudCol*(sl*max(0.,su*.9+.1)*mix(gl,1.08,lt)*sil*pd+sk*mix(.55,1.25,clamp(y+.2,0.,1.))*mix(1.,.6,w.g*(1.-y))+uAmb*.6); }
      if(uBolt.w>0.){ vec3 e=dq*t-uBolt.xyz; c+=uBoltCol*uBolt.w*exp(-dot(e,e)/(thick*thick*.05)); }
      float al=1.-exp(-k*uSig*ds); col+=tr*al*c; tm+=tr*al*t; tr*=1.-al; if(tr<.012){ tr=0.; break; } } }
  float al=1.-tr, tq=al>.001?tm/al:min(max(t0,1e3),6e4); if(al>.001){ float R2=1.+uTop, tc=-dot(o,d), q=R2*R2-dot(o,o)+tc*tc, ta=max(0.,tc-sqrt(max(0.,q))), te=tq/uR; vec3 At=vec3(1.), As=vec3(0.),a1,b1; if(te>ta) As=airTo(o,d,ta,te,-1.,uKind>.5&&uKind<1.5?1.+uCloudH:0.,8,At,a1,b1); col=As*al+At*col; vec3 ps; col=mist(col/al,mu,tq,ps)*al; }
  float f=uVol*smoothstep(1.,.5,tq/uRng); col*=f; al*=f;
  // Cortinas de chuva sob a camada
  if(uShafts>0.&&uAltM<uTopM){ float s0=under?0.:(B.y>B.x&&B.x>0.?B.x:1e9), s1=min(min(seen,uRng*.55),under?(mu>0.?B.y:1e9):1e9); if(s1>s0){ float w0=1.; vec3 ink=vec3(0.); for(int i=0;i<7;i++){ float a=(float(i)+uJit0(gl_FragCoord.xy+7.))/7., t=s0+(s1-s0)*a*a, ds=(s1-s0)*2.*a/7.; vec3 p=normalize(o+d*(t/uR)); float r=skyAt(p).g; if(r<.03) continue; float al2=(1.-exp(-r*ds*uShafts))*.85*uVol; float su=dot(p,S); vec3 ps; ink+=w0*al2*mist(uCloudCol*.55*(L0*(sunAt(su,0.)*max(0.,su*.92+.08)*.3+skyGlow(su))+uAmb*.4),mu,t,ps); w0*=1.-al2; }
    if(w0<1.){ if(under){ col=ink+col*w0; al=1.-(1.-al)*w0; } else { col+=(1.-al)*ink; al=1.-(1.-al)*w0; } } } }
  o0=safe(vec4(col*uGain,al)); o1.r=log2(1.+tq);
}`.replace('void main(){', 'float uJit0(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))+uJit); }\nvoid main(){');

/** Junta este quadro aos anteriores, seguindo cada ponto da nuvem até onde ele estava na tela. */
export const resolveFrag = /* glsl */`varying vec2 vUv; uniform sampler2D uNow,uNowD,uOld; uniform mat3 uToBody,uWas; uniform vec2 uTan,uWasTan; uniform vec3 uMove; uniform float uFlat,uKeep;
void main(){ ivec2 at=ivec2(gl_FragCoord.xy), top=textureSize(uNow,0)-1; vec4 c=texelFetch(uNow,at,0), lo=c, hi=c, av=c; for(int k=0;k<8;k++){ int j=k<4?k:k+1; vec4 s=texelFetch(uNow,clamp(at+ivec2(j%3-1,j/3-1),ivec2(0),top),0); lo=min(lo,s); hi=max(hi,s); av+=s; } av/=9.;
  float z=1./(1.-uFlat), t=exp2(texelFetch(uNowD,at,0).r)-1.; vec3 d=uToBody*vec3((vUv*2.-1.)*uTan,-1.); d.z*=z; d=normalize(d)*t+uMove; d.z/=z; vec3 v=transpose(uWas)*d; vec2 u=v.xy/(-v.z*uWasTan)*.5+.5; float keep=v.z<0.&&all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))?uKeep:0.;
  vec4 old=clamp(textureLod(uOld,u,0.),lo,hi); gl_FragColor=mix(keep>0.?c:av,old,keep); }`;

/** Leitura do tempo pelo processador: 17 x 17 pontos do mapa, com a nave no do meio */
export const probeFrag = /* glsl */`uniform sampler2D uSky; void main(){ vec2 y=(floor(gl_FragCoord.xy)-8.)/8.; gl_FragColor=textureLod(uSky,.5+.5*y,0.); }`;
