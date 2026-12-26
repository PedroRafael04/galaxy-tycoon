// O chão visto de perto: escolhe os blocos conforme a distância, pede os que faltam aos processos paralelos e os desenha em um passe
// próprio, com profundidade e em metros. O resultado cobre a esfera do planeta, na vez dela na ordem de pintura.
import * as THREE from 'three';
import { groundSpec, landable, LY_M, makeGround } from '../planet/ground.js';
import { GRID, deepest, faceOf, hitGrid, indices, sideOf } from '../planet/chunk.js';
import { axesOf, toBody, toSpace } from '../planet/spin.js';
import { rockUp } from '../planet/rock.js';
import { hoverOf, layerOf, weatherOf } from '../planet/weather.js';
import { MOST, swell, wavesAt } from '../planet/waves.js';
import { Clouds, SKY_F, SKY_V } from './clouds.js';
import { Storm } from './storm.js';
import { Scatter } from './scatter.js';
import { propsOf } from './models.js';
import { PILOT, SWEEP, sweep } from '../flight/hull.js';
import { AFLOAT } from '../flight/throttle.js';
import { STRIDE, stoneTop } from '../planet/stones.js';
import { coverFrag, coverVert, rockGroundFrag, rockGroundVert, terrainFrag, terrainVert } from './glsl-terrain.js';

const val = (value) => ({ value }), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const NEAR = 1.3, SHOW = [0.85, 0.5], RINGED = [0.16, 0.08], ROCKY = [1.1, 0.8], GASSY = [0.3, 0.16]; // altitudes, em raios: onde os blocos começam a ser feitos e onde a malha aparece
const REACH = 3;        // um bloco se divide quando a nave está a menos disto, em lados dele
const SHARED = ['uSeed', 'uAx', 'uP0', 'uP1', 'uP2', 'uP3', 'uP4', 'uRough', 'uCrater', 'uBoulder', 'uBilobe', 'uRavioli', 'uTopShape', 'uBend', 'uSpec', 'uMark', 'uMarkC', 'uMarks', 'uSun', 'uSunCol', 'uSunSize', 'uAmb', 'uOcc']; // o chão de uma rocha usa os números do material dela
const AIR_V = ['uRay', 'uHaze', 'uCloudCol', 'uCloudDark'], AIR_F = ['uMie', 'uH', 'uTop', 'uDust', 'uCloudH', 'uDeckH', 'uHighH', 'uCloudFull', 'uCloudSpin']; // ar e nuvens, copiados da esfera
const KEEP = 1800, FADE = 0.4, UPLOADS = 24; // blocos guardados; segundos para um bloco novo assumir a forma; blocos enviados à placa por quadro

const OWN = ['uMorph', 'uOrigin', 'uLocal']; // o que muda de um bloco para o outro

/**
 * Entre dois blocos do mesmo material, manda à placa só o que mudou. Marcar `uniformsNeedUpdate` reenviaria os cerca de noventa números do chão a
 * cada bloco, e são centenas deles por quadro. No primeiro bloco do passe, o Three.js envia tudo por conta própria.
 */
function resend(r, mat, names) {
  const p = r.properties.get(mat).currentProgram; if (!p) { mat.uniformsNeedUpdate = true; return; }
  r.state.useProgram(p.program); const { map } = p.getUniforms(), gl = r.getContext(); for (const k of names) map[k]?.setValue(gl, mat.uniforms[k].value);
}

