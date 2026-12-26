// O que cai do céu perto da nave (chuva, neve, poeira, cinzas) e os raios. O lugar das tempestades vem do mapa do tempo (clouds.js).
import * as THREE from 'three';
import { fallSpeed, FULL, GAS, snowAt, weatherOf } from '../planet/weather.js';
import { toSpace } from '../planet/spin.js';
import { AIR } from './glsl-air.js';
import { LIGHT, NOISE } from './glsl-planet.js';

const val = (value) => ({ value }), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fract = (x) => x - Math.floor(x);
const DROPS = 16000, BOXES = [14, 32, 80]; // gotas; lado, em metros, dos três cubos em volta da nave onde elas se repetem
const FORM = { water: 0, methane: 0, acid: 0, dust: 2, ash: 3 }, HAZE = { water: [1.7e-4, 1500], methane: [1.7e-4, 2500], acid: [2e-4, 9000], dust: [1.9e-3, 2200], ash: [7e-4, 2500] }; // névoa que cada coisa faz: opacidade por metro e altura

const dropVert = /* glsl */`${NOISE}${LIGHT}${AIR}
attribute vec2 aEnd; attribute vec4 iRnd; uniform mat3 uToBody; uniform vec3 uShift[3],uFall; uniform float uAmount,uSnow,uForm,uClock,uGain; varying vec2 vQ; varying vec4 vC; varying float vW;
void main(){
  int i=int(iRnd.w*3.); float box=i==0?${BOXES[0]}.:i==1?${BOXES[1]}.:${BOXES[2]}., keep=fract(iRnd.w*3.), pick=fract(iRnd.w*97.3); vec3 r=(fract(iRnd.xyz+uShift[i])-.5)*box; bool flake=uForm>2.5||uForm<.5&&pick<uSnow;
  if(flake) r+=vec3(sin(uClock*1.1+iRnd.x*40.),sin(uClock*.9+iRnd.y*40.),cos(uClock*1.3+iRnd.z*40.))*.35;
  float sp=length(uFall); vec3 tail=flake?vec3(0.):uFall/max(sp,1e-3)*min(sp*(uForm>1.5?.02:.028),uForm>1.5?.9:1.5); vec3 a=transpose(uToBody)*r, t=transpose(uToBody)*tail; vec3 p=a+t*(aEnd.y-.5);
  float d=max(length(a),.3), w=max(flake?.012+.012*pick:uForm>1.5?.02:.005,d*1.1/uPx), thin=(flake?.018:uForm>1.5?.02:.006)/w; vec2 side=flake?vec2(1.,0.):normalize(vec2(-t.y,t.x)+1e-5); if(flake) p.xy+=(aEnd-vec2(0.,.5))*vec2(1.,2.)*w; else p.xy+=side*aEnd.x*w;
  vQ=vec2(aEnd.x,aEnd.y*2.-1.); vW=-p.z; float nl=dot(normalize(uCam),uSun); vec3 L=uSunCol*(sunTint(nl)*max(0.,nl*.9+.1)*.55+skyGlow(nl)*1.6)+uAmb;
  vec3 col=uForm<.5?vec3(.86,.9,.95):uForm<2.5?vec3(.85,.6,.4):vec3(.16,.15,.15); if(uForm>2.5&&pick>.93) L+=vec3(9.,2.4,.4);   // brasas
  float al=min(1.,thin*(flake?1.6:1.1))*smoothstep(box*.5,box*.36,d)*smoothstep(.3,1.2,d)*(flake?.9:uForm>1.5?.26:.5); if(keep>uAmount) al=0.; vC=vec4(col*L*uGain,al); gl_Position=al>0.&&p.z<-.12?projectionMatrix*vec4(p,1.):vec4(0.,0.,2.,1.);
}`;
const dropFrag = /* glsl */`varying vec2 vQ; varying vec4 vC; varying float vW; uniform sampler2D uDepth; uniform float uFar,uForm;
void main(){ float dep=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r; if(dep<1.&&exp2(dep*uFar)-1.<vW) discard; float a=vC.a*exp(-dot(vQ,vQ)*1.8); gl_FragColor=vec4(vC.rgb*a,a); }`;
const boltVert = /* glsl */`attribute vec3 aTo; attribute vec2 aSide; uniform float uFar,uPx; varying float vS;
void main(){ vec4 a=modelViewMatrix*vec4(position,1.), b=modelViewMatrix*vec4(aTo,1.); vec2 n=normalize(vec2(-(b.y-a.y),b.x-a.x)+1e-6)*(aSide.y<0.?-1.:1.); float w=max(5.*abs(aSide.y),-a.z*1.5*abs(aSide.y)/uPx); a.xy+=n*aSide.x*w; vS=aSide.x; gl_Position=projectionMatrix*a; gl_Position.z=(2.*log2(max(1e-6,1.+gl_Position.w))/uFar-1.)*gl_Position.w; }`;
const boltFrag = /* glsl */`uniform float uPower; varying float vS; void main(){ gl_FragColor=vec4(vec3(5.,6.5,11.)*uPower*exp(-vS*vS*2.5),0.); }`;

