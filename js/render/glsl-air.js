// O ar dos mundos sólidos e gasosos. A mesma conta pinta o planeta visto do espaço (planetFrag), o chão de perto (terrainFrag) e o céu
// visto do chão (skyFrag): por isso a descida atravessa a atmosfera sem salto. Tudo em raios do corpo, já com o achatamento desfeito.
// Quem usa declara antes: uSun, uSunCol, uAmb e eclipse(), do bloco LIGHT, e o ruído do bloco NOISE.

export const AIR = /* glsl */`
uniform vec3 uRay,uHaze; uniform float uMie,uH,uTop,uDust;
/** Quanto ar a luz atravessa em uma direção inclinada, em vezes o que há acima do ponto (função de Chapman). c: cosseno com a vertical */
float chap(float x,float c){ float k=sqrt(1.5707963*x), a=k/((k-1.)*abs(c)+1.); return c>=0.?a:min(1e4,2.*k*exp(min(60.,x*(1.-sqrt(max(0.,1.-c*c)))))-a); }
/** Luz espalhada entre t0 e t1 do raio, em N passos. T: quanto do fundo passa. Sq e Tq: o mesmo, só até tq. deep: raio abaixo do qual a luz já passou por um teto de nuvens */
vec3 airTo(vec3 o,vec3 d,float t0,float t1,float tq,float deep,int N,out vec3 T,out vec3 Sq,out vec3 Tq){
  vec3 sum=vec3(0.),tau=vec3(0.),ext=uRay+uMie*1.1; float mu=dot(d,uSun), pr=.75*(1.+mu*mu), g=.72, pm=.36*(1.-g*g)/pow(max(1.+g*g-2.*g*mu,1e-3),1.5)+.35;
  vec3 haze=uMie*mix(uHaze,vec3(.42,.57,.7),uDust*smoothstep(.75,1.,mu)); // a poeira fina de Marte espalha para a frente mais azul que vermelho: o poente lá é azulado
  float tm=clamp(-dot(o,d),t0,t1), A=tm-t0, B=t1-tm; int n=A<=1e-6?0:B<=1e-6?N:N/2; Sq=vec3(0.); Tq=vec3(1.); // passos mais curtos perto do ponto mais baixo do raio
  for(int i=0;i<N+uNil;i++){ bool up=i>=n; float m=up?float(N-n):float(n), j=up?float(i-n):float(n-1-i), a=(j+.5)/m, b0=j/m, b1=(j+1.)/m, k=up?B:-A, x=tm+k*a*a, ds=abs(k)*(b1*b1-b0*b0);
    vec3 p=o+d*x; float r=length(p), den=exp(-max(0.,r-1.)/uH)*ds/uH, c=dot(p,uSun)/r, lit=c<0.?smoothstep(1.-uH*3.,1.,r*sqrt(1.-c*c)):1.; vec3 dt=ext*den;
    float way=exp(-max(0.,r-1.)/uH)*chap(r/uH,c); vec3 od=(ext+uRay.b*vec3(.07,.13,0.))*way, s=exp(-tau-dt*.5), q=s*den*(r<deep?exp(-od*.9)*lit*(uRay+uMie)*uHaze*uHaze*.6:exp(-od*.9)*lit*(uRay*pr+haze*pm)+exp(-ext*log(1.+way)*1.1)*smoothstep(-.21,.05,c)*mix(uRay*vec3(.3,.55,1.25)+uMie*uHaze*.15,(uRay+uMie*uHaze*.3)*.12,smoothstep(-.05,.35,c))); // od inclui o ozônio, que tira o verde do poente. A última parcela é a luz que já se espalhou mais de uma vez: ela mantém o céu azul depois que o Sol se põe
    float lo=up?tm+B*b0*b0:tm-A*b1*b1, w=clamp((tq-lo)/max(ds,1e-9),0.,1.); Sq+=q*w; Tq*=exp(-dt*w); sum+=q; tau+=dt; }
  vec3 L=uSunCol*.38*eclipse(o+d*tm); Sq*=L; T=exp(-tau); return sum*L; }
vec3 air(vec3 o,vec3 d,float t0,float t1,int N,out vec3 T){ vec3 a,b; return airTo(o,d,t0,t1,-1.,0.,N,T,a,b); }
/** Cor da luz da estrela depois de atravessar o ar, no chão. c: cosseno com a vertical */
vec3 sunTint(float c){ return uH>0.?exp(-(uRay+uMie*.6)*min(chap(1./uH,max(c,0.)),40.)*.75):vec3(1.); }
/** Claridade que o céu espalha sobre o chão */
vec3 skyGlow(float c){ return uH>0.?(uRay*1.6+uMie*uHaze*.6)*max(smoothstep(-.15,.4,c),.5*smoothstep(-.2,.02,c))*.2:vec3(0.); }
`;