export class Terrain {
  constructor(renderer) {
    this.renderer = renderer; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.quality = 1; this.body = null; this.turn = 0; this.alpha = 0; this.ready = false; this.waiting = 0; this.count = 0; this.done = []; this.jobs = new Map(); this.next = 0; this.drawn = [];
    const v3 = () => val(new THREE.Vector3()), f = () => val(0);
    this.ball = new THREE.ShaderMaterial({ vertexShader: terrainVert, fragmentShader: terrainFrag, uniforms: { uMorph: val(new THREE.Vector4()), uOrigin: v3(), uLocal: v3(), uCore: v3(), uFar: val(30), uT0: val(null), uT1: val(null), uT2: val(null), uRing: val(null), uRingR: val(new THREE.Vector4()), uW: val(256), uR: val(1), uFlat: f(), uSpec: f(), uGlow: f(), uBump: val(1), uLamp: f(), uTone: f(), uGlowCol: v3(), uToBody: val(new THREE.Matrix3()), uSun: v3(), uSunCol: v3(), uCam: v3(), uPx: val(1), uFade: val(1), uSunSize: f(), uTime: f(), uAmb: f(), uOcc: val(Array.from({ length: 4 }, () => new THREE.Vector4())), ...Object.fromEntries([...AIR_V, 'uSeed', 'uSeaCol', 'uShelf', 'uP2', 'uP3'].map((k) => [k, v3()])), ...Object.fromEntries([...AIR_F, 'uAlt', 'uGain', 'uNight', 'uDay', 'uSea', 'uTall', 'uFreq', 'uIce', 'uEye', 'uReal', 'uRough', 'uSoak', 'uClock', 'uFlash', 'uGas', 'uBands', 'uFlow', ...SKY_F].map((k) => [k, f()])), ...Object.fromEntries([...SKY_V, 'uFlashAt'].map((k) => [k, v3()])), uSky: val(null), uNoise: val(null), uWaves: val(0), uWave: val(Array.from({ length: MOST }, () => new THREE.Vector4())), uWaveA: val(new Float32Array(MOST)) } });
    this.rock = new THREE.ShaderMaterial({ vertexShader: rockGroundVert, fragmentShader: rockGroundFrag, uniforms: { ...Object.fromEntries(['uMorph', 'uOrigin', 'uLocal', 'uCore', 'uFar', 'uR', 'uLamp', 'uTone', 'uToBody', 'uCam', 'uPx', 'uFade', 'uTime'].map((k) => [k, this.ball.uniforms[k]])), uUp: v3() } }); this.mat = this.ball;
    this.cover = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: coverVert, fragmentShader: coverFrag, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTex: val(null), uA: val(0), uTan: val(new THREE.Vector2()), uFloor: val(1), uVolT: val(null), uVolD: val(null), uVolOn: f(), uGasTop: f(), uDepth: val(null), ...Object.fromEntries([...AIR_V, ...AIR_F, ...SKY_V, ...SKY_F, 'uSky', 'uFar', 'uT1', 'uT2', 'uGas', 'uBands', 'uFlow', 'uGlow', 'uNight', 'uDay', 'uGlowCol', 'uTime', 'uAlt', 'uGain', 'uT0', 'uW', 'uR', 'uFlat', 'uToBody', 'uCam', 'uSun', 'uSunCol', 'uSunSize', 'uPx', 'uAmb', 'uOcc'].map((k) => [k, this.ball.uniforms[k]])) } })); // o céu lê os números do chão
    this.cover.frustumCulled = false; this.cover.visible = false; this.index = new THREE.BufferAttribute(indices(), 1); this.target = null; this.workers = null; this.clouds = new Clouds(renderer, this.ball.uniforms); this.storm = new Storm(this.ball.uniforms); this.scatter = new Scatter(renderer, this.ball, this.rock); this.beds = []; this.litter = []; this.sea = []; this.calm = 1;
  }

  // ---- Processos paralelos ----
  hire() {
    if (this.workers) return this.workers.length > 0;
    try {
      const n = clamp((navigator.hardwareConcurrency || 4) - 2, 1, 5);
      this.workers = Array.from({ length: n }, () => { const w = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' }), o = { w, load: 0 }; w.onmessage = ({ data }) => { o.load--; const node = this.jobs.get(data.id); this.jobs.delete(data.id); if (node && data.turn === this.turn) this.done.push([node, data.c]); }; w.onerror = (e) => { console.warn('O terreno não pôde ser calculado; os planetas seguem lisos.', e.message); this.broken = true; }; return o; });
    } catch (e) { console.warn('Este navegador não permite calcular o terreno em paralelo.', e); this.workers = []; } return this.workers.length > 0;
  }
  /** O chão das rochas passa a ler os números deste material. */
  share(rock) { for (const k of SHARED) this.rock.uniforms[k] = rock.uniforms[k]; this.scatter.adopt(this.rock); }
  /** Troca de corpo: descarta os blocos do anterior. @param image textura do mapa real, se houver */
  use(b, image, dress) {
    if (this.body === b) return; this.clear(); if (!b) return;
    this.body = b; if (b.gas) { this.spec = { R: b.R * LY_M, flat: b.flat ?? 0, tall: 0, gas: hoverOf(b) }; this.mat = this.ball; this.core = [0, 0, 0]; this.pull = this.form = null; this.turn++; this.tint = null; return; }
    this.spec = groundSpec(b); this.mat = this.spec.rock ? this.rock : this.ball; this.core = (this.spec.rock?.C ?? [0, 0, 0]).map((x) => x * this.spec.R); this.pull = this.spec.rock && rockUp(this.spec.rock); this.form = this.pull && makeGround(this.spec).rock.rock; this.deep = deepest(this.spec.R) + (this.pull && this.spec.R < 5000 ? 2 : 0); /* em asteroides de metros, um triângulo de 1,4 m já é uma faceta visível */ const look = this.spec.rock ? null : dress(this.ball.uniforms, this.spec); this.scatter.use(this.spec, b, look); this.turn++; const { spec, turn } = this;
    const go = (maps) => { if (this.turn !== turn) return maps?.forEach((m) => m.close()); this.workers.forEach(({ w }, i) => w.postMessage({ turn, spec, map: maps?.[i] }, maps ? [maps[i]] : [])); this.roots = Array.from({ length: 6 }, (_, f) => this.node(f, 0, 0, 0)); };
    if (spec.map && image && !image.failed) Promise.all(this.workers.map(() => createImageBitmap(image.image))).then(go, () => go(null)); else go(null);
  }
  clear() { this.beds = []; this.litter = []; this.scatter.near = []; for (const n of this.all ?? []) this.drop(n); this.all = new Set(); this.jobs.clear(); this.done.length = 0; this.workers?.forEach((o) => { o.load = Math.max(0, o.load); }); this.body = null; this.roots = null; this.ready = false; this.alpha = 0; this.waiting = 0; this.count = 0; this.drawn = []; this.scene.clear(); this.cover.visible = false; this.storm?.reset(); }

  // ---- Árvore de blocos ----
  node(f, level, x, y) { const n = { f, level, x, y, side: sideOf(this.spec.R, level), c: null, mesh: null, kids: null, born: -1, used: 0, asked: false }; this.all.add(n); return n; }
  revive() { this.clouds.revive(); this.scatter.revive(); }
  drop(n) { this.scatter.drop(n); n.mesh?.geometry.dispose(); n.mesh?.removeFromParent(); n.mesh = n.c = null; this.all?.delete(n); }
  ask(n, rank) { if (!n.asked) this.wish.push([rank, n]); }
  receive() {
    let left = UPLOADS; while (this.done.length && left-- > 0) {
      const [n, c] = this.done.shift(); if (!this.all.has(n)) continue; const g = new THREE.BufferGeometry(); g.setIndex(this.index); g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); g.setAttribute('low', new THREE.BufferAttribute(c.low, 3)); g.setAttribute('nrm', new THREE.BufferAttribute(c.nrm, 4, true)); g.setAttribute('lowN', new THREE.BufferAttribute(c.lowN, 4, true)); if (!this.pull) g.setAttribute('wet', new THREE.BufferAttribute(c.wet, 1));
      const m = new THREE.Mesh(g, this.mat), local = c.origin.map((x) => ((x % 1024) + 1024) % 1024); m.frustumCulled = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
      m.onBeforeRender = (r) => { const u = this.mat.uniforms; u.uMorph.value.set(...this.morphOf(n), this.pull ? 1 / this.spec.R : 0); u.uOrigin.value.set(...c.origin.map((x, i) => x + this.core[i])); u.uLocal.value.set(...local); resend(r, this.mat, OWN); }; n.c = c; n.mesh = m; n.since = this.clock ?? 0; if (c.stones || c.field) this.scatter.add(n);
    }
  }
  /** Início e fim da passagem para a malha do bloco maior, em metros (nas rochas, vezes a distância do ponto ao centro, em raios), e o mínimo dela enquanto o bloco é novo. */
  morphOf(n) { const far = this.reach * n.side * 2; return n.level ? [far * 0.68, far * 0.97, 1 - smooth(0, FADE, this.clock - n.born)] : [1e30, 2e30, 0]; }
  walk(n, eye, sight) {
    n.used = this.tick; if (n.stones || n.field) this.beds.push(n); const { origin: o, rad } = n.c, dx = o[0] - eye[0], dy = o[1] - eye[1], dz = o[2] - eye[2], mid = Math.hypot(dx, dy, dz), size = n.side * (this.pull ? (Math.hypot(...o) + rad) / this.spec.R : 1) /* perto do centro de uma rocha, o mesmo ângulo cobre menos chão */, d = Math.max(0, mid - (this.pull ? Math.min(rad, size * 1.6) : rad)) /* e um paredão estica o bloco sem pedir mais detalhe */, hidden = mid - rad > this.horizon;
    if (!hidden && n.level < this.deep && d < this.reach * size) {
      n.kids ??= [0, 1, 2, 3].map((k) => this.node(n.f, n.level + 1, n.x * 2 + (k & 1), n.y * 2 + (k >> 1)));
      if (n.kids.every((k) => k.mesh)) { if (n.kids[0].seen !== this.tick - 1) for (const k of n.kids) k.born = this.clock; for (const k of n.kids) { k.seen = this.tick; this.walk(k, eye, sight); } return; }
      const out = !sight(dx, dy, dz, rad); for (const k of n.kids) { k.used = this.tick; if (!k.mesh) this.ask(k, d / n.side + (out ? 2 : 0) + n.level * 0.02); }
    }
    n.leaf = this.tick; this.drawn.push(n); if (!hidden && sight(dx, dy, dz, rad)) { n.mesh.matrixWorld.copy(this.world); n.mesh.matrixWorld.setPosition(...toSpace(this.axes, [dx, dy, dz])); this.shown.push(n.mesh); }
  }

  /**
   * @param e corpo mais próximo { b, rel, d }, com `rel` em anos-luz @param ball material da esfera dele, já com a luz deste quadro
   * @returns malha que cobre a esfera, ou null se o chão não aparece
   */
  update(e, cam, { dt, px, w, h, ball, image, dress, ship } = {}) {
    const b = e?.b, alt = b ? e.d / b.R - 1 : Infinity; this.cover.visible = false; if (!b) this.storm.drops.visible = false;
    if (this.broken || !b || alt > NEAR * (this.body === b ? 1.1 : 1) * (b.round === false ? 1.2 : 1) || !(b.gas || landable(b)) || !(b.gas || this.hire())) { if (this.body) this.clear(); return null; }
    if (image && !image.ready) return null; this.use(b, image, dress); this.receive(); if (!this.roots && !b.gas) { this.waiting = 6; return null; }
    this.tick = (this.tick ?? 0) + 1; this.clock = (this.clock ?? 0) + dt; this.wish = []; this.beds = []; this.drawn = []; this.shown = []; const { R } = this.spec, u = this.mat.uniforms; this.axes = axesOf(b);
    const rock = !!this.spec.rock, eye = this.eye = toBody(this.axes, e.rel.map((x) => -x * LY_M)).map((x, i) => x - this.core[i]), a = this.axes, low = R * (1 - (b.flat ?? 0)) - this.spec.tall * 1.6, high = R + this.spec.tall * 1.8, r = Math.hypot(...eye);
    this.world = (this.world ??= new THREE.Matrix4()).set(a[0], a[3], a[6], 0, a[1], a[4], a[7], 0, a[2], a[5], a[8], 0, 0, 0, 0, 1); this.horizon = rock ? Infinity : Math.sqrt(Math.max(0, r * r - low * low)) + Math.sqrt(high * high - low * low); this.reach = REACH * clamp(this.quality, 0.6, 1.4);
    const inv = cam.quaternion.clone().invert(), ty = Math.tan(cam.fov * Math.PI / 360), tx = ty * cam.aspect, sx = Math.hypot(1, tx), sy = Math.hypot(1, ty), v = new THREE.Vector3(), sight = (x, y, z, rad) => { const q = toSpace(a, [x, y, z]); v.set(...q).applyQuaternion(inv); return v.z < rad && Math.abs(v.x) + v.z * tx < rad * sx && Math.abs(v.y) + v.z * ty < rad * sy; };
    if (b.gas) ; else if (this.roots.every((n) => n.mesh)) for (const n of this.roots) this.walk(n, eye, sight); else this.roots.forEach((n) => { n.used = this.tick; if (!n.mesh) this.ask(n, -1); });
    this.waiting = this.wish.length + this.jobs.size + this.done.length; this.wish.sort((p, q) => p[0] - q[0]); for (const [, n] of this.wish) { const o = this.workers.reduce((p, q) => (q.load < p.load ? q : p)); if (o.load >= 3) break; o.load++; n.asked = true; const id = ++this.next; this.jobs.set(id, n); o.w.postMessage({ turn: this.turn, id, f: n.f, level: n.level, x: n.x, y: n.y, deep: this.deep }); }
    if (this.all.size > KEEP) this.prune(); if (!this.drawn.length && !b.gas) return null;
    // Só aparece depois que o chão em volta tem detalhe suficiente
    const [far, near] = rock ? ROCKY : b.rings ? RINGED : b.gas ? GASSY : SHOW; this.ready ||= !this.waiting; const goal = this.ready ? smooth(far, near, alt) : 0; this.alpha = goal < this.alpha ? goal : Math.min(goal, this.alpha + dt * 2.5); this.count = this.shown.length; if (this.alpha <= 0) return null;
    const s = ball.uniforms, site = this.ready && this.probe(e.rel.map((x) => -x)), lofty = this.high(eye), gap = site ? site.alt : alt * R; if (rock) this.share(ball); else {
    for (const k of ['uT0', 'uT1', 'uT2', 'uW', 'uRing', 'uSpec', 'uGlow', 'uNight', 'uSunSize', 'uTime', 'uAmb', 'uFlat', 'uBands', 'uFlow', 'uDay', 'uGas', ...AIR_F]) u[k].value = s[k].value; for (const k of ['uRingR', 'uGlowCol', 'uSun', 'uSunCol', 'uCam', ...AIR_V]) u[k].value.copy(s[k].value); u.uAlt.value = lofty / R; u.uGain.value = 1 + (0.15 + 0.6 * smooth(0.12, 0.02, (u.uRay.value.x + u.uRay.value.y + u.uRay.value.z) / 3)) * smooth(6, 1, u.uAlt.value / Math.max(u.uH.value, 1e-4)); s.uOcc.value.forEach((o, i) => u.uOcc.value[i].copy(o)); u.uBump.value = (this.spec.bump ?? 1) ** (1 - smooth(0.35, 0.03, alt)); }
    u.uR.value = R; u.uPx.value = px; u.uTone.value = 0.5 * smooth(0.5, 0.05, rock ? gap / R : alt); u.uFar.value = Math.log2(1 + (r + R * (rock ? 1.5 : 1)) * 1.1); const up = rock ? site ? toBody(a, site.up) : eye.map((x) => x / r) : eye.map((x) => x / r), S = s.uSun.value; if (rock) { u.uUp.value.set(...up); u.uCore.value.set(...this.core); } const dusk = !rock && u.uH.value > 0 ? 0.09 : 0; /* com ar, o crepúsculo ainda ilumina */ u.uLamp.value = 0.9 * smooth(0.06 - dusk, -0.06 - dusk, up[0] * S.x + up[1] * S.y + up[2] * S.z) * smooth(4000, 300, gap); if (rock && ship?.out) u.uLamp.value = Math.max(u.uLamp.value, 0.45); // nas sombras fundas de uma rocha, a lanterna do traje
    const m = this.world.elements, V = new THREE.Matrix3().set(m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]); u.uToBody.value.copy(V.multiply(new THREE.Matrix3().setFromMatrix4(cam.matrixWorld)));
    this.litter = []; if (!b.gas && this.alpha >= 1 && gap < 9000) { // pedras, grama, nave e veículo
      this.sun = { dir: S.toArray(), up: up[0] * S.x + up[1] * S.y + up[2] * S.z }; const w = weatherOf(b), o = ship?.out, l = ship?.land, spot = (p, F, U, d, r) => { const k = F[0] * U[0] + F[1] * U[1] + F[2] * U[2], w = F.map((x, i) => x - U[i] * k), n = Math.hypot(...w) || 1, f = w.map((x) => x / n); return { at: p.map((x, i) => x + f[i] * d - this.core[i]), ahead: f, r: SWEEP.r * r }; };
      const clear = o ? spot(o.park.base, o.park.fwd, o.park.up, SWEEP.at, 1) : l && site && !site.sea ? spot(toBody(a, site.put(0)).map((x) => x * LY_M), ship.heading(), toBody(a, site.up), SWEEP.at - PILOT, l.phase === 'set' ? 1 : smooth(34, 17, site.alt)) : null; // o jato da nave varre o lugar onde ela pousa
      this.scatter.quality = this.quality; this.litter = this.scatter.gather(this, this.beds, sight, { px, clear: clear?.r > 0.01 ? clear : null, props: o ? propsOf(o, this.core) : [], wind: b.P > 0.01 && { to: [-up[1], up[0], 0].map((x) => x / (Math.hypot(up[0], up[1]) || 1)), speed: (w?.wind ?? 4) * (0.35 + 0.65 * this.storm.rain) } });
    } else { this.scatter.near = []; u.uShR.value.z = 0; }
    const C = this.cover.material.uniforms; C.uVolOn.value = 0; C.uGasTop.value = b.gas ? layerOf(b).top : 0; let hit = null; if (!rock) { // o tempo, o mar e as nuvens deste quadro
      const flat = this.spec.flat, eyeU = [eye[0], eye[1], eye[2] / (1 - flat)], still = this.alpha >= 1; u.uClock.value = this.clock % 9000; if (still) { this.clouds.weather(b, eyeU, lofty, dt); const m = ship?.motion, v = m ? toBody(a, [m.x, m.y, m.z]).map((x) => x * LY_M) : [0, 0, 0]; hit = this.storm.step(b, { clouds: this.clouds, eye: eyeU, alt: lofty, gap, speed: v, tint: u.uP3.value, dt, clock: this.clock, floor: (dir) => this.floor(dir) }); } else { this.clouds.on = false; u.uVol.value = 0; u.uFogK.value = 0; u.uFlash.value = 0; this.storm.drops.visible = false; } this.tide(b, up, gap); this.bolt = this.storm.line(hit, eyeU, this.world, a, flat);
      this.paint(cam, w, h); const vol = still && this.clouds.draw(eyeU, lofty, [tx, ty], w, h, this.target.depthTexture, hit); if (vol) { C.uVolOn.value = 1; [C.uVolT.value, C.uVolD.value] = vol; } C.uDepth.value = this.storm.drops.material.uniforms.uDepth.value = this.target.depthTexture;
    } else { this.storm.reset(); this.clouds.on = false; this.ball.uniforms.uGas.value = 0; this.bolt = null; this.paint(cam, w, h); } /* rochas têm material próprio, mas a cobertura lê os números de `ball` */ this.cover.material.uniforms.uTex.value = this.target.texture; this.cover.material.uniforms.uA.value = this.alpha; this.cover.material.uniforms.uTan.value.set(tx, ty); this.cover.material.uniforms.uFloor.value = 1 - this.spec.tall * 1.6 / R; if (rock) this.ball.uniforms.uH.value = 0; this.cover.visible = true; return this.cover;
  }
  paint(cam, w, h) {
    const R = this.renderer, t = this.target ??= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); if (t.width !== w || t.height !== h) t.setSize(w, h); const n = this.quality < 0.95 ? 2 : 4; if (t.samples !== n) { t.samples = n; t.dispose(); } // abaixo do Alto, bordas com metade das amostras
    this.scene.clear(); this.shown.sort((p, q) => p.matrixWorld.elements[12] ** 2 + p.matrixWorld.elements[13] ** 2 + p.matrixWorld.elements[14] ** 2 - q.matrixWorld.elements[12] ** 2 - q.matrixWorld.elements[13] ** 2 - q.matrixWorld.elements[14] ** 2).forEach((m, i) => { m.renderOrder = i; this.scene.add(m); }); this.litter.forEach((m, i) => { m.renderOrder = i - 1e5; this.scene.add(m); }); /* o que tapa vem antes: o chão atrás não é calculado */ if (this.bolt) this.scene.add(this.bolt);
    const old = R.getRenderTarget(), clear = R.getClearAlpha(), auto = R.autoClear; R.setClearAlpha(0); R.autoClear = true; R.setRenderTarget(t); R.render(this.scene, cam); R.setRenderTarget(old); R.setClearAlpha(clear); R.autoClear = auto;
  }
  /** Altura sobre o raio médio, em metros, com o achatamento desfeito. */
  high(eye) { const { R, flat = 0 } = this.spec, z = eye[2] / (1 - flat); return Math.hypot(eye[0], eye[1], z) - R; }
  /** Altura do chão em uma direção do corpo, sobre o raio médio, ou null. */
  floor(dir) { if (!this.roots) return null; const { flat } = this.spec, p = [dir[0], dir[1], dir[2] * (1 - flat)], s = this.probe(toSpace(this.axes, p.map((x) => x * this.spec.R / LY_M))); return Math.max(0, -s.alt); }
  /** Ondas do lugar: mais altas sob a chuva, e nenhuma perto do gelo. */
  tide(b, up, gap) {
    const { u, spec } = { u: this.ball.uniforms, spec: this.spec }, L = spec.look; this.sea = []; this.open = 0; u.uWaves.value = 0; if (!L || !(L.sea > -1.5) || gap > 4e4) return; const o = u.uReal.value > 0.5, w = weatherOf(b), m = -0.25 + 0.5 * (u.uEye.value - 0.5), open = (o ? 1 - Math.max(smooth(0.976, 0.988, up[2]), smooth(0.935, 0.955, -up[2])) : u.uIce.value < 1.5 ? smooth(u.uIce.value - 0.02, u.uIce.value - 0.14, Math.abs(up[2])) : 1) * (u.uEye.value > 0 ? smooth(m - 0.1, m + 0.3, up[0]) : 1); this.open = open;
    const force = clamp((w?.wind ?? 6) / 9, 0.3, 1.2) * (0.8 + 1.1 * this.storm.rain) * open; u.uRough.value = Math.max(0.15, force); if (force < 0.02) return; this.sea = wavesAt(up, this.clock, Math.max(0.5, (b.gravity ?? 1) * 9.81), force); u.uWaves.value = this.sea.length; this.sea.forEach((x, i) => { u.uWave.value[i].set(...x.k, x.phase); u.uWaveA.value[i] = x.a; });
  }
  prune() { // esquece os blocos que a nave deixou para trás há mais tempo
    const cut = this.tick - 240, visit = (n) => { if (!n.kids) return; if (n.kids.every((k) => k.used < cut)) { const kill = (k) => { k.kids?.forEach(kill); this.drop(k); }; n.kids.forEach(kill); n.kids = null; } else n.kids.forEach(visit); }; this.roots.forEach(visit);
  }

  // ---- Colisão ----
  /** Já dá para tocar o chão deste corpo? */
  solid(b) { return this.body === b && this.ready && this.alpha > 0.98; }
  /** O chão deste corpo ainda está sendo calculado? */
  coming(b) { return !this.broken && (b.gas || landable(b)) && !this.solid(b); }
  /** "Para cima" em um corpo irregular: contra a gravidade no alto e, perto do chão, quase de pé sobre o terreno em volta. @param p, q nave e chão, em raios */
  rise(p, q, alt) {
    const g = this.pull(...p), k = 0.85 * smooth(0.5, 0.03, alt); if (!k) return g; const f = this.form, e = 0.05, [x, y, z] = q, n = [f(x + e, y, z, 3) - f(x - e, y, z, 3), f(x, y + e, z, 3) - f(x, y - e, z, 3), f(x, y, z + e, 3) - f(x, y, z - e, 3)], l = Math.hypot(...n) || 1, u = g.map((v, i) => v * (1 - k) + n[i] / l * k), m = Math.hypot(...u) || 1; return u.map((v) => v / m);
  }
  /** Chão embaixo da nave, medido nos mesmos triângulos que estão na tela. @param v do centro do corpo à nave, em anos-luz
   * @returns { alt: metros até o chão; up: para cima; normal; put(alt): lugar a essa altura sobre o mesmo ponto } */
  probe(v, stones = false) {
    if (this.spec.gas) { const a = axesOf(this.body), { R, flat, gas } = this.spec, p = toBody(a, v.map((x) => x * LY_M)), k = 1 - flat, q = [p[0], p[1], p[2] / k], l = Math.hypot(...q), d = q.map((x) => x / l), n = [d[0], d[1], d[2] / k], m = Math.hypot(...n), up = toSpace(a, n.map((x) => x / m)); return { alt: l - R - gas.floor, rest: gas.rest - gas.floor, gas: true, up, normal: up, put: (alt) => toSpace(a, d.map((x, i) => x * (R + gas.floor + alt) * (i === 2 ? k : 1) / LY_M)) }; } // topo das nuvens de um gigante gasoso
    const a = axesOf(this.body), p = toBody(a, v.map((x) => x * LY_M)).map((x, i) => x - this.core[i]), { d, r, l, up, lean, n, tilt, deep } = this.under(p); let alt = (l - r) * lean, at = r;
    if (stones) { const t = this.stoneOver(p, up, 0.8); if (t !== null && -t < alt) { at += (alt + t) / lean; alt = -t; } } // as pedras grandes também param a nave
    return { alt, sea: tilt && toSpace(a, tilt), rest: tilt && deep > 6 ? AFLOAT : undefined, up: toSpace(a, up), normal: toSpace(a, n), put: (h) => toSpace(a, d.map((x, i) => (x * (at + h / lean) + this.core[i]) / LY_M)) };
  }
  /** O chão na linha que vai do centro dos blocos até `p` (metros), nos triângulos da tela. */
  under(p) {
    const l = Math.hypot(...p), d = p.map((x) => x / l), s = faceOf([d[0], d[1], d[2] / (1 - this.spec.flat)]); let n = this.roots[s.f], x = (s.u + 1) / 2, y = (s.v + 1) / 2;
    while (n.kids?.every((k) => k.mesh) && n.leaf !== this.tick) { x *= 2; y *= 2; const i = x >= 1 ? 1 : 0, j = y >= 1 ? 1 : 0; x -= i; y -= j; n = n.kids[j * 2 + i]; }
    const at = (t) => clamp(Math.floor(t * GRID), 0, GRID - 1), i = at(x), j = at(y); let hit = hitGrid(n.c, i, j, d), lift = 0, tilt = null, deep = 0, [from, to, fresh] = this.morphOf(n); const mix = Math.max(fresh, smooth(from, to, Math.abs(l - hit.r) / (this.pull ? hit.r / this.spec.R : 1))); if (mix > 0) hit = hitGrid(n.c, i, j, d, mix);
    if (this.spec.look?.sea > -1.5 && l - hit.r < 3000) { const k = j * (GRID + 1) + i, fx = x * GRID - i, fy = y * GRID - j, W = n.c.wet, wet = (W[k] * (1 - fx) + W[k + 1] * fx) * (1 - fy) + (W[k + GRID + 1] * (1 - fx) + W[k + GRID + 2] * fx) * fy; deep = wet * this.spec.tall;
      if (wet > 0 && this.sea.length) { const k = smooth(0, 8, deep), w = swell(this.sea.map((q) => ({ ...q, a: q.a * k * smooth(14, 7, (l - hit.r) * q.len / (2 * Math.PI)) })), d.map((q) => q * hit.r)), g = w.g, s = g[0] * d[0] + g[1] * d[1] + g[2] * d[2], m = d.map((q, i) => q - (g[i] - q * s) * 0.5), h = Math.hypot(...m); lift = w.h; tilt = m.map((q) => q / h); } } // o mar sobe e desce com as mesmas ondas da placa
    // Nas rochas, a linha que sai do centro pode ser inclinada em relação ao chão: `lean` converte a distância nela em altura
    const r = hit.r + lift, { R } = this.spec, spot = (r) => d.map((x, i) => (x * r + this.core[i]) / R), up = this.pull ? this.rise(spot(l), spot(r), (l - r) / R) : d, lean = this.pull ? Math.max(0.25, up[0] * d[0] + up[1] * d[1] + up[2] * d[2]) : 1; return { l, d, r, up, lean, n: hit.n, tilt, deep: this.open > 0.3 ? Math.max(0, deep) : 0 }; // sobre o gelo, anda-se
  }
  /** Quanto subir de `p` (metros a partir do centro dos blocos) até o topo da pedra que está nessa vertical, ou null. @param least menor pedra que conta */
  stoneOver(p, up, least = 0) {
    const c = this.scatter.clear, sharp = this.spec.stones?.sharp; let best = null; for (const n of this.scatter.near) {
      const q = p.map((x, i) => x - n.c.origin[i]), A = n.stones.A; if (Math.hypot(...q) > n.c.rad + 20 || A[11] < least) continue;
      for (let o = 0, i = 0; o < A.length && A[o + 11] >= least; o += STRIDE, i++) { const x = q[0] - A[o], y = q[1] - A[o + 1], z = q[2] - A[o + 2], h = x * up[0] + y * up[1] + z * up[2], r = A[o + 11] * 0.64; if (x * x + y * y + z * z - h * h > r * r || Math.abs(h) > 60) continue;
        if (c && sweep([0, 1, 2].map((k) => A[o + k] + n.c.origin[k] - c.at[k]), c.ahead, c.r) < c.r + 0.3 + r * 0.7) continue; const t = stoneTop(A, i, q, up, sharp); if (t !== null && (best === null || t > best)) best = t; }
    } return best;
  }
  /** Chão para quem está fora da nave. @param p metros, no referencial do corpo @returns { alt: metros até o chão ou o topo da pedra; up; normal; deep: profundidade da água; stone } */
  stand(p, stones = true) { const q = p.map((x, i) => x - this.core[i]), s = this.under(q), alt = (s.l - s.r) * s.lean, t = stones ? this.stoneOver(q, s.up) : null, on = t !== null && -t < alt; return { alt: on ? -t : alt, up: s.up, normal: on ? s.up : s.n, deep: on ? 0 : s.deep, stone: on }; }
  get triangles() { return this.count * GRID * GRID * 2; }
  /** Um bloco mínimo, para o aquecimento compilar o shader. */
  sample() { const g = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['low', 3], ['nrm', 4], ['lowN', 4], ['wet', 1]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k).fill(0.5), k)); return g; }
}