export class Storm {
  /** @param u uniforms do chão */
  constructor(u) {
    this.u = u; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(new Float32Array([-1, 0, 1, 0, 1, 1, -1, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('iRnd', new THREE.InstancedBufferAttribute(Float32Array.from({ length: DROPS * 4 }, () => Math.random()), 4)); g.instanceCount = DROPS; const from = (l) => Object.fromEntries(l.map((k) => [k, u[k]]));
    this.drops = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: dropVert, fragmentShader: dropFrag, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...from(['uToBody', 'uCam', 'uSun', 'uSunCol', 'uSunSize', 'uPx', 'uAmb', 'uOcc', 'uRay', 'uHaze', 'uMie', 'uH', 'uTop', 'uDust', 'uGain', 'uFar', 'uClock']), uShift: val(BOXES.map(() => new THREE.Vector3())), uFall: val(new THREE.Vector3()), uAmount: val(0), uSnow: val(0), uForm: val(0), uDepth: val(null) } })); this.drops.frustumCulled = false; this.drops.visible = false;
    this.bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ vertexShader: boltVert, fragmentShader: boltFrag, depthWrite: false, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uFar: u.uFar, uPx: u.uPx, uPower: val(0) } })); this.bolt.frustumCulled = false; this.bolt.matrixAutoUpdate = this.bolt.matrixWorldAutoUpdate = false; this.shape([0, 0, 1], 1, false);
    this.reset();
  }
  reset() { this.rain = 0; this.fell = [0, 0, 0]; this.hit = null; this.wait = 4; this.now = null; this.drops.visible = false; this.u.uFogK.value = 0; this.u.uFlash.value = 0; this.u.uSoak.value = 0; }
  /** Traçado de um raio: um tronco quebrado de cima a baixo e alguns galhos. */
  shape(up, high, down) {
    const P = [], T = [], S = [], I = [], side = Math.abs(up[2]) < 0.9 ? [-up[1], up[0], 0] : [1, 0, 0], l = Math.hypot(...side), e = side.map((x) => x / l), f = [up[1] * e[2] - up[2] * e[1], up[2] * e[0] - up[0] * e[2], up[0] * e[1] - up[1] * e[0]], at = (x, y, z) => up.map((q, i) => q * z + e[i] * x + f[i] * y);
    const seg = (a, b, w) => { const n = P.length / 3; for (const [p, q, x, y] of [[a, b, -1, w], [a, b, 1, w], [b, a, 1, -w], [b, a, -1, -w]]) { P.push(...p); T.push(...q); S.push(x, y); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const walk = (x, y, z, end, w, forks) => { const N = Math.max(3, Math.round(Math.abs(z - end) / high * 34)), dz = (end - z) / N, lean = (Math.random() - 0.5) * 0.5, turn = (Math.random() - 0.5) * 0.5; for (let i = 0; i < N; i++) { const X = x + (Math.random() - 0.5 + lean) * -dz * 1.3, Y = y + (Math.random() - 0.5 + turn) * -dz * 1.3, Z = z + dz; seg(at(x, y, z), at(X, Y, Z), w); [x, y, z] = [X, Y, Z]; if (forks && Math.random() < 0.13) walk(x, y, z, z + dz * (4 + Math.random() * 8), w * 0.45, 0); } return [x, y]; };
    walk(0, 0, high, down ? 0 : high * 0.6, 1, 1); const g = this.bolt.geometry; g.dispose(); this.bolt.geometry = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['aTo', T, 3], ['aSide', S, 2]]) this.bolt.geometry.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); this.bolt.geometry.setIndex(I);
  }

  /**
   * @param clouds tempo em volta da nave @param floor(up) altura do chão naquela direção, em metros, ou null
   * @param speed velocidade da nave no referencial do corpo, em m/s @param gap metros até o chão
   */
  step(b, { clouds, eye, alt, gap, speed, tint, floor, dt, clock }) {
    const w = weatherOf(b), { u, drops: { material: { uniforms: m } } } = this, l = clouds.layer; if (this.body !== b) { this.body = b; this.reset(); this.haze = null; } this.drops.visible = false; if (!w) { this.now = null; return null; }
    this.rain += (clouds.here.rain - this.rain) * (1 - Math.exp(-dt * 0.7)); const up = clouds.up, R = u.uR.value, thick = l ? l.top - l.base : 1;
    // Quanto chega aqui: a chuva ácida de Vênus evapora no caminho, e a poeira fica junto do chão
    const kind = w.fall, reach = !kind || !up ? 0 : kind === 'dust' ? smooth(9000, 2500, gap) : (l ? smooth(l.base + thick * 0.5, l.base, alt) : 0) * (kind === 'acid' ? smooth(l.base * 0.5, l.base * 0.8, alt) : 1), amount = this.rain * reach, snow = kind === 'water' ? snowAt(b, up[2], Math.max(0, alt)) : 0;
    const [K, H] = HAZE[kind] ?? [0, 1]; u.uFogK.value = K * (1 + 4 * snow) * amount; u.uFogH.value = H; if (kind === 'dust') u.uFogC.value.copy(tint); else if (kind === 'ash') u.uFogC.value.set(0.2, 0.17, 0.16); else u.uFogC.value.setScalar(0.62 + 0.3 * snow); u.uSoak.value = ['water', 'methane'].includes(kind) ? 1 - snow : 0;
    this.now = amount > 0.12 ? { kind, snow, amount } : null; const fast = Math.hypot(...speed);
    if (amount > 0.02 && fast < 500) { // as gotas andam com o próprio passo, somado quadro a quadro: mudar de direção não as faz saltar
      const v = fallSpeed(b, kind, snow), wind = w.wind * (0.35 + 0.65 * this.rain) * (kind === 'dust' ? 1 : 0.45), east = Math.hypot(up[0], up[1]) > 1e-3 ? [-up[1], up[0], 0] : [1, 0, 0], el = Math.hypot(...east), gust = 1 + 0.25 * Math.sin(clock * 0.7) * Math.sin(clock * 0.23), V = up.map((x, i) => -x * v + east[i] / el * wind * gust); this.fell = this.fell.map((x, i) => x + V[i] * dt);
      BOXES.forEach((box, k) => m.uShift.value[k].set(...this.fell.map((x, i) => fract((x - eye[i]) / box)))); m.uFall.value.set(...V.map((x, i) => x - speed[i])); m.uAmount.value = clamp(amount * 1.1) * smooth(500, 120, fast); m.uSnow.value = snow; m.uForm.value = FORM[kind]; this.drops.visible = true;
    }
    return this.strike(b, w, l, { clouds, eye, floor, dt, R, thick });
  }
  /** Sorteia e anima os raios. @returns { at: lugar em metros, power } ou null */
  strike(b, w, l, { clouds, eye, floor, dt, R, thick }) {
    const { u } = this; if (this.hit) { const h = this.hit, t = h.t += dt; h.power = t > h.last ? 0 : h.beats.reduce((s, [at, k]) => s + (t < at ? 0 : k * Math.exp(-(t - at) * 16)), 0); if (t > h.last) this.hit = null; }
    else if (w.bolts && l && clouds.cells.length && (this.wait -= dt) < 0) {
      this.wait = -Math.log(1 - Math.random()) * 60 / (w.bolts * Math.min(1, 0.3 + clouds.cells.length / 24)); const c = clouds.cells.map((q) => [q, q.rain / (0.25 + Math.hypot(q.x, q.y))]); let k = Math.random() * c.reduce((s, q) => s + q[1], 0); const cell = (c.find((q) => (k -= q[1]) <= 0) ?? c[0])[0], jit = () => (Math.random() - 0.5) * 0.1;
      const dir = clouds.place({ x: cell.x + jit(), y: cell.y + jit() }), land = l.kind === GAS || (l.kind === FULL && l.base > 15e3) || Math.random() < 0.45 ? null : floor(dir), high = l.base + thick * (0.1 + 0.2 * Math.random()), low = land ?? high; this.hit = { t: 0, beats: Array.from({ length: 2 + Math.floor(Math.random() * 3) }, (_, i) => [i * (0.06 + Math.random() * 0.09), i ? 0.4 + Math.random() * 0.6 : 1]), last: 0.75, power: 0, down: land != null, dir, at: dir.map((x) => x * (R + high)), foot: dir.map((x) => x * (R + low)) }; if (land != null) this.shape(dir, high - low, true);
    }
    const h = this.hit, d = h ? Math.hypot(...h.at.map((x, i) => x - eye[i])) : 0; u.uFlash.value = h ? h.power : 0; if (h) u.uFlashAt.value.set(...h.at); return h && { ...h, d };
  }
  /** O traço do raio, para a cena do chão. */
  line(hit, eye, world, axes, flat) { if (!hit?.down || hit.power < 0.02) return null; const o = hit.foot.map((x, i) => (x - eye[i]) * (i === 2 ? 1 - flat : 1)); this.bolt.matrixWorld.copy(world).setPosition(...toSpace(axes, o)); this.bolt.material.uniforms.uPower.value = hit.power; this.bolt.renderOrder = 1e6; return this.bolt; }
  /** Nome do tempo no lugar da nave, para a interface. */
  get words() { const n = this.now; if (!n) return ''; const hard = n.amount > 0.6; return n.kind === 'dust' ? (hard ? 'tempestade de poeira' : 'poeira no vento') : n.kind === 'ash' ? 'chuva de cinzas' : n.kind === 'acid' ? 'chuva ácida' : n.kind === 'methane' ? 'chuva de metano' : n.snow > 0.6 ? (hard ? 'nevasca' : 'neve') : n.snow > 0.3 ? 'chuva com neve' : hard ? 'chuva forte' : 'chuva'; }
}
