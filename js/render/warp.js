// Efeito de alta velocidade: os próprios pontos do céu viram riscos ao longo do movimento da nave, e a imagem se estica nas bordas.
// A intensidade não depende da velocidade em si, mas de quantos vizinhos a nave cruza por segundo: 100 anos-luz por segundo é
// muito entre estrelas e nada entre galáxias.
import * as THREE from 'three';
import { bakeVert } from './glsl.js';

const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const val = (value) => ({ value });

const TRAIL = /* glsl */`
attribute vec3 iPos; uniform vec3 uTrail; uniform vec2 uScreen; uniform float uWarp; varying float vT; varying vec3 vRisk;
void trail(vec3 rel,float size){                                         // rel: vetor nave->ponto; uTrail: quanto a nave andou, na mesma unidade
  gl_Position=vec4(2.,2.,2.,1.); vRisk=vec3(0.); vT=0.;
  float d=max(length(rel),1e-12), L=length(uTrail); if(size<=0.||L<=0.) return;
  vec3 back=uTrail*min(1.,.8*d/L);
  vec3 a=mat3(viewMatrix)*(rel/d), b=mat3(viewMatrix)*((rel+back)/d); const float n=.03;   // a: agora; b: há instantes, mais perto do ponto de fuga
  if(a.z>-n&&b.z>-n) return;
  if(a.z>-n) a=mix(b,a,(-n-b.z)/(a.z-b.z)); else if(b.z>-n) b=mix(a,b,(-n-a.z)/(b.z-a.z));
  vec4 p=projectionMatrix*vec4(a,1.), q=projectionMatrix*vec4(b,1.); vec2 s=p.xy/p.w, t=q.xy/q.w, v=(t-s)*uScreen*.5; float len=length(v);
  if(len<1.5) return;
  vec2 side=vec2(-v.y,v.x)/len; float w=clamp(size*.3,1.,3.);
  gl_Position=vec4(mix(s,t,position.x)+side*position.y*w*mix(1.,.4,position.x)*2./uScreen,0.,1.); vT=position.x;
  vRisk=vC*uWarp*smoothstep(1.5,9.,len)*1.9/(1.+len*.003); }
`;
/** Usa o shader de um conjunto de pontos (mesma cor, brilho e tamanho) para desenhar riscos no lugar deles. */
export function trailVert(source) {
  const body = source.replace(/gl_Position=[^;]*;\s*gl_Position\.z=0\.;/, '').replace(/gl_PointSize=([^;]*);/, 'trail(rel,$1);').replace(/\bposition\b/g, 'iPos');
  if (!body.includes('trail(rel,') || body.includes('gl_Position')) throw new Error('shader de pontos em formato inesperado');
  return body.replace('void main(){', `${TRAIL}void main(){`);
}
const trailFrag = /* glsl */`varying float vT; varying vec3 vRisk; void main(){ float k=1.-vT; gl_FragColor=vec4(min(vRisk,vec3(40.))*k*k*smoothstep(0.,.04,vT),1.); }`;

/** Riscos de um THREE.Points. Compartilha as posições e cores dele; só envia dados à placa enquanto o efeito está ativo. */
class Trails {
  /** @param cap quantos riscos no máximo: os primeiros da lista são os mais brilhantes ou próximos @param gain brilho */
  constructor(points, scene, cap, gain) {
    this.cap = cap; this.gain = gain; this.points = points; this.mat = new THREE.ShaderMaterial({ vertexShader: trailVert(points.material.vertexShader), fragmentShader: trailFrag, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...points.material.uniforms, uTrail: val(new THREE.Vector3()), uScreen: val(new THREE.Vector2(1, 1)), uWarp: val(0) } });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = points.renderOrder; scene.add(this.mesh);
  }
  bind() { // refeito quando os pontos trocam de geometria
    this.source = this.points.geometry; this.mesh.geometry.dispose(); const g = this.mesh.geometry = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.pairs = Object.entries(this.source.attributes).map(([name, a]) => { const b = new THREE.InstancedBufferAttribute(a.array, a.itemSize); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name === 'position' ? 'iPos' : name, b); return [a, b, a.version]; });
  }
  update(on, dx, dy, dz, w, h, warp) {
    const { points, mesh, mat } = this; mesh.visible = on && points.visible; if (!mesh.visible) return;
    if (this.source !== points.geometry) this.bind();
    const g = points.geometry, count = Math.min(this.cap, g.drawRange.count, g.attributes.position?.count ?? 0); mesh.geometry.instanceCount = count; if (!count) { mesh.visible = false; return; }
    for (const p of this.pairs) if (p[2] !== p[0].version) { p[2] = p[0].version; p[1].clearUpdateRanges(); p[1].addUpdateRange(0, count * p[1].itemSize); p[1].needsUpdate = true; }
    mat.uniforms.uTrail.value.set(dx, dy, dz); mat.uniforms.uScreen.value.set(w, h); mat.uniforms.uWarp.value = warp * this.gain;
  }
}

