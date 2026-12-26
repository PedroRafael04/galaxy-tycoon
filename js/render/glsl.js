// Shaders do jogo. Cada bloco é independente e documentado; todos usam GLSL ES 3.00 via Three.js.

import { REDDEN_GLSL } from '../universe/reddening.js';

// Rede de segurança: um único pixel inválido (NaN ou infinito) se espalharia pelo efeito de brilho e apagaria a tela inteira.
export const SAFE = /* glsl */`
float ok1(float x){ return x>=0.?min(x,6e4):0.; }                      // com NaN a comparação é falsa e o resultado é zero
vec4 safe(vec4 c){ return vec4(ok1(c.r),ok1(c.g),ok1(c.b),min(ok1(c.a),1.)); }
float sq(float x){ return x*x; }                                       // sq(x) é indefinido para x negativo
`;

/** Ruído suave em 3D, comum a planetas e estrelas */
export const LATTICE = /* glsl */`float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
// Os oito cantos de uma célula, h31 em cada um, quatro por vez: a e b são os dois lados dela em cada eixo
float lattice(vec3 a,vec3 b,vec3 f){ a=fract(a*.1031); b=fract(b*.1031); vec4 x=vec4(a.x,b.x,a.x,b.x), y=vec4(a.y,a.y,b.y,b.y), k=y*(y+31.32), u=x*(a.z+31.32)+k+a.z*(x+31.32), v=x*(b.z+31.32)+k+b.z*(x+31.32);
  vec4 h=mix(fract((x+y+2.*u)*(a.z+u)),fract((x+y+2.*v)*(b.z+v)),f.z); vec2 r=mix(h.xz,h.yw,f.x); return mix(r.x,r.y,f.y); }
float n3(vec3 p){ vec3 i=floor(p),f=p-i; return lattice(i,i+1.,f*f*(3.-2.*f)); }
`;