// Profundidade do passe do chão. Longe, logarítmica: de metros a milhares de quilômetros. Até DEEP metros, a comum, em perspectiva: só ela é
// exata no meio de um triângulo, e sem isso o chão de 1,4 m entre dois vértices cobriria, ou mostraria demais, a grama e as pedras aos pés do jogador
export const DEPTH = /* glsl */`
uniform float uFar; const float DEEP=12., SKIN=.08;
float depthA(){ return 2.*log2(1.+DEEP)/uFar-1.; } float depthB(){ return (depthA()+1.)/(1./SKIN-1./DEEP); }
vec4 deepen(vec4 p){ float A=depthA(), B=depthB(); p.z=p.w<DEEP?(A+B/DEEP)*p.w-B:(2.*log2(1.+p.w)/uFar-1.)*p.w; return p; }
/** Metros à frente da câmera, a partir do que está na textura de profundidade */
float metres(float dep){ float z=dep*2.-1., A=depthA(), B=depthB(); return z<A?B/(A+B/DEEP-z):exp2(dep*uFar)-1.; }
`;

// Camadas finas de nuvens vistas de qualquer altura, com o mapa de nuvens do planeta: a das baixas e médias (uDeckH) e, nos mundos de nuvens separadas, a das altas (uHighH). Perto dela, as nuvens com volume (glsl-clouds.js) a substituem. Precisa ainda de uT0, uW, uR (raio em metros) e uPx.
export const DECK = /* glsl */`
uniform float uCloudH,uDeckH,uHighH,uCloudFull,uCloudSpin,uAlt,uGain; /* uGain: a vista se acostuma à luz do chão */ uniform vec3 uCloudCol,uCloudDark;
uniform sampler2D uSky,uT2; uniform vec3 uSkyE,uSkyF,uFogC; uniform float uVol,uRng,uFogK,uFogH;
/** O tempo sobre um ponto do corpo, no mapa em volta da nave: nuvem, chuva e nuvem sem detalhe. Os pontos dele são mais finos perto do centro */
vec4 skyAt(vec3 p){ vec2 x=vec2(dot(p,uSkyE),dot(p,uSkyF))*uR/uRng; float s=length(x); return textureLod(uSky,.5+.5*x*1.25/(s+.25),0.); }
/** Chuva, neve ou poeira no ar em volta da nave, mais densa junto do chão. ps: quanto do fundo passa em t metros */
vec3 mist(vec3 c,float mu,float t,out vec3 ps){ ps=vec3(1.); if(uFogK<=0.) return c; t=min(t,2.5e4); float x=mu/uFogH, y=x*t, tau=uFogK*exp(-max(0.,uAlt*uR)/uFogH)*(abs(y)<1e-3?t:(1.-exp(min(60.,-y)))/x), f=exp(-tau), nl=dot(normalize(uCam),uSun);
  ps=vec3(f); return c*f+(1.-f)*uFogC*(uSunCol*(sunTint(nl)*max(0.,nl*.92+.08)*.42+skyGlow(nl))+uAmb*.5); }
vec2 cloudUv(vec3 p){ return vec2(fract((atan(p.y,p.x)-uCloudSpin)/6.2831853+.5),asin(clamp(p.z,-1.,1.))/3.14159265+.5); }
float cloudLod(float foot){ return log2(max(foot*uW/6.2831853,1e-4)); }
float deckMap(vec3 p,float foot){ return textureLod(uT0,cloudUv(p),cloudLod(foot)).a; }
/** Quanto as nuvens sobre um ponto tapam a estrela. w: o tempo, de skyAt */
float shadeOf(vec4 w){ return max(max(.86*smoothstep(.2,.62,w.r),.95*w.g),.42*smoothstep(.15,.7,w.b)); }
/** O mapa tem um ponto a cada dezenas de quilômetros; daí para baixo, a forma vem do ruído, até o tamanho de um ponto da tela */
float frayed(float k,vec3 p,float foot){
  if(k<.004) return 0.; float c=cos(uCloudSpin),s=sin(uCloudSpin); vec3 q=vec3(c*p.x+s*p.y,c*p.y-s*p.x,p.z);
  float f=uW*.13, a=.5, n=0., t=0.; for(int i=0;i<7+uNil;i++){ float g=a*smoothstep(1.2,.3,foot*f); if(g<=0.) break; n+=g*(n3(q*f+float(i)*7.3)-.5); t+=g; f*=2.07; a*=.56; }
  float w=1.-.85*smoothstep(.02,.4,uAlt);   // do alto, o próprio mapa, como em planetFrag
  return uCloudFull>.5?clamp(k+n*.5*w,0.,1.):clamp(mix(k,(k-.06)*1.15,w)+n*1.7*w*smoothstep(0.,.3,k)*(1.-.35*k),0.,1.); }
float deckAt(vec3 p,float foot){ return frayed(deckMap(p,foot),p,foot); }
/** Nuvens altas: véus de gelo, puxados em fios pelo vento */
float cirrusAt(vec3 p,float foot){
  float k=textureLod(uT2,cloudUv(p),cloudLod(foot)).b; if(k<.004) return 0.; float c=cos(uCloudSpin),s=sin(uCloudSpin); vec3 q=vec3(c*p.x+s*p.y,c*p.y-s*p.x,p.z);
  float f=uW*.1, a=.5, n=0.; vec3 u=q*f; u+=(vec3(n3(u*.23),n3(u*.23+7.),n3(u*.23+19.))-.5)*1.5; for(int i=0;i<6+uNil;i++){ float g=a*smoothstep(1.2,.3,foot*f*2.); if(g<=0.) break; n+=g*(n3(vec3(u.xy*.45,u.z*1.8)+float(i)*5.1)-.5); u*=2.03; f*=2.03; a*=.62; }
  return clamp(k+n*1.15*(1.-.85*smoothstep(.02,.4,uAlt))*smoothstep(0.,.3,k),0.,1.); }
/** Distância até a casca de altura h, ou -1 */
float shellAt(vec3 o,vec3 d,float h,float t1){ float D=1.+uAlt, C=1.+h, b=dot(o,d), c0=(uAlt-h)*(D+C), q=b*b-c0, t; if(q<0.) return -1.; q=sqrt(q); if(c0<0.) t=b>0.?-c0/(b+q):q-b; else { if(b>=0.) return -1.; t=c0/(q-b); } return t>t1?-1.:t; }
/** Nuvens altas no caminho do raio. Vistas por cima e de perto, quem as desenha é glsl-clouds.js, porque ficam na frente das que têm volume */
vec4 cirrus(vec3 o,vec3 d,float t1,bool all,out float t){
  t=-1.; if(uHighH<=0.) return vec4(0.); t=shellAt(o,d,uHighH,t1); if(t<0.) return vec4(0.); bool under=uAlt<uHighH; float near=all||under?1.:1.-uVol*smoothstep(1.,.5,t*uR/uRng); if(near<=0.) return vec4(0.);
  vec3 p=normalize(o+d*t); float mu=max(abs(dot(p,d)),.01), k=cirrusAt(p,t/uPx/sqrt(mu)); if(k<=0.) return vec4(0.);
  float ndl=dot(p,uSun), m=max(0.,dot(d,uSun)); vec3 L=uSunCol*eclipse(p), c=uCloudCol*(L*sunTint(ndl)*pow(max(0.,ndl*.95+.05),.9)*(under?.72+.5*pow(m,6.)+1.6*pow(m,60.):1.)+L*skyGlow(ndl)*1.3+uAmb*.6);
  return vec4(c,min(.8,k*.55*(1.+.35*(1.-mu)))*smoothstep(.004,.05,mu)*near); }
/** Nuvem no caminho do raio: cor e opacidade; tq é a distância até ela */
vec4 deck(vec3 o,vec3 d,float t1,out float tq){
  tq=-1.; if(uCloudH<=0.) return vec4(0.); bool under=uAlt<uDeckH; tq=shellAt(o,d,uDeckH,t1); if(tq<0.) return vec4(0.);
  float near=1.-uVol*smoothstep(1.,.5,tq*uR/uRng); if(near<=0.){ tq=-1.; return vec4(0.); }   // aqui quem desenha são as nuvens com volume
  vec3 p=normalize(o+d*tq); float mu=max(abs(dot(p,d)),.01), foot=tq/uPx/sqrt(mu), k=deckAt(p,foot); if(k<=0.) return vec4(0.);
  float ndl=dot(p,uSun), k1=deckMap(normalize(p+uSun*uCloudH*2.5),foot*1.4), day=pow(max(0.,ndl*.92+.08),.9); vec3 L=uSunCol*eclipse(p), light=L*sunTint(ndl), sky=L*skyGlow(ndl), c; float al;
  if(uCloudFull>.5){ al=min(1.,k*3.); c=mix(uCloudDark,uCloudCol,smoothstep(.5,1.,k)); c*=under?(day*light*.42+sky*.4)*mix(.72,1.08,k):day*light+sky*.7; }
  else { float cs=clamp(1.+(k-k1)*1.4,.55,1.35), m=max(0.,dot(d,uSun)); al=(uHighH>0.?smoothstep(.02,.8,k)*.96:k)*mix(1.,.9,mu); c=uCloudCol*(under?light*max(0.,ndl*.9+.1)*(mix(1.02,.5,k*k)+pow(m,12.)*(1.-k)*1.2):max(0.,ndl)*light*1.05*cs); c+=uCloudCol*sky*1.2; }
  return vec4(c+uCloudCol*uAmb*.6,al*smoothstep(.006,.03,mu)*near); }
/** Junta tudo o que há entre a nave e t1: ar, nuvens e, ao cruzá-las, neblina. back: cor do fundo; pass: quanto dele passa */
vec3 veil(vec3 o,vec3 d,float t0,float t1,int N,vec3 back,out vec3 pass){
  vec3 T,Sq,Tq; float tq,th; vec4 k=deck(o,d,t1,tq), h=cirrus(o,d,t1,false,th); bool top=uAlt>uHighH; if(h.a>0.&&!top) back=mix(back,h.rgb,h.a); vec3 S=airTo(o,d,t0,t1,k.a>0.?tq:-1.,uCloudFull>.5&&uCloudH>0.?1.+uCloudH:0.,N,T,Sq,Tq), c=S+T*back; pass=T;
  if(k.a>0.){ c=mix(Sq+Tq*k.a*k.rgb+(1.-k.a)*(S-Sq+T*back),S+T*mix(back,k.rgb,k.a),smoothstep(.04,.4,uAlt)); pass*=1.-k.a; }   // do alto, como em planetFrag: as nuvens sob o ar todo
  if(h.a>0.){ if(top) c=mix(mix(c,h.rgb,h.a),S+T*mix(mix(back,k.rgb,k.a),h.rgb,h.a),smoothstep(.04,.4,uAlt)); pass*=1.-h.a; }
  if(uCloudH>0.&&uVol<1.){ float w=(uAlt-uDeckH)*uR/(uCloudFull>.5?900.:260.); if(abs(w)<2.5){ vec3 p=normalize(o); float ndl=dot(p,uSun), f=exp(-w*w)*smoothstep(.1,.6,deckAt(p,200./uR))*(1.-exp(-t1*uR/220.))*(1.-uVol);
    c=mix(c,uCloudCol*uSunCol*(sunTint(ndl)*max(0.,ndl*.92+.08)*mix(.45,.8,smoothstep(-1.,1.,w))+skyGlow(ndl)),f); pass*=1.-f; } }
  vec3 ps; c=mist(c,dot(normalize(o),d),t1*uR,ps); pass*=ps; return c; }
`;
