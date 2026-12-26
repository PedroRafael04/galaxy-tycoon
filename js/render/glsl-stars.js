// Shaders das estrelas: pontos no céu interno da galáxia e a superfície de uma estrela vista de perto.

import { NOISE, SAFE, SWARM } from './glsl.js';

export const RSUN_LY = 7.3532e-8; // raio do Sol em anos-luz

export const pointVert = /* glsl */`
attribute vec3 aColor; attribute vec2 aData;   // luz visível e raio, em sóis
uniform vec3 uOffset; uniform float uPx,uRef,uFade,uDpr,uOuter;   // raio negativo: estrela de fora do disco, que se vê também com a nave longe (uOuter)
varying vec3 vC; varying float vHalo;
void main(){
  vec3 rel=position+uOffset; float d=max(length(rel),1e-14);
  float s=aData.x/d/d/uRef, ang=abs(aData.y)*${RSUN_LY.toExponential()}/d*uPx;     // brilho aparente e raio em pixels
  float mag=2.5*log2(max(s,1e-9))*.30103;                                // magnitudes acima da referência
  float o=step(aData.y,-1e-12), a=clamp(.55*pow(s,.3),.07*(1.-o),2.6)*smoothstep(.0,.02*o+1e-9,s)*mix(uFade,uOuter,o)*(1.-smoothstep(1.2,3.5,ang));
  float size=clamp(2.+.5*max(mag,0.),2.,15.)*uDpr;
  vHalo=smoothstep(3.,9.,mag);
  vC=aColor*a;
  gl_Position=projectionMatrix*mat4(mat3(viewMatrix))*vec4(rel/d,1.); gl_Position.z=0.;
  gl_PointSize=a<.004?0.:size*(1.+vHalo*1.6);
}`;
export const pointFrag = /* glsl */`
varying vec3 vC; varying float vHalo;
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float w=1.-r;
  float core=exp(-r*mix(2.4,26.,vHalo)), halo=exp(-sqrt(r)*5.)*vHalo*.45;
  gl_FragColor=vec4((min(vC,vec3(60.))*(core+halo)+vec3(core*core*.5*vHalo))*w,1.); }`;

/** Luz das estrelas que não se distinguem uma a uma. A densidade cai com r^-1,8, então a soma ao longo do raio depende só do ângulo até o centro. */
export const swarmFrag = /* glsl */`
varying vec3 vD; uniform vec3 uTo,cCore; uniform mat3 uInv; uniform float uMuch,uPx,uSeed;${NOISE}${SWARM}
void main(){
  vec3 d=normalize(vD); float c=dot(d,uTo), s=length(cross(d,uTo)), a=atan(s,c)/3.14159265;   // 0: rumo ao centro, 1: de costas para ele
  float sum=(1.-a)*pow(s+.035,-.8);                                                         // de cerca de 14 no centro a zero nas costas
  float much=uMuch*clamp(.3+.2*sum,0.,1.);
  vec3 col=swarm(d,-uInv[2],much,uPx,cCore,uSeed)*(.45+.55*much)+cCore*uMuch*(.003+.012*sum+.0016*sum*sum);
  gl_FragColor=safe(vec4(col*min(1.,uMuch*1.5),1.));
}`;

export const bodyVert = /* glsl */`
uniform mat3 uCamRot; uniform vec2 uTan; varying vec3 vD;
void main(){ vD=uCamRot*vec3(position.xy*uTan,-1.); gl_Position=vec4(position.xy,0.,1.); }`;