export const NOISE = /* glsl */`${SAFE}float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;

// ---------------------------------------------------------------- Pontos: galáxias distantes
export const fieldVert = /* glsl */`
attribute vec3 aColor; attribute vec2 aData;
uniform vec3 uOffset; uniform float uPx,uAlpha,uView,uDpr,uCell;   // uCell: anos-luz por unidade de posição
varying vec3 vC;${REDDEN_GLSL}void main(){
  vec3 rel=position+uOffset; float d=length(rel);
  float ang=aData.x/d*uPx;
  float a=uAlpha*aData.y*(1.-smoothstep(.7,1.,d/uView))*(1.-smoothstep(16.,34.,ang));
  a*=min(3.2,4.4/pow(d+.25,.95));
  float size=clamp(ang*2.,1.9*uDpr,9.*uDpr);
  a*=mix(1.,.5,smoothstep(2.,9.,size/uDpr));
  vC=aColor*redden(d*uCell)*a;
  gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(rel,1.); gl_Position.z=0.;
  gl_PointSize=a<.004?0.:size;
}`;
/** O brilho da galáxia de destino, que de longe seria um ponto perdido entre milhares. */
export const beaconVert = /* glsl */`
uniform vec3 uDir,uCol; uniform float uSize; varying vec3 vC;
void main(){ vC=uCol; gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(uDir+position,1.); gl_Position.z=0.; gl_PointSize=uSize; }`;
export const fieldFrag = /* glsl */`
varying vec3 vC;
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard;
  gl_FragColor=vec4(vC*exp(-r*2.6)*(1.-r),1.); }`;

// ---------------------------------------------------------------- Mapa do disco, pintado uma vez por galáxia
export const bakeVert = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export const bakeFrag = /* glsl */`
varying vec2 vUv;
uniform float uSeed,uKind,uArms,uPitch,uBar,uSharp,uFloc,uWind,uDust,uHii;
uniform vec3 cCore,cDisk,cArm,cHii; uniform vec4 uRing,uSpot; uniform vec4 uHub; // anel (raio, largura, luz, poeira), mancha H II, (anel interno, sua luz, raios, luz do disco velho)
${NOISE}
void main(){
  vec2 s=vec2(uSeed,uSeed*1.7);
  vec2 p=vUv*2.-1.; p.y*=uWind;
  p+=(vec2(fbm(p*2.3+s),fbm(p*2.3+s+31.))-vec2(fbm(s),fbm(s+31.)))*.09*uFloc; // o centro fica no lugar
  float r=length(p), rr=max(r,.004), a=atan(p.y,p.x);
  float rim=1.-smoothstep(.62,1.,mix(r,length(vUv*2.-1.),.65));
  float n1=fbm(p*7.+s), n2f=fbm(p*21.+s*2.), n3=fbm(p*52.+s*3.);
  vec3 e=vec3(0.); float dust=0.;
  if(uKind<.5){                                  // espiral, com ou sem barra
    float ph=uArms*(a-log(rr/uBar)/tan(uPitch))+(fbm(p*3.6+s)-.5)*4.6*uFloc;
    vec2 along=vec2(cos(ph),sin(ph));             // coordenada que acompanha o braço, sem emenda em ±180°
    float fe=fbm(along*1.7+vec2(log(rr)*8.,s.x));
    float c=max(0.,.5+.5*cos(ph+(fe-.5)*2.2));
    float inner=smoothstep(uBar*.55,uBar*1.15,r);
    float arm=pow(c,uSharp+.8)*inner, wide=pow(c,.8)*inner;
    float env=exp(-r*3.1);
    float bar=exp(-sq(p.y/(uBar*.17)))*(1.-smoothstep(uBar*.7,uBar*1.08,abs(p.x)))*step(.1,uBar);
    e+=cDisk*env*(.3+.8*n1*n1)*uHub.w;
    e+=mix(cCore,cDisk,.35)*bar*.8;
    float clump=smoothstep(.25,.8,n2f)*(.35+1.3*fe);
    vec3 young=mix(cDisk,cArm,smoothstep(.05,.32,r));
    e+=young*(arm*(.12+2.1*clump)+wide*.22*n1)*exp(-r*1.7)*1.25;
    float kn=smoothstep(.6,.82,n3)*smoothstep(.42,.7,n2f);
    e+=cHii*kn*arm*uHii*6.*exp(-r*.8);
    e+=cArm*smoothstep(.64,.86,n3)*arm*3.*exp(-r*.8);
    float lane=pow(max(0.,.5+.5*cos(ph+1.05+(fe-.5)*3.)),3.5)*inner;
    float veins=pow(max(0.,1.-abs(2.*fbm(p*13.+along*.7+s)-1.)),5.);
    dust=(lane*(.25+1.8*n2f)+veins*.9*(.3+c)+.15*n1)*exp(-r*1.5)*uDust*smoothstep(.03,.14,r);
  } else if(uKind<2.5){                          // lenticular: disco liso
    e+=cDisk*exp(-r*3.4)*(1.05+.15*n1)*1.3*uHub.w;
    e+=cDisk*exp(-sq((r-.52)/.07))*.09;
    dust=exp(-sq((r-.2)/.05))*uDust*(.3+n2f)*1.6*step(uRing.w,.001);
  } else if(uKind<3.5){                          // irregular: manchas sem simetria
    vec2 q=p*vec2(1.,1.35)+vec2(.12,-.08);
    float body=smoothstep(.95,.05,length(q)+(fbm(p*2.6+s)-.5)*1.1);
    float cl=smoothstep(.42,.85,n1)*body;
    e+=cDisk*body*body*(.25+.5*n1)*uHub.w;
    e+=cArm*cl*(.4+2.2*n2f*n2f)*1.5;
    e+=cHii*smoothstep(.55,.78,n3)*smoothstep(.42,.72,n2f)*body*uHii*4.;
    dust=smoothstep(.5,.75,fbm(p*6.+s*4.))*body*uDust;
  } else if(uKind>4.5){                          // faixa de poeira retorcida atravessando uma elíptica
    float band=smoothstep(.98,.55,r)*smoothstep(.04,.16,r);
    dust=band*uDust*(.45+.9*n1)*(.6+.6*n2f);
    e+=cArm*band*smoothstep(.5,.75,n2f)*.35+cHii*band*smoothstep(.55,.75,n2f)*uHii*.5;
  } else {                                       // anelar: onda de choque circular
    float w=(fbm(p*3.+s)-.5)*min(.1,uRing.y*1.3);
    float ring=exp(-sq((r-uRing.x+w)/uRing.y))*uRing.z, in2=exp(-sq((r-uHub.x+w)/.05))*step(.01,uHub.x);
    e+=cDisk*exp(-r*4.)*(.5+.4*n1)*uHub.w;
    e+=cArm*ring*(.12+2.6*smoothstep(.3,.75,n1)*smoothstep(.25,.75,n2f))*1.5+mix(cDisk,cArm,.4)*in2*uHub.y*(.3+1.2*n2f);
    e+=cHii*ring*smoothstep(.54,.78,n3)*uHii*3.2;
    float sp=pow(max(0.,.5+.5*cos(a*(uHub.z>.3?14.:9.)+fbm(p*5.+s)*9.+r*8.)),4.)*smoothstep(uHub.x-.05,uHub.x+.1,r)*smoothstep(uRing.x+.02,uRing.x-.16,r);
    e+=mix(cDisk,cArm,.5*step(.5,uHub.z))*sp*uHub.z*n1;
    dust=ring*n2f*uDust*.7;
  }
  if(uKind<2.5&&uRing.x>0.){                     // anel de estrelas jovens e poeira somado ao disco
    float g=exp(-sq((r-uRing.x+(fbm(p*3.+s)-.5)*uRing.y*.7)/uRing.y));
    e+=mix(cDisk,cArm,.6)*g*uRing.z*(.3+1.5*n1*n2f)*1.6+cHii*g*uRing.z*uHii*smoothstep(.56,.8,n3)*2.;
    dust+=g*uRing.w*(.45+1.1*n2f);
  }
  if(uSpot.w>0.){ float q=length(vUv*2.-1.-uSpot.xy)/uSpot.z; e+=mix(cHii,vec3(1.),.35)*uSpot.w*exp(-q*q*(1.2+n2f))*(.4+1.2*n3); }
  gl_FragColor=safe(vec4(sqrt(clamp(e*rim/4.,0.,1.)),clamp(dust*rim*.6,0.,1.)));
}`;

// ---------------------------------------------------------------- Volume: galáxia resolvida
export const volVert = /* glsl */`
uniform vec3 uCam,uBox; uniform mat3 uRot; varying vec3 vP;
void main(){ vP=position*uBox;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*uRot*(vP-uCam),1.); gl_Position.z=0.; }`;
/** Traz a galáxia calculada em meia resolução para a cena, com um desfoque de dois pixels: some a trama do sorteio dos passos. */
export const mistFrag = /* glsl */`uniform sampler2D uTex; varying vec2 vUv;
void main(){ vec2 e=1./vec2(textureSize(uTex,0)); vec4 c=vec4(0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) c+=texture2D(uTex,vUv+e*vec2(i,j)*1.2); gl_FragColor=c/9.; }`;

export const volFrag = /* glsl */`
varying vec3 vP;${SAFE}
uniform vec3 uCam,cCore,cDisk,cJet; uniform sampler2D uMap;
uniform float uH,uWarp,uDisc,uBulge,uQ,uShell,uFade,uJet,uTex,uPx,uSteps,uTime,uGain,uPuff,uBs,uCusp,uPlum,uGlare,uGlareR,uJetW,uJetG,uJetOne,uIn,uDustIn; uniform vec3 uLobe,uTint;   // uTint: desvio para o vermelho
${LATTICE}float erfA(float x){ return sign(x)*sqrt(1.-exp(-x*x*1.2732)); }
// Integral de uma gaussiana 3D achatada ao longo do raio, entre t1 e t2.
float gauss(vec3 o,vec3 d,float s,float q,float t1,float t2){
  o.z/=q; d.z/=q; float a=dot(d,d),b=dot(o,d)/a,m=dot(o,o)-b*b*a,k=sqrt(a)/s;
  return exp(-max(m,0.)/(s*s))*.5*(erfA((t2+b)*k)-erfA((t1+b)*k))/sqrt(a);
}
vec3 bulge(vec3 o,vec3 d,float t1,float t2){
  if(uDisc>.5){ float s=uBs;
    return cCore*(2.6*gauss(o,d,s*.28,uQ,t1,t2)+1.15*gauss(o,d,s*.75,uQ,t1,t2)+.34*gauss(o,d,s*1.7,uQ,t1,t2))*(.35+uBulge*1.3); }
  if(uPlum>.5) return mix(cCore,cDisk,.5)*(.62*gauss(o,d,.26,uQ,t1,t2)+.2*gauss(o,d,.5,uQ,t1,t2));  // anã esferoidal: difusa, sem núcleo
  vec3 outer=mix(cCore,cDisk,.7);
  return cCore*uCusp*(2.6*gauss(o,d,.03,uQ,t1,t2)+1.25*gauss(o,d,.09,uQ,t1,t2))
    +mix(cCore,outer,.5)*.5*gauss(o,d,.22,uQ,t1,t2)+outer*.15*gauss(o,d,.48,uQ,t1,t2);
}
void main(){
  vec3 o=uCam,d=normalize(vP-uCam),col=vec3(0.); float T=1.,Tb=1.,Tm=1.;
  float dz=abs(d.z)<1e-5?1e-5:d.z, tp=-o.z/dz, tm=-dot(o,d);
  if(uDisc>.5){
    float H=uH*4.+abs(uWarp)+uPuff;
    float ta=(-H-o.z)/dz,tb=(H-o.z)/dz,t0=max(min(ta,tb),0.),t1=max(ta,tb);
    float A=dot(d.xy,d.xy),B=dot(o.xy,d.xy),C=dot(o.xy,o.xy)-1.,D=B*B-A*C;
    if(D>0.&&A>1e-9){ D=sqrt(D); t0=max(t0,(-B-D)/A); t1=min(t1,(-B+D)/A);
      if(t1>t0){
        float dt=(t1-t0)/uSteps, j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        for(float i=0.;i<uSteps;i++){
          float t=t0+(i+j)*dt;
          if(uIn>0.){ float a=(i+j)/uSteps,L=t1-t0; t=t0+L*mix(a,a*a*a,uIn); dt=L*mix(1.,3.*a*a,uIn)/uSteps; }   // por dentro, passos curtos perto da nave
          vec3 p=o+d*t;
          float r2=dot(p.xy,p.xy), z=abs(p.z-uWarp*r2*sin(atan(p.y,p.x))-uPuff*sin(p.x*7.+p.y*3.)*sin(p.y*6.-p.x*2.+1.));
          vec4 m=textureLod(uMap,p.xy*.5+.5,log2(max(1.,uTex*.5*t/uPx)));
          float h=uH*(.75+.7*r2);
          vec3 e=m.rgb*m.rgb*4.*exp(-z/h)/(2.*h);
          float k=m.a*7.5*exp(-z/(h*.4))/(.8*h)+dot(e,vec3(.2));
          if(uIn>0.){                                    // por dentro: a luz próxima já está nas estrelas do censo e a poeira forma nuvens
            float c=n3(p*vec3(26.,26.,120.))*.6+n3(p*vec3(71.,71.,290.)+9.)*.4; c=smoothstep(.38,.72,c);
            e*=mix(1.,smoothstep(.0,.16,t)*(.55+.9*n3(p*vec3(40.,40.,150.)+31.)),uIn);
            k=mix(k,(c*c*15.*exp(-z/(h*.8))*exp(-r2*1.6)*smoothstep(.01,.06,t)+m.a*7.*exp(-z/(h*.6)))*uDustIn+dot(e,vec3(.06)),uIn); }
          if(uIn>0.){ float z1=1.-uIn*smoothstep(.55,1.,abs(p.z)/H); e*=z1; k*=z1; }          // sem borda visível no topo do disco
          col+=T*e*dt; T*=exp(-k*dt);
          if(t<tp) Tb=T; if(t<tm) Tm=T;
        }
      }
    }
    if(tp<0.) Tb=1.;
  }
  if(uIn>.5&&uDisc>.5) col+=bulge(o,d,0.,1e5)*Tm;       // por dentro, a poeira cobre o bojo por igual dos dois lados do plano
  else if(uDisc>.5&&tp>0.) col+=bulge(o,d,0.,tp)+bulge(o,d,tp,40.+abs(tp))*mix(T,Tb,.5);
  else col+=bulge(o,d,0.,1e5);
  if(uShell>0.){ float tc=max(-dot(o,d),0.); vec3 c=o+d*tc; c.z/=uQ; float b=length(c);
    col*=1.+uShell*smoothstep(.12,.3,b)*sin(46.*pow(b,.6)+2.*c.x); }
  if(uJet>0.){                                    // jatos relativísticos e lóbulos de rádio
    float A=max(dot(d.xy,d.xy),.02),tc=-dot(o.xy,d.xy)/A;
    if(tc>0.){ float h=o.z+tc*d.z,ah=abs(h),x=length(o.xy+tc*d.xy),xj=ah/uJet,w=max((.00001+.006*ah/(ah+.012)+.03*ah)*uJetW,1.1*length(o)/uPx);   // a base é estreita: larga, ela viraria uma parede de luz para a nave no centro
      float kn=.65+.35*sin(xj*40.-uTime*1.4)*sin(xj*14.+1.); if(uJetW>4.) kn=.8;
      float f=exp(-x*x/(w*w))*(1.-smoothstep(uJet*.8,uJet*1.05,ah))*kn*(.25+.75*exp(-xj*2.5))*uJetG*(h<0.?uJetOne:1.);
      col+=cJet*f*mix(.6,1.5,smoothstep(-.6,.6,-sign(h)*d.z))*mix(1.,T,h*o.z<0.?1.:0.);
    }
  }
  if(uLobe.z>0.){ vec3 up=vec3(0.,0.,uLobe.x); float s=uLobe.y;       // lóbulos de rádio
    col+=cJet*(.13*uLobe.z)*(gauss(o-up,d,s,1.3,0.,1e6)+gauss(o+up,d,s,1.3,0.,1e6)+.8*gauss(o-up*1.12,d,s*.45,1.,0.,1e6)+.8*gauss(o+up*1.12,d,s*.45,1.,0.,1e6)); }
  if(uGlare>0.){ float R=length(o),b=length(cross(o,d)),g=b/max(R,1e-6)*uPx;  // quasar: o núcleo ofusca a galáxia
    float win=1.-smoothstep(.15,1.,b/uGlareR); win*=win;   // some antes da borda do volume desenhado
    if(dot(o,d)<0.) col+=win*mix(vec3(.72,.84,1.),cCore,.2)*uGlare*(16.*min(1.,.12+uPx/R/70.)*exp(-g*g/(5.+55.*uGlare*min(1.,uPx/R/90.)))+min(1.,uPx/R/70.)*(1.1*exp(-g/(6.+18.*uGlare*min(1.,uPx/R/90.)))+.13*exp(-g/80.))); }
  gl_FragColor=safe(vec4(col*uTint*uGain,1.-T)*uFade);
}`;

// ---------------------------------------------------------------- Grãos: estrelas da galáxia mais próxima
export const starVert = /* glsl */`
attribute vec3 aColor; uniform vec3 uCam; uniform mat3 uRot; uniform float uFade,uDpr,uBig; varying vec3 vC;
void main(){ vec3 q=position-uCam; vC=aColor*uFade;
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*uRot*q,1.); gl_Position.z=0.;
  gl_PointSize=(1.5+1.2*step(1.1,aColor.r+aColor.g))*uDpr*uBig; }`;

/** Ruído 3D, cor de corpo negro e disco de acreção: usados pelos buracos negros gigantes e pelos estelares. */
const GLOW = /* glsl */`float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float z=i.z*17.31;
  return mix(n2(i.xy+f.xy+z),n2(i.xy+f.xy+z+17.31),f.z); }
