// Shaders das nebulosas: pontos e manchas vistos de longe, e o volume de gás e poeira visto de perto e por dentro.
import { SAFE } from './glsl.js';
import { REDDEN } from '../nebula/dust.js';

// ---------------------------------------------------------------- De longe: um ponto por nebulosa
/** Poeira interestelar no caminho até a nave: a mesma conta de nebula/dust.js. uDisc: opacidade, espessura e raio do disco, e névoa geral. */
const VEIL = /* glsl */`
uniform vec3 uAxis; uniform vec4 uDisc;
float slabF(float z){ return sign(z)*uDisc.y*(1.-exp(-abs(z)/uDisc.y)); }
float veil(vec3 a,vec3 d,float len){
  float z0=dot(a,uAxis), dz=dot(d,uAxis), s=abs(dz)<uDisc.y*.02?exp(-abs(z0)/uDisc.y):(slabF(z0+dz)-slabF(z0))/dz, q=0.;
  for(int i=0;i<3;i++) q+=min(1.6,2.2*exp(-1.7*length(a+d*(.15+.35*float(i)))/uDisc.z))/3.;
  return len*(uDisc.x*s*q+uDisc.w); }`;
export const farVert = /* glsl */`
attribute vec3 aColor; attribute vec3 aData; attribute float aNear; attribute float aForm;   // [raio, luz, tipo: 0 nuvem, 1 planetária, 2 supernova]; aNear: quanto o volume já a substitui
uniform vec3 uEye; uniform float uPx,uRef,uFade,uDpr,uLight;
varying vec3 vC; varying float vKind,vSeed,vBig,vForm;${VEIL}
void main(){ vForm=aForm; vSeed=fract(aData.x*7.13)*17.;
  vec3 rel=position-uEye; float d=max(length(rel),1e-9), ang=aData.x/d*uPx/uDpr;
  float tau=veil(uEye,rel,d)*(.7+.6*fract(vSeed*3.7));                                   // a poeira é irregular: cada linha de visada tem a sua
  vec3 dim=exp(-tau*vec3(${REDDEN.join(',')})); float s=aData.y*dim.g/d/d/uRef; bool nova=aData.z>1.5;
  float cloud=.165*smoothstep(.5,9.,ang)*(1.+.7*smoothstep(12.,45.,ang)), dot1=min(.42*pow(s,.3),nova?2.2:.16)*smoothstep(.004,.03,s);   // longe, só um brilho tênue
  float a=(nova?dot1:max(cloud*dim.g,dot1*(1.-smoothstep(2.,7.,ang))))*(1.-aNear);
  vBig=smoothstep(14.,42.,ang); vKind=aData.z;                                             // a forma só aparece quando a nebulosa é grande no céu
  float px=nova?clamp(2.5+3.*log2(1.+s),2.5,17.):clamp(ang*2.5,2.2,110.);
  vC=aColor*(dim/max(dim.g,1e-6))*a*uFade*uLight;
  gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(rel/d,1.); gl_Position.z=0.; gl_PointSize=a<.004?0.:px*uDpr; }`;
export const farFrag = /* glsl */`
precision highp sampler3D;
uniform sampler3D uNoise; varying vec3 vC; varying float vKind,vSeed,vBig,vForm;
float sq2(float x){ return x*x; }
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float w=1.-r, k;
  if(vKind>1.5) k=exp(-r*26.)*1.9+exp(-sqrt(r)*7.)*.35;
  else { float an=vSeed*1.7; vec2 v=mat2(cos(an),sin(an),-sin(an),cos(an))*q; vec2 o=v*vec2(1.,1.25+.9*fract(vSeed*5.3));                 // de longe: mancha macia, alongada e irregular
    float n=texture(uNoise,vec3(q*.32,vSeed*.13)).r*.65+texture(uNoise,vec3(q*.8,vSeed*.31)).g*.35; k=exp(-dot(o,o)*3.2/(.35+1.3*n))*(.3+1.4*n*n);
    if(vBig>0.){ v*=1.12; float R=length(v), m=w;
      if(vForm>.5&&vForm<1.5) m=exp(-sq2((R-.55)/.3)); else if(vForm>1.5&&vForm<2.5) m=smoothstep(1.5,.2,abs(v.x)/(.16+.8*abs(v.y)))*w*1.2; else if(vForm>2.5&&vForm<3.5) m=smoothstep(-.2,.25,v.y+(n-.5)*.7)*exp(-max(v.y,0.)*1.6)*w*1.4;
      else if(vForm>3.5&&vForm<4.5) m=w*pow(1.-abs(2.*n-1.),3.)*1.2; else if(vForm>4.5&&vForm<5.5) m=smoothstep(1.2,.1,abs(v.x)/(.18+.4*(1.-v.y)))*w*1.1; else if(vForm>6.5&&vForm<7.5) m=w*(.3+sq2(max(0.,.5+.5*cos(2.*(atan(v.y,v.x)+R*4.)))));
      k=mix(k,smoothstep(.2,.95,n+.5*m-.15)*(.45+.8*n)*smoothstep(0.,.5,m)*1.25,vBig); } }
  gl_FragColor=vec4(vC*k*w,1.); }`;

