// Nuvens com volume e o tempo em volta da nave. A conta de cada ponto está em glsl-clouds.js; aqui ficam os alvos, a ordem dos passes e
// o que o processador precisa saber: chuva, neblina e raios no lugar da nave.
import * as THREE from 'three';
import { readLater } from './gpu.js';
import { FULL, GAS, layerOf, weatherOf } from '../planet/weather.js';
import { cloudFrag, noiseFrag, passVert, probeFrag, resolveFrag, weatherFrag } from './glsl-clouds.js';

const val = (value) => ({ value }), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fract = (x) => x - Math.floor(x);
const SIDE = 128, SKY = 512, EYES = 17; // ruído, mapa do tempo e leitura dele, em pontos
export const SKY_V = ['uSkyE', 'uSkyF', 'uFogC'], SKY_F = ['uVol', 'uRng', 'uFogK', 'uFogH'];

export class Clouds {
  /** @param u uniforms do chão, que as nuvens leem */
  constructor(renderer, u) {
    this.renderer = renderer; this.u = u; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const pass = (fragmentShader, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: passVert, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more }), from = (...names) => Object.fromEntries(names.flat().map((k) => [k, u[k]])), f = () => val(0), v = () => val(new THREE.Vector3());
    const air = ['uRay', 'uHaze', 'uMie', 'uH', 'uTop', 'uDust', 'uCloudH', 'uDeckH', 'uHighH', 'uT2', 'uCloudFull', 'uCloudSpin', 'uCloudCol', 'uCloudDark', 'uAlt', 'uGain', 'uT0', 'uW', 'uR', 'uCam', 'uSun', 'uSunCol', 'uSunSize', 'uPx', 'uAmb', 'uOcc', 'uSky', ...SKY_V, ...SKY_F];
    this.noiseMat = pass(noiseFrag, { uZ: f() }); this.sky = pass(weatherFrag, { ...from(air), uSky: val(null), uKind: f(), uShare: f(), uDrift: f() });
    this.march = pass(cloudFrag, { ...from(air, 'uFlat', 'uToBody', 'uFar'), uTan: val(new THREE.Vector2()), uDepth: val(null), uNoise: u.uNoise, uNA: v(), uNB: v(), uNC: v(), uLA: val(1), uBase: f(), uTopM: val(1), uSig: f(), uJit: f(), uAltM: f(), uKind: this.sky.uniforms.uKind, uShafts: f(), uSteps: val(48), uBolt: val(new THREE.Vector4()), uBoltCol: val(new THREE.Vector3(5, 6, 9)) }, { glslVersion: THREE.GLSL3 });
    this.mix = pass(resolveFrag, { uNow: val(null), uNowD: val(null), uOld: val(null), uToBody: u.uToBody, uWas: val(new THREE.Matrix3()), uTan: this.march.uniforms.uTan, uWasTan: val(new THREE.Vector2(1, 1)), uMove: v(), uFlat: u.uFlat, uKeep: f() }); this.look = pass(probeFrag, { uSky: val(null) });
    this.quality = 1; this.steps = 1; this.body = null; this.on = false; this.here = { cloud: 0, rain: 0 }; this.cells = []; this.tick = 0; this.lag = 0;
  }
  run(mat, target, layer = 0) { const R = this.renderer, old = R.getRenderTarget(), auto = R.autoClear; this.quad.material = mat; R.autoClear = false; R.setRenderTarget(target, layer); R.render(this.scene, this.cam); R.setRenderTarget(old); R.autoClear = auto; }
  /** Ruído em 3D, desenhado uma única vez. */
  prepare() {
    if (this.noise) return; const t = this.noise = new THREE.WebGL3DRenderTarget(SIDE, SIDE, SIDE, { depthBuffer: false }); Object.assign(t.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    for (let i = 0; i < SIDE; i++) { this.noiseMat.uniforms.uZ.value = (i + 0.5) / SIDE; this.run(this.noiseMat, t, i); } this.u.uNoise.value = t.texture;
    this.map = new THREE.WebGLRenderTarget(SKY, SKY, { depthBuffer: false }); this.eyes = new THREE.WebGLRenderTarget(EYES, EYES, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.buf = new Uint8Array(EYES * EYES * 4); this.u.uSky.value = this.map.texture;
  }
  /** O WebGL caiu: ruído, mapa do tempo e nuvens do quadro anterior serão refeitos. */
  revive() { for (const t of [this.noise, this.map, this.eyes, this.now, ...(this.past ?? [])]) t?.dispose(); this.noise = this.now = this.past = null; this.asked = false; this.fresh = true; this.turn = (this.turn ?? 0) + 1; }
  size(w, h) {
    const k = this.quality < 0.7 ? 0.35 : 0.5, W = Math.max(1, Math.ceil(w * k)), H = Math.max(1, Math.ceil(h * k)); if (this.now?.width === W && this.now.height === H) return;
    this.now?.dispose(); this.past?.forEach((t) => t.dispose()); const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.now = new THREE.WebGLRenderTarget(W, H, { ...o, count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.past = [0, 1].map(() => new THREE.WebGLRenderTarget(W, H, o)); this.fresh = true;
  }

  /**
   * O tempo em volta da nave. Vem antes do chão, que usa a sombra das nuvens.
   * @param eye posição da nave no referencial do corpo, em metros, já sem o achatamento @param alt altura dela sobre o raio médio
   */
  weather(b, eye, alt, dt) {
    const l = layerOf(b), w = weatherOf(b), { u } = this, R = u.uR.value; if (this.body !== b) { this.body = b; this.E = null; this.drift = 0; this.here = { cloud: 0, rain: 0 }; this.cells = []; this.turn = (this.turn ?? 0) + 1; this.fresh = true; }
    this.layer = l; this.on = false; u.uVol.value = 0; if (!l && !w) return; this.prepare(); this.drift += dt / 2400;
    const r = Math.hypot(...eye), c = eye.map((x) => x / r); let e = this.E ?? (Math.abs(c[2]) < 0.9 ? [-c[1], c[0], 0] : [1, 0, 0]); const k = e[0] * c[0] + e[1] * c[1] + e[2] * c[2]; e = e.map((x, i) => x - k * c[i]); const m = Math.hypot(...e); e = this.E = e.map((x) => x / m); // os eixos do mapa acompanham a nave sem saltar, mesmo sobre os polos
    const f = this.F = [c[1] * e[2] - c[2] * e[1], c[2] * e[0] - c[0] * e[2], c[0] * e[1] - c[1] * e[0]]; this.up = c; u.uSkyE.value.set(...e); u.uSkyF.value.set(...f); const range = u.uRng.value = l?.range ?? 6e4, s = this.sky.uniforms; s.uKind.value = l?.kind ?? 0; s.uShare.value = w?.share ?? 0; s.uDrift.value = this.drift;
    if (l) { u.uVol.value = this.steps > 0 ? smooth(range * 0.9, range * 0.35, alt - l.top) : 0; this.on = u.uVol.value > 0; } if (!this.on && !(w && alt < 6e4)) return;
    this.run(this.sky, this.map); this.read(dt);
  }
  /** Lê o tempo do lugar sem parar a placa: o resultado chega alguns quadros depois. */
  read(dt) {
    if ((this.lag -= dt) > 0 || this.asked) return; this.lag = 0.3; this.asked = true; this.look.uniforms.uSky.value = this.map.texture; this.run(this.look, this.eyes); const { turn } = this;
    const r = this.renderer, gl = r.getContext(), old = r.getRenderTarget(); r.setRenderTarget(this.eyes); const seen = readLater(gl, EYES, EYES, gl.UNSIGNED_BYTE, this.buf); r.setRenderTarget(old);
    seen.then(() => { this.asked = false; if (turn !== this.turn) return; const at = (i) => ({ cloud: this.buf[i * 4] / 255, rain: this.buf[i * 4 + 1] / 255 }); this.here = at((EYES * EYES) >> 1);
      this.cells = Array.from({ length: EYES * EYES }, (_, i) => ({ ...at(i), x: (i % EYES - 8) / 8, y: (Math.floor(i / EYES) - 8) / 8 })).filter((q) => q.rain > 0.45 && Math.hypot(q.x, q.y) < 0.98); }, () => { this.asked = false; });
  }
  /** Ponto do corpo, em raios, de uma célula do mapa do tempo. */
  place({ x, y }) { const s1 = Math.min(1.1, Math.hypot(x, y)), k = s1 ? 0.25 / (1.25 - s1) * this.u.uRng.value / this.u.uR.value : 0, a = x * k, b = y * k, c = Math.sqrt(Math.max(0, 1 - a * a - b * b)); return this.up.map((q, i) => q * c + this.E[i] * a + this.F[i] * b); }

  /** Desenha as nuvens deste quadro, depois do chão. @param tan metade da tela, em tangentes @param depth profundidade do chão @returns texturas para a cobertura, ou null */
  draw(eye, alt, tan, w, h, depth, bolt) {
    if (!this.on) { this.fresh = true; return null; } this.size(w, h); const { u, layer: l } = this, m = this.march.uniforms, a = u.uCloudSpin.value, c = Math.cos(a), s = Math.sin(a), q = [c * eye[0] + s * eye[1], c * eye[1] - s * eye[0], eye[2]], rise = this.drift * 2400 * 1.2;
    m.uTan.value.set(...tan); m.uDepth.value = depth; m.uLA.value = l.tile; for (const [k, T, up] of [['uNA', l.tile, 0], ['uNB', l.tile / 7, rise], ['uNC', l.tile / 43, rise * 1.6]]) m[k].value.set(...q.map((x, i) => fract((x - this.up[i] * up) / T))); // a parte inteira sai aqui, com precisão dupla
    m.uBase.value = l.base; m.uTopM.value = l.top; m.uSig.value = l.sigma; m.uAltM.value = alt; m.uJit.value = fract(this.tick++ * 0.618034); m.uSteps.value = Math.round(clamp((l.kind === FULL ? 30 : 44) * this.steps, 14, 96)); m.uShafts.value = ['water', 'methane'].includes(weatherOf(this.body)?.fall) ? 1.1e-4 : 0;
    if (bolt) { const p = bolt.at.map((x, i) => x - eye[i]); m.uBolt.value.set(c * p[0] + s * p[1], c * p[1] - s * p[0], p[2], bolt.power); } else m.uBolt.value.w = 0; this.run(this.march, this.now);
    const n = this.mix.uniforms, [old, next] = this.past; n.uNow.value = this.now.textures[0]; n.uNowD.value = this.now.textures[1]; n.uOld.value = old.texture; n.uKeep.value = this.fresh ? 0 : 0.88; if (this.was) n.uMove.value.set(...eye.map((x, i) => x - this.was[i])); this.run(this.mix, next); this.past.reverse();
    n.uWas.value.copy(u.uToBody.value); n.uWasTan.value.copy(m.uTan.value); this.was = eye; this.fresh = false; return [next.texture, this.now.textures[1]];
  }
  get gas() { return this.layer?.kind === GAS; }
}