/** Tudo em raios da estrela, com o eixo de rotação em z. */
export const bodyFrag = /* glsl */`
varying vec3 vD;${SAFE}
uniform vec3 uCam,uCol,uCool,uAir; uniform float uPx,uFade,uTime,uSeed,uKind,uGran,uContrast,uSpots,uLimb,uLight,uCorona,uProm,uSoft,uWind,uOblate,uSpin,uBeam,uField,uSpotSize;
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*n3(p); p=p.yzx*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s/.9375; }
// Células de convecção: claras no centro, escuras nas bordas.
float cells(vec3 p,float t){ vec3 i=floor(p),f=p-i; float a=8.,b=8.;
  for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 g=vec3(x,y,z),h=h33(i+g),o=g+.5+.38*sin(t+6.283*h)-f; float d=dot(o,o); if(d<a){ b=a; a=d; } else if(d<b) b=d; }
  return clamp((sqrt(b)-sqrt(a))*1.9,0.,1.); }
vec3 spin(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x+s*p.y,-s*p.x+c*p.y,p.z); }

vec3 surface(vec3 p,float mu,float detail){
  vec3 q=spin(p,uTime*uSpin*(1.-.25*p.z*p.z))+uSeed;                    // o equador gira mais depressa que os polos
  float t=uTime*.12, big=fbm(q*(2.2+uGran*.12)+vec3(0.,0.,t*.3));
  vec3 w=q+(vec3(fbm(q*3.1+5.),fbm(q*3.1+17.),fbm(q*3.1+29.))-.5)*.28;
  float g=cells(w*uGran,t*2.); g=mix(.55,g,detail);
  float fine=mix(.5,cells(w*uGran*3.1+7.,t*3.),detail*detail);
  float heat=.5+uContrast*((g-.55)*.85+(fine-.5)*.3+(big-.5)*1.5);
  float lat=abs(p.z), belt=smoothstep(.02,.18,lat)*(1.-smoothstep(.5,.75,lat));
  float sp=fbm(q*uSpotSize+41.), spot=smoothstep(.69-.2*uSpots,.75-.2*uSpots,sp)*uSpots*mix(belt,1.,smoothstep(.5,1.,uSpots));
  float umbra=smoothstep(.75-.2*uSpots,.8-.2*uSpots,sp);
  heat-=spot*(.55+.75*umbra);
  heat+=smoothstep(.5,.68,sp)*(1.-spot)*uSpots*.35*(1.-mu);              // fáculas, mais visíveis perto da borda
  float dark=1.-uLimb*(1.-mu)-uLimb*.25*(1.-mu)*(1.-mu);
  heat-=uLimb*.3*sq(1.-mu);
  if(uOblate>.02) heat+=uOblate*2.2*(p.z*p.z-.45);                       // polos mais quentes que o equador
  float k=clamp(heat,0.,1.3);
  vec3 c=mix(uCool*.55,uCol,smoothstep(-.1,.7,k))+uCol*max(0.,k-.55)*.9;
  return c*uLight*(.55+.95*k)*max(dark,.32);
}
void main(){
  float squash=1./(1.-uOblate); vec3 o=uCam,d=normalize(vD); float D=length(o); o.z*=squash; d.z*=squash; float dl=length(d); d/=dl;
  float tc=-dot(o,d); vec3 cl=o+d*tc; float b=length(cl), px=max(length(o),1e-6)/uPx;   // px: raios estelares por pixel
  bool ahead=tc>0.; vec3 col=vec3(0.); float cover=0.;
  if(ahead){
    cover=1.-smoothstep(1.-px*.7-uSoft,1.+px*.7+uSoft*.4,b);
    if(cover>0.){ float bb=min(b,.9995), mu=sqrt(1.-bb*bb); vec3 p=normalize(cl*(bb/max(b,1e-6))-d*mu);
      col=surface(p,mu,clamp(1.6-px*uGran*2.2,0.,1.))*cover; }
  }
  float x=max(b-1.,0.), rpx=1./px; vec3 dir=cl/max(b,1e-6);
  if(ahead&&cover<1.){
    float out1=(1.-cover)*smoothstep(0.,.45,tc/length(o));                // some aos poucos quando a estrela fica para trás da nave
    // Coroa em jatos finos, presa à superfície, e o clarão da própria lente
    float ray=fbm(spin(dir,uTime*uSpin)*vec3(3.4)+uSeed), fil=fbm(dir*13.+uSeed+vec3(0.,0.,uTime*.05));
    float cor=(.6*exp(-x*9.)+.2*exp(-x*2.6)*(.35+1.5*ray*ray)*(.6+.8*fil)+.035/(.12+x*x*1.4))*uCorona*exp(-x*.16);
    float lens=.5*exp(-x*rpx/(7.+rpx*.05))*(1.-smoothstep(20.,160.,rpx));
    col+=mix(uCol,vec3(1.),.12)*(cor+lens)*out1;
    if(uProm>0.&&x<.5){                                                  // proeminências: arcos de plasma na borda
      vec3 q=spin(dir,uTime*uSpin); float reg=smoothstep(.56,.7,fbm(q*3.3+uSeed+9.));
      float h=.05+.22*n3(q*5.+uSeed), r=abs(fbm(vec3(q*9.)+vec3(x*14.-uTime*.05)+uSeed)-.5);
      col+=mix(uCool,vec3(1.,.25,.12),.5)*reg*exp(-r*22.)*smoothstep(h,h*.25,x)*uProm*1.6*out1; }
    if(uWind>0.){                                                        // vento estelar e casca expelida
      float n=fbm(dir*4.+uSeed+vec3(x*.5-uTime*.08)), shell=exp(-sq((x-5.5-2.*n)/1.6))*.5;
      col+=mix(uCol,vec3(1.,.45,.35),clamp(x*.12,0.,.75))*uWind*((.5/(.4+x*x))*(.25+1.7*n*n)+shell*(.1+n*n*1.4))*exp(-x*.2)*out1; }
  }
  if(uField>0.&&ahead&&b>1.){                                            // linhas do dipolo magnético
    vec3 ax=normalize(vec3(sin(uTime*uSpin)*.45,cos(uTime*uSpin)*.45,1.)); float ct=dot(dir,ax),s2=max(1.-ct*ct,.002),Ls=b/s2;
    vec3 e1=normalize(cross(ax,vec3(.3,.8,.1))),e2=cross(ax,e1); float ph=atan(dot(dir,e2),dot(dir,e1)+1e-6);
    float line=pow(max(0.,.5+.5*cos(log(Ls)*9.)),14.)*(.55+.45*cos(ph*8.));
    col+=vec3(.45,.55,1.)*line*uField*exp(-x*.22)*smoothstep(0.,.3,x)*(1.-smoothstep(.0,.6,px*2.)); }
  if(uBeam>0.){                                                          // feixes de rádio do pulsar
    float a=uTime*uSpin; vec3 ax=normalize(vec3(cos(a)*.62,sin(a)*.62,.78)); float da=dot(d,ax),q=max(1.-da*da,.02),oa=dot(o,ax),od=dot(o,d);
    float h=(oa-da*od)/q, t=(da*oa-od)/q;                                // ponto do eixo e do raio mais próximos um do outro
    if(t>0.&&!(b<1.&&t>tc)){ float ah=abs(h),w=.16+.13*ah+px, dist2=length(o+d*t-ax*h);
      col+=mix(uCol,vec3(.75,.85,1.),.5)*exp(-dist2*dist2/(w*w))*uBeam*smoothstep(.7,1.5,ah)*(.12+1./(1.+ah*.35))*(.55+.45*n3(vec3(ah*2.-uTime*6.,sign(h)*4.,uSeed)))*exp(-ah*.03); }
  }
  gl_FragColor=safe(vec4(col*uAir*uFade,cover*uFade));
}`;