// ---------------------------------------------------------------- De perto: volume. Tudo em raios da nebulosa.
export const nebVert = /* glsl */`
uniform vec3 uCam; uniform mat3 uRot; varying vec3 vP;
void main(){ vP=position*1.01; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*uRot*(vP-uCam),1.); gl_Position.z=0.; }`;
export const nebFrag = /* glsl */`
precision highp sampler3D;
varying vec3 vP;${SAFE}
uniform sampler3D uNoise; uniform sampler2D uMap;
uniform vec3 uCam,cIn,cMid,cOut; uniform vec4 uA,uB,uC,uD,uCloud,uForm,uStars[6];
uniform float uMode,uShape,uGain,uDust,uSeed,uThin,uBlue,uCs,uPx,uSteps,uFade,uTime,uSoft; uniform vec3 uVeil;   // uVeil: cor da luz que atravessa a poeira; uSoft: 1 longe .. 0 perto
vec4 nz(vec3 p){ return texture(uNoise,p); }
float ridge(float n){ return 1.-abs(2.*n-1.); }
#define SEED fract(uSeed*vec3(.6180,.7549,.5698))   // lugar próprio de cada nebulosa no ruído

// Casca: planetárias, bolhas e restos de supernova (ver MODEL em nebula/visual.js)
void shell(vec3 p,float r,out vec3 e,out float k){
  vec3 dir=p/max(r,1e-4); float mu=abs(dir.z), snr=step(1.01,uC.w), f=min(uC.w,1.); vec3 s=SEED;
  vec4 a=nz(p*.42+s), b=nz(p*1.15+s*2.);
  float ell=1./sqrt(max(1.-mu*mu+mu*mu/(uA.z*uA.z),.02)), th=1.-.5/uB.y, lob=(uB.x+(1.-uB.x)*smoothstep(th-.38,th,mu))*uA.z;
  float rs=uA.x*mix(ell,lob,uA.w)*(1.+(a.r-.5)*(.1+.3*f+.35*uForm.x)+(b.g-.5)*.1*f+snr*(a.b-.5)*.16);
  float w=uA.y*(1.+snr*.3), x=(r-rs)/w;
  float eq=uB.z>=0.?mix(1.,.05+1.5*sq(max(1.-mu*mu,0.)),uB.z):mix(1.,.06+2.2*pow(mu,3.),-uB.z);
  float sh=exp(-x*x*(x>0.?2.2:.8))*eq*(1.-snr*.93)*mix(1.,1.-.75*smoothstep(th-.08,min(th+.12,1.),mu),uA.w);   // lóbulos abertos nas pontas
  float fine=ridge(nz(p*1.9+(a.rgb-.5)*.5+s*3.).r), fil=pow(fine,3.5);
  sh*=mix(1.,.18+1.9*fil+.7*a.g,f);
  if(snr>.5){                                                          // fios de choque: folhas finas que se dobram dentro da casca
    vec3 q=p*(.95+.35*(uC.w-1.))+(a.rgb-.5)*.55+(b.rgb-.5)*.16; float g1=ridge(nz(q*.8+s*5.).g), g2=ridge(nz(q*1.45+s*4.).r);
    float web=(pow(g1,34.)*1.7+pow(g2,26.)*1.1+pow(g1*g2,14.)*3.)*smoothstep(.38,.7,nz(p*.45+s*7.).b)*2.1;
    sh+=exp(-x*x*(x>0.?1.6:.5))*eq*web*(1.+.9*(uC.w-1.)); }
  float inside=smoothstep(rs,rs*.72,r), t=smoothstep(-.9,.9,x+(b.g-.5)*1.4*f);
  vec3 col=mix(cMid,cOut,snr>.5?smoothstep(.42,.6,b.b):t);
  e=col*sh*.085/uA.y + mix(cIn,cMid,.3*smoothstep(.3,1.,r/max(rs,1e-3)))*inside*uB.w*(.45+1.1*a.g*a.g+.6*fil*f)*mix(.5,.26,snr);
  float out1=smoothstep(rs*.98,rs*1.05,r), hal=uC.x*out1*smoothstep(1.,.8,r)*exp(-(r-rs)*4.)*(.6+.8*a.g);           // halo, com cascas concêntricas
  if(uC.y>.5) hal*=.35+1.3*pow(max(0.,.5+.5*cos((r-rs)*uC.y*18.)),4.);
  e+=mix(cOut,cMid,.4)*hal*.8;
  if(uC.z>0.){ float c=nz(dir*1.35+s).r*.55+nz(dir*3.1+s).g*.45, hd=smoothstep(.56,.68,c); // nós cometários, com caudas para fora
    float rk=rs*(.86+.3*nz(dir*.7+s*2.).b); e+=cOut*hd*uC.z*exp(-sq(max(rk-r,0.)*26.))*exp(-max(r-rk,0.)*11.)*1.7; }
  if(uD.x>0.){ float ei=1./sqrt(max(1.-mu*mu+mu*mu/3.2,.02)), ri=uA.x*uD.x*ei*(1.+(b.r-.5)*.25), y=(r-ri)/(uA.y*.6);
    e+=uD.y>0.?mix(cIn,cMid,.45)*uD.y*(exp(-y*y)*.9+.12*smoothstep(ri,ri*.6,r)):vec3(0.);
    if(uD.y<0.){ float h=length(vec3(p.xy*1.2,abs(p.z)-uA.x*uD.x)); e*=1.+uD.y*exp(-h*h/.03); } }          // cavidades: os olhos da Coruja
  if(uD.z>0.){ vec3 h=vec3(p.xy,abs(p.z)-min(.93,uA.x*uA.z*1.35)); e+=mix(cOut,vec3(1.,.8,.5),.3)*uD.z*(exp(-dot(h,h)/.0022)*5.+exp(-dot(p.xy,p.xy)/.0009)*smoothstep(uA.x*uA.z,uA.x*uA.z*1.35,abs(p.z))*step(abs(p.z),.95)*.9); }
  e*=1.+uD.w*clamp(dot(dir,vec3(.8,.15,.35))*2.2+(a.b-.5)*2.,-1.,1.4);
  if(uForm.y>0.) e*=smoothstep(uForm.y-.12,uForm.y+.12,nz(dir*.33+s*9.).g*.7+a.b*.3);                       // casca rompida: só parte dela brilha
  k=uDust*sh*(.4+a.b)*1.2+(uA.w>.5?exp(-sq(p.z/.05))*exp(-dot(p.xy,p.xy)*18.)*9.:0.); }

// Nebulosa de vento de pulsar: névoa azul de síncrotron dentro de uma gaiola de filamentos
void crab(vec3 p,float r,out vec3 e,out float k){
  vec3 s=SEED; vec4 a=nz(p*.55+s),b=nz(p*1.5+s*2.); vec3 q=p*vec3(1.38,1.38,1.); float g=length(q)*(1.+(a.r-.5)*.55);
  vec3 u=p*.95+(a.rgb-.5)*.6+(b.rgb-.5)*.12; float f1=ridge(nz(u+s*3.).r),f2=ridge(nz(u*1.9+s).g);
  float cage=smoothstep(.98,.72,g)*smoothstep(.12,.55,g), web=pow(f1,22.)*2.2+pow(f2,20.)*1.3+pow(f1*f2,10.)*3.;
  e=cIn*(.42*exp(-g*g*5.)+.13*smoothstep(1.,.35,g)*(.5+b.g))+mix(cMid,cOut,smoothstep(.5,.62,a.b))*web*cage*1.7;
  float tor=length(vec2(length(p.xy)-.13,p.z)); e+=cIn*exp(-tor*tor/.0009)*3.+cIn*exp(-dot(p.xy,p.xy)/.0005)*smoothstep(.34,.02,abs(p.z))*2.;
  k=web*cage*.7; }

// SN 1987A: anel equatorial com pontos quentes, dois anéis externos e os destroços no centro
void rings(vec3 p,float r,out vec3 e,out float k){
  float an=atan(p.y,p.x), eq=length(vec2(length(p.xy)-.36,p.z)), o=length(vec2(length(p.xy)-.66,abs(p.z)-.6)), spot=.55+1.6*pow(max(0.,.5+.5*sin(an*13.+2.*sin(an*3.))),5.);
  e=cMid*exp(-eq*eq/.0011)*spot*13.+cOut*exp(-o*o/.0007)*4.2*(.7+.3*sin(an*2.+1.));
  vec3 q=(p-vec3(.0,.02,0.))*vec3(1.5,1.,1.1); float n=nz(p*2.+uSeed).r; e+=cIn*exp(-dot(q,q)/.012)*(.4+1.4*n)*4.+vec3(.25,.12,.2)*exp(-r*r*6.)*.25; k=exp(-dot(q,q)/.006)*3.; }

// Pa 30: raios retos e finos que partem do centro
void sparks(vec3 p,float r,out vec3 e,out float k){
  vec3 d=p/max(r,1e-4); float n=nz(d*2.3+uSeed*.07).r*.5+nz(d*5.1+uSeed*.03).g*.5, ray=smoothstep(.62,.7,n), c=nz(d*1.1+uSeed).b;
  e=mix(cMid,cOut,c)*ray*smoothstep(.12,.5,r)*smoothstep(.98,.7,r+.2*c)*1.1+cIn*exp(-sq((r-.45)/.3))*.07+cIn*exp(-r*r*70.)*1.5; k=0.; }

// Supernova: fotosfera ardente e destroços em expansão
void blast(vec3 p,float r,out vec3 e,out float k){
  float t=uTime*.05; vec3 s=SEED; vec4 a=nz(p*.8+s+t*.2),b=nz(p*2.1+s-t*.3); float rr=r*(1.+(a.r-.5)*.5+(b.g-.5)*.2);
  float core=smoothstep(.26,.12,rr), sh=exp(-sq((rr-.62)/.16))*(.02+1.7*pow(ridge(nz(p*1.3+s+(a.rgb-.5)*.4).r),16.));
  e=mix(cIn,cMid,smoothstep(.08,.25,rr))*core*(3.+16.*b.g*b.g)+mix(cMid,cOut,smoothstep(.45,.8,rr))*(sh*.9+.03*smoothstep(.75,.3,rr)*(.4+a.g)); k=core*14.; }

// Nuvem: berçários, reflexão, nebulosas escuras e as formas medidas em imagens
void cloud(vec3 p,float r,out vec3 e,out float k){
  vec3 s=SEED; vec4 a=nz(p*.36+s),b=nz(p*.93+s*2.+(a.rgb-.5)*.25); float edge=smoothstep(1.,.66,r+(b.r-.5)*.55+(a.g-.5)*.3)*smoothstep(1.,.92,r);
  if(uShape>.5){ float pc=mix(14.,2.35,smoothstep(1.1,2.1,length(uCam)));
    vec4 c=nz(p*2.3+s*3.); vec2 w=((b.rg-.5)*.055+(c.gb-.5)*.022)*(1.-.5*uThin)+(a.rg-.5)*.16*p.z;
    vec4 m=texture(uMap,(p.xy*pc/(pc-p.z)+w)*.5+.5);   // o mapa é projetado de onde a Terra o vê, então nada borra na vista de chegada
     float lum=max(m.r,m.g), hh=mix(.09+.24*sqrt(lum),.07,uThin), zc=(a.b-.5)*mix(.5,1.1,uThin)+(uThin>.5?.55*sqrt(max(0.,.8-dot(p.xy,p.xy)))*sign(a.g-.5):0.), z=(p.z-zc)/hh, prof=exp(-z*z)/hh*.5642;
    vec2 uv=p.xy*pc/(pc-p.z); vec3 h0=nz(vec3(uv*.55,.3)+s*5.).rgb, h1=nz(vec3(uv*1.25+(h0.rg-.5)*.5,.6)+s*6.).rgb, h2=nz(vec3(uv*2.6+(h1.rg-.5)*.4,.8)+s*7.).rgb;   // textura do gás no plano do céu, onde a chapa fotográfica satura
    float tex=(.2+1.1*h0.g*h0.g+1.3*pow(ridge(h1.r),5.)+.9*pow(ridge(h2.g),6.))*mix(1.35,.95,h1.b); float sat=smoothstep(.45,.9,lum);
    float det=mix(.22+1.5*b.g*b.g+1.35*pow(ridge(c.r),4.),.35+2.1*pow(ridge(c.r),5.)+.4*b.g,uThin);
    if(uCloud.w>.5&&uCloud.w<1.5){ e=vec3(0.); k=smoothstep(.22,.62,m.r)*prof*9.; return; }                               // nebulosa escura medida
    m.r=max(0.,m.r-mix(.05,.24,uBlue))/mix(.95,.76,uBlue); float I=pow(m.r,1.75), B=pow(m.g,1.5); vec3 hot=mix(cOut,cMid,smoothstep(.12,.45,m.r)); hot=mix(hot,cIn,smoothstep(.62,1.,m.r)*smoothstep(.25,.75,h0.r*.6+h1.g*.4));
    if(uThin>.5) hot=mix(cOut,cMid,smoothstep(.45,.58,b.b));
    vec3 neb=mix(hot*I,vec3(.62,.74,1.)*I,uBlue)+vec3(.24,.45,1.)*B*1.05;
    e=neb/(1.+.7*I)*prof*det*mix(.75+.4*tex,tex,sat)*edge*1.3;
    k=((1.-smoothstep(.15,.5,h1.g+.3*h0.b))*sat*2.2+m.b*5.+smoothstep(.6,.8,c.g*.5+b.r*.5)*lum*1.6)*uDust*prof*edge*smoothstep(-.35,.25,p.z-zc)+lum*prof*.1;
    return; }
  // Formas geradas: nove famílias (uForm.x), esticadas em cada eixo (uForm.yzw). tone leva da cor do miolo à da borda; lane é poeira própria da família
  vec3 u=p/uForm.yzw; a=nz(u*.36*uCloud.x+s); b=nz(u*.93*uCloud.x+s*2.+(a.rgb-.5)*.25);
  vec4 c=nz(u*2.4*uCloud.x+s*3.+(b.rgb-.5)*.16); vec3 q=u+(a.rgb-.5)*.8; float rr=length(q), F=uForm.x, body, tone=-1., lane=0., fall=1.;
  float n=a.g*.42+b.r*.36+c.r*.22, limit=smoothstep(1.02,.6,rr);
  if(F<.5) body=smoothstep(1.02,.25,rr);                                                                       // 0 irregular
  else if(F<1.5){ float x=(rr-.62)/.13; body=exp(-x*x)*exp(-sq(q.z/.36))*1.9*(.35+1.1*smoothstep(-.6,.7,dot(u,vec3(.6,.5,.62))+a.b-.5)); tone=smoothstep(-1.1,1.1,x); fall=0.; }   // 1 anel ou casca aberta
  else if(F<2.5){ float ax=abs(q.z), w=length(q.xy)/(.13+.8*ax); body=smoothstep(1.15,.55,w)*smoothstep(1.02,.7,ax)*(.5+.9*smoothstep(.2,.95,w)); tone=smoothstep(.1,.9,ax); lane=exp(-sq(u.z/.07))*smoothstep(.62,.2,length(u.xy))*1.5; fall=.35; }   // 2 dois lóbulos com cinturão escuro
  else if(F<3.5){ float h=u.z+(a.r-.5)*1.1+(b.g-.5)*.4+.1; body=smoothstep(-.04,.05,h)*exp(-max(h,0.)*2.3)*limit*1.5; tone=smoothstep(.55,.0,h); lane=smoothstep(.03,-.16,h)*limit*(.35+b.r); fall=0.; }   // 3 paredão iluminado sobre nuvem escura
  else if(F<4.5){ float g1=ridge(nz(u*.62*uCloud.x+(b.rgb-.5)*.3+s*5.).r), g2=ridge(nz(u*1.2+(b.rgb-.5)*.2+s*6.).g); body=limit*(pow(g1,15.)*2.6+pow(g2,17.)*1.7+.02); tone=smoothstep(.35,.65,b.b); n+=.1; fall=0.; }   // 4 véus e filamentos
  else if(F<5.5){ float h=clamp((.72-u.z)/1.5,0.,1.), w=length(u.xy+(a.rg-.5)*.8*h)/(.1+.34*sqrt(h)); body=smoothstep(1.1,.5,w)*smoothstep(.8,.62,u.z)*smoothstep(-.98,-.3,u.z)*(1.5-1.1*h); tone=h; fall=0.; }   // 5 cometária, cabeça e cauda
  else if(F<6.5){ body=0.; tone=0.; for(int i=0;i<4;i++){ vec3 k0=fract(s*float(i+3)*1.71)*2.-1.; float R0=.2+.22*fract(s.x*float(i+1)*3.3), x=(length(u-k0*.5+(b.rgb-.5)*.22)-R0)/.045; float g=exp(-x*x); body+=g; tone=max(tone,g*float(i)*.33); } body=min(body,1.6)*limit*1.3+.03*limit; n+=.08; fall=0.; }   // 6 bolhas agrupadas
  else if(F<7.5){ float sp=atan(q.y,q.x)+rr*4.2+a.b*2., arm=sq(max(0.,.5+.5*cos(sp*2.))); body=smoothstep(1.02,.2,rr)*exp(-sq(q.z/.24))*(.05+2.*arm); tone=smoothstep(.1,.85,rr); fall=.3; }   // 7 redemoinho
  else { body=smoothstep(.98,.3,rr); tone=smoothstep(-.18,.18,u.x*.8+u.y*.5+(a.r-.5)*1.1); float an=atan(u.y,u.x)+(b.r-.5)*1.3; lane=pow(abs(cos(an*1.5+uSeed)),26.)*smoothstep(.75,.2,rr)*2.2; fall=.6; }   // 8 duas cores, cortada por poeira
  vec4 w0=nz(u*1.75*uCloud.x+s*6.+(b.rgb-.5)*.4); float out1=smoothstep(.3,.95,r+(a.b-.5)*.6), fray=w0.r*.5+ridge(w0.g)*.5-.55;
  float d=smoothstep(.36-.1*uSoft,.78+.14*uSoft+.16*out1,n+min(body,1.)*.3-.12+fray*(.3+.5*out1))*body*(1.-.6*out1);   // desfia e rala para fora, em vez de terminar em um contorno
  vec3 m0=u*.95+(a.rgb-.5)*1.7+(b.rgb-.5)*.5; float m1=dot(m0,m0), rim0=smoothstep(1.,.45,r+(b.g-.5)*.7)*smoothstep(1.,.9,r);
  float mist=(exp(-m1*2.2)*smoothstep(.4,.72,a.g*.3+b.b*.4+w0.b*.3)*1.1+exp(-m1*1.4)*pow(ridge(w0.r),12.)*.5*(1.-uSoft))*rim0;   // fiapos de gás ralo em volta
  if(uCloud.w>.5&&uCloud.w<1.5){ e=cOut*d*.05; k=d*uDust*3.2*(.4+b.g)*edge; return; }                                      // escura
  float rc=length(p)*(1.+(b.g-.5)*.8), cav=uCloud.y>0.?smoothstep(uCloud.y*.55,uCloud.y*1.5,rc):1.;
  if(uCloud.w>1.5){ float g=0.; for(int i=0;i<3;i++) if(uStars[i].w>0.){ vec3 h=p-uStars[i].xyz; g+=uStars[i].w/(.03+dot(h,h)*5.); }     // reflexão: a luz cai com a distância às estrelas
    e=mix(cOut,cIn,smoothstep(1.,7.,g))*d*min(g,9.)*.3*(.4+1.2*c.g*c.g+.6*pow(ridge(c.r),3.)); k=d*uDust*(1.1+c.b)+lane*uDust*5.; e=e*edge+cOut*mist*.3; return; }
  float front=sq(ridge(clamp(d,0.,1.)))*body, veil=.25+1.5*c.g*c.g+.9*pow(ridge(c.r),4.);
  float tt=tone<0.?smoothstep(.05,.85,rc+.25*(b.b-.5)):clamp(tone+(b.b-.5)*.5,0.,1.); vec3 col=tt<.5?mix(cIn,cMid,tt*2.):mix(cMid,cOut,tt*2.-1.);
  e=col*(d*veil*cav*1.55+front*(.2+1.1*pow(ridge(c.r),5.))*(1.-out1))*exp(-rc*fall)*mix(1.05,1.6,step(.9,fall))+cIn*exp(-rc*rc*9.)*.2*step(.2,fall);
  float pil=nz(normalize(p+1e-4)*1.05+s*4.).r; float dust=smoothstep(uCloud.z*.2+.36,.68,b.b*.55+c.b*.2+pil*.35)*smoothstep(.16,.5,rc);
  k=(dust*min(body,1.)*mix(4.,9.,fall)+d*.25+lane*5.*(1.-out1)*smoothstep(.3,.75,n+fray*.7+.12))*uDust; e=e*(1.-.6*dust)*edge+mix(cOut,cMid,.4)*mist*.4; k=k*edge+mist*uDust*.25; e=mix(vec3(dot(e,vec3(.35,.45,.2))),e,.84); }

void main(){
  vec3 o=uCam,d=normalize(vP-uCam),col=vec3(0.); float tm=-dot(o,d), b2=dot(o,o)-tm*tm, T=1.;
  if(b2<1.){ float h=sqrt(1.-b2), t0=max(tm-h,0.), t1=tm+h;
    if(t1>t0){ float L=t1-t0, dt=L/uSteps, j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      for(float i=0.;i<uSteps;i++){ vec3 p=o+d*(t0+(i+j)*dt), e; float r=length(p),k; if(r>1.) continue;
        if(uMode<.5) cloud(p,r,e,k); else if(uMode<1.5) shell(p,r,e,k); else if(uMode<2.5) crab(p,r,e,k); else if(uMode<3.5) rings(p,r,e,k); else if(uMode<4.5) blast(p,r,e,k); else sparks(p,r,e,k);
        if(uMode>.5) e*=smoothstep(1.,.9,r);
        col+=T*e*dt; T*=exp(-k*dt); if(T<.01) break; } } }
  float D=length(o); col*=uGain*mix(uMode<.5?.3:.65,1.,smoothstep(.5,1.7,D));   // por dentro, o olho se adapta à névoa
                                                    // estrelas que acendem a nebulosa
  for(int i=0;i<6;i++){ vec4 s=uStars[i]; if(s.w<=0.) continue; vec3 v=s.xyz-o; float t=dot(v,d); if(t<=0.) continue; float x=length(cross(v,d))/length(v)*uPx, vis=mix(1.,T,.4)*smoothstep(14.,90.,uPx/D);
    col+=mix(vec3(.62,.76,1.),vec3(1.),.35)*s.w*vis*(3.4*exp(-x*x/2.6)+.16*exp(-x/3.)+.03*exp(-x/10.)); }
  if(uMode>3.5&&uMode<4.5&&tm>0.){ float x=sqrt(max(b2,0.))/D*uPx, R=uPx/D; col+=mix(cIn,vec3(1.),.4)*(1.6*exp(-x/(R*.07+3.))+.1*exp(-x/(R*.45+10.)))*smoothstep(1.,.7,sqrt(max(b2,0.))); }
  gl_FragColor=safe(vec4(col*uVeil,(1.-T)*uVeil.g)*uFade);
}`;
export const overFrag = /* glsl */`uniform sampler2D uTex; varying vec2 vUv; void main(){ gl_FragColor=texture2D(uTex,vUv); }`;