/** Passe final: estica a imagem ao longo do fluxo, para que nebulosas e galáxias próximas também pareçam passar voando. */
export const STRETCH = {
  uniforms: { tDiffuse: val(null), uDir: val(new THREE.Vector3(0, 0, -1)), uTan: val(new THREE.Vector2(1, 1)), uWarp: val(0) }, vertexShader: bakeVert.replace('vec4(position.xy,0.,1.)', 'projectionMatrix*modelViewMatrix*vec4(position,1.)'),
  fragmentShader: /* glsl */`
uniform sampler2D tDiffuse; uniform vec3 uDir; uniform vec2 uTan; uniform float uWarp; varying vec2 vUv;
void main(){
  vec2 s=(vUv*2.-1.)*uTan, flow=uDir.xy+s*uDir.z; float m=length(flow), edge=smoothstep(.12,1.1,m);
  vec2 to=flow/max(m,1e-4)*edge*uWarp*.085/uTan;                         // rumo ao ponto de fuga: de onde a luz deste pixel veio
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 c=vec3(0.); float k=0.;
  for(float i=0.;i<16.;i++){ float t=(i+.25+.5*j)/16., w=1.-.75*t; vec2 p=vUv+to*t; c+=w*vec3(texture2D(tDiffuse,p+to*.05).r,texture2D(tDiffuse,p).g,texture2D(tDiffuse,p-to*.05).b); k+=w; }
  vec3 raw=texture2D(tDiffuse,vUv).rgb;
  gl_FragColor=vec4(max(c/k,raw*mix(1.,.72,uWarp*edge)),1.); }`,
};

export class Warp {
  constructor(engine) {
    this.engine = engine; this.level = 0; this.dir = new THREE.Vector3(); this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.field = engine.field.levels.map((l) => new Trails(l.points, engine.scene, 16000, 0.85)); this.stars = new Trails(engine.stars.points, engine.scene, 15000, 0.5); this.clouds = new Trails(engine.nebulae.points, engine.scene, 40000, 0.45);
  }

  /** Vizinhos cruzados por segundo -> 0 (normal) a 1 (efeito pleno). */
  static strength(perSecond) { return step(0.35, 1.9, Math.log10(Math.max(perSecond, 1e-9))); }

  /** @param motion velocidade da nave, vetor em anos-luz por segundo @param inside 0..1: quanto a nave está dentro de uma galáxia */
  measure(motion, dt, inside) {
    const v = motion.length(), { stars, field } = this.engine, gap = inside > 0.5 && stars.eye ? Math.max(stars.scale, 1e-6) : field.levels[0].size * 0.2; // cada célula tem várias galáxias
    const goal = this.calm.matches ? 0 : Warp.strength(v / gap); // quem pede menos movimento no sistema não vê o efeito
    this.level += (goal - this.level) * (1 - Math.exp(-dt * (goal > this.level ? 3.2 : 5))); if (this.level < 0.004 && !goal) this.level = 0;
    if (v > 0) this.dir.copy(motion).divideScalar(v);
    this.time = 0.09 + 0.2 * this.level; return this.level;
  }

  draw(motion, cam, w, h) {
    const on = this.level > 0.01, t = this.time, L = this.level, W = w, H = h, { field, pass } = this.engine;
    field.levels.forEach((l, i) => this.field[i].update(on, motion.x * t / l.size, motion.y * t / l.size, motion.z * t / l.size, W, H, L));
    this.stars.update(on, motion.x * t, motion.y * t, motion.z * t, W, H, L); this.clouds.update(on, motion.x * t, motion.y * t, motion.z * t, W, H, L);
    pass.enabled = on; if (!on) return;
    const y = Math.tan(cam.fov * Math.PI / 360); pass.uniforms.uWarp.value = L; pass.uniforms.uTan.value.set(y * cam.aspect, y); pass.uniforms.uDir.value.copy(this.dir).applyQuaternion(cam.quaternion.clone().invert());
  }
}