vec3 bb(float T){ float t=clamp(T,900.,30000.)/100.; vec3 c;
  c.r=t<=66.?1.:1.2929*pow(t-60.,-.1332);
  c.g=t<=66.?.39008*log(t)-.63184:1.12989*pow(t-60.,-.07551);
  c.b=t>=66.?1.:t<=19.?0.:.54321*log(t-10.)-1.19625;
  c=clamp(c,0.,1.); return c*c; }
`;
const DISK = /* glsl */`vec4 disk(vec3 p,vec3 v){
  float r=length(p.xy); if(r<uRin||r>uRout) return vec4(0.);
  float om=1.6*pow(r,-1.5), an=atan(p.y,p.x), dens=0.;
  for(int k=0;k<2;k++){ float ph=fract(uTime*.035+float(k)*.5), t=(ph-.5)*28.57;
    float a2=an-om*t*2.2; vec2 u=vec2(cos(a2),sin(a2));
    float n=n3(vec3(u*(1.6+r*.22),r*1.9+uSeed))*.6+n3(vec3(u*4.2,r*5.3+uSeed))*.4;
    dens+=n*(1.-abs(ph*2.-1.)); }
  float x=uRin/r, edge=smoothstep(uRin,uRin*1.12,r)*(1.-smoothstep(uRout*.55,uRout,r));
  float prof=pow(x,2.1);
  // Efeito Doppler relativístico + desvio gravitacional
  float beta=min(.72,sqrt(.5/max(r-1.,.5))); vec3 vel=vec3(-p.y,p.x,0.)/r;
  float g=sqrt(max(1.-1.5/r,.05))/(1.+beta*dot(vel,normalize(v)));
  float T=uTemp*pow(x,.6)*g;
  vec3 c=bb(T)*prof*pow(g,3.)*(.15+2.1*dens*dens)*uDiskI*2.6;
  return vec4(c*edge,clamp(edge*(.35+dens)*(.4+.6*prof)*1.1,0.,.96));
}
`;
export const ACCRETION = NOISE + GLOW + DISK;
// ---------------------------------------------------------------- Núcleo: céu central, disco de acreção e jatos
export const nucVert = /* glsl */`
uniform mat3 uInv; uniform vec2 uTan; varying vec3 vD;
void main(){ vD=uInv*vec3(position.xy*uTan,-1.); gl_Position=vec4(position.xy,0.,1.); }`;
/** Enxame de estrelas do centro de uma galáxia: pontinhos sorteados por direção, em camadas cada vez mais finas. much: de 0 a 1, quanto o céu está cheio ali. */
export const SWARM = /* glsl */`
// fwd: para onde a câmera olha. Longe do meio da tela a perspectiva estica tudo, e a conta desfaz isso para cada grão continuar redondo.
vec3 swarm(vec3 d,vec3 fwd,float much,float px,vec3 warm,float seed){
  float z=max(dot(d,fwd),.2); mat3 M=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);
  vec3 c=vec3(0.);
  for(int l=0;l<3;l++){ float k=float(l), s=52.*pow(2.15,k); vec3 p=M*d*s+seed+k*19., i=floor(p),h=h33(i), q=(fract(p)-.5-(h-.5)*.8)*M;   // v*M: de volta aos eixos de d
    float on=step(h.x,much*(.42+.2*k)), deep=dot(q,d), r=length(vec2(deep,length(q/z-d*dot(q,fwd)/(z*z)))), w=max(.05,s/px*.8);
    c+=on*mix(mix(warm,vec3(1.,.5,.25),h.y*.55),vec3(.8,.88,1.),step(.88,h.z))*exp(-r*r/(w*w))*(.25+1.9*pow(h.y,5.))*min(1.,.012/(w*w)+.2); }
  return c;
}`;
export const nucFrag = /* glsl */`
varying vec3 vD;
uniform vec3 uCam,cCore,cDisk,cArm,cJet; uniform float uFade,uTime,uRin,uRout,uTemp,uDiskI,uJet,uGlow,uPx,uSeed,uHole;
${NOISE}
${GLOW}${SWARM}
// Céu visto do centro da galáxia: enxame de estrelas velhas, bojo e a faixa do próprio disco.
vec3 sky(vec3 d){
  vec3 c=vec3(0.);
  for(int l=0;l<3;l++){ float s=26.*pow(2.1,float(l)); vec3 p=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*d*s+uSeed+float(l)*19.; if(l==1) p=p.yzx+p.zxy*.37; vec3 i=floor(p),f=fract(p)-.5;
    vec3 h=h33(i); float on=step(.45,h.x), r=length(f-(h-.5)*.84);
    float px=s/uPx, w=max(.028,px*.85);
    c+=on*mix(mix(cCore,vec3(1.,.5,.25),h.y*.6),cArm,step(.86,h.z))*exp(-r*r/(w*w))*(.35+3.2*pow(h.y,7.))*min(1.,.0016/(w*w)+.25); }
  c+=swarm(d,d,.95,uPx,cCore,uSeed)+cCore*.02;
  float z=abs(d.z), n=fbm(normalize(d.xy+1e-5)*2.6+vec2(d.z*7.,-d.z*4.)+uSeed);
  c+=cCore*(.004+.022*exp(-z*3.))*(.3+1.2*n);
  c+=mix(cDisk,cArm,.3)*.10*exp(-z*13.)*(.2+1.6*n)*(1.-.75*exp(-z*46.)*smoothstep(.35,.6,n));
  return c;
}
${DISK}void main(){
  vec3 d=normalize(vD),o=uCam; float R=length(o);
  float tc=-dot(o,d); vec3 cl=o+d*tc; float b=length(cl);
  vec3 v=d; vec4 acc=vec4(0.); bool cap=false;
  float bpx=uPx/R;                                // tamanho de 1 raio de Schwarzschild em pixels
  float reach=uRout*2.2;
  if(uHole>.5&&bpx>.02&&b<reach&&(tc>0.||R<reach)){
    vec3 p=o; if(R>reach) p=o+d*(tc-sqrt(max(reach*reach-b*b,0.)));
    vec3 hv=cross(p,v); float h2=dot(hv,hv);
    for(int i=0;i<170;i++){
      float r=length(p); if(r<1.01){ cap=true; break; } if(r>reach*1.02&&dot(p,v)>0.) break;
      float dt=clamp(.13*(r-.85),.03,2.6);
      if(p.z*v.z<0.) dt=min(dt,max(abs(p.z/v.z)*1.02,.04));
      vec3 vh=v-.75*h2*p/pow(r,5.)*dt, q=p+vh*dt; float rq=length(q);
      v=vh-.75*h2*q/pow(max(rq,.5),5.)*dt;
      if(p.z*q.z<=0.&&p.z!=q.z){ vec4 c=disk(mix(p,q,p.z/(p.z-q.z)),v); acc.rgb+=(1.-acc.a)*c.rgb; acc.a+=(1.-acc.a)*c.a; }
      p=q; if(acc.a>.985) break;
    }
  } else if(uHole>.5&&tc>0.&&b<4000.) v=normalize(d-normalize(cl)*2./b);
  vec3 col=acc.rgb; if(!cap) col+=(1.-acc.a)*sky(normalize(v));
  if(uJet>0.){
    float A=max(dot(d.xy,d.xy),.004),t=-dot(o.xy,d.xy)/A;
    if(t>0.&&!(cap&&t>R)){ float h=o.z+t*d.z,ah=abs(h),x=length(o.xy+t*d.xy);
      float w=.32+.075*ah, l=log(1.+ah);
      float kn=.55+.9*n3(vec3(l*5.-uTime*1.5,sign(h)*3.,uSeed));
      float f=exp(-x*x/(w*w))+.35*exp(-x*x/(w*w*.12));
      f*=kn*smoothstep(.9,2.2,ah)*(.22+.78*exp(-l*.42));
      col+=cJet*f*uJet*mix(.5,1.6,smoothstep(-.45,.45,-sign(h)*d.z))*(1.-acc.a*step(0.,-h*o.z)); }
  }
  // Brilho pontual quando o disco ainda é menor que um pixel, halo difuso quando já aparece
  float ang=b/max(R,1e-6)*uPx, res=smoothstep(.25,3.,bpx*uRout*.2);
  if(uHole>.5&&tc>0.) col+=bb(uTemp)*(1.-res)*(uGlow*(3.*exp(-ang*ang/5.)+.10*exp(-ang/22.))+.9*exp(-ang*ang/3.));
  col+=bb(uTemp*.8)*res*uDiskI*.028*exp(-b/(uRout*.7))*(uHole>.5&&tc>0.&&!cap?1.:0.);
  gl_FragColor=safe(vec4(col,1.)*uFade);
}`;
