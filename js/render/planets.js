// Desenha o sistema estelar por onde a nave passa: planetas, luas, asteroides, anéis, cinturões e órbitas.
//
// Cada corpo tem um retângulo que cobre só a sua área na tela. A superfície é assada na placa de vídeo em mapas de 256 a 4096
// pontos, em fatias ao longo de vários quadros, e o mapa cresce conforme a nave se aproxima.
import * as THREE from 'three';
import { TONES, aim, isPhoto } from './studio.js';
import { makeRng, hash } from '../core/rng.js';
import { starColor } from '../stellar/evolution.js';
import { airOf, lookOf } from '../planet/looks.js';
import { AU_LY } from '../planet/physics.js';
import { orbitPoint, systemOf } from '../planet/system.js';
import { pointFrag, pointVert, RSUN_LY } from './glsl-stars.js';
import { Terrain } from './terrain.js';
import { angleOf, setAngle, turnOf } from '../planet/spin.js';
import { LY_M } from '../config.js';
import { BROKEN, layerOf } from '../planet/weather.js';
import { beltFrag, beltVert, bodyVert, deckFrag, gasFrag, joinFrag, lineFrag, lineVert, planetFrag, quadVert, rockFrag, solidFrag } from './glsl-planet.js';

const val = (value) => ({ value }), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), RAD = Math.PI / 180;
const lin = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
const V3 = () => new THREE.Vector3(), dirAt = (lat, lon) => V3().set(Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD));
const FULL = { depthTest: false, depthWrite: false }, OVER = { ...FULL, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }, ADD = { ...OVER, blendDst: THREE.OneFactor };
const b0 = (b) => b.cls === 'terra' || b.cls === 'ocean'; // onde há chuva e vida, a pedra não tem a cor do solo
const layered = (b) => layerOf(b)?.kind === BROKEN; // nuvens separadas, em três alturas: precisam de um mapa a mais
const POOL = 16, ROCKS = 5, DISC = 0.7, DOTS = 400; // corpos desenhados como esfera; raio mínimo em pixels; corpos desenhados como ponto
const floats = (names) => Object.fromEntries(names.map((n) => [n, val(0)])), vecs = (names) => Object.fromEntries(names.map((n) => [n, val(V3())])), four = (n) => val(Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const LIGHTS = () => ({ uRect: val(new THREE.Vector4(-1, -1, 1, 1)), uCamRot: val(new THREE.Matrix3()), uTan: val(new THREE.Vector2()), ...vecs(['uCam', 'uSun', 'uSunCol']), ...floats(['uPx', 'uFade', 'uSunSize', 'uTime', 'uAmb']), uOcc: four(4) });
const visual = (b) => (b.visual ??= { look: lookOf(b), air: airOf(b) });

/** Perfil dos anéis: 1.024 ou 2.048 pontos do interior à borda, com cor e opacidade. */
function ringTexture(r) {
  const N = r.tints ? 2048 : 1024, data = new Uint8Array(N * 4), rng = makeRng(hash(r.seed, 0x4146)), noise = (n) => { const v = Array.from({ length: n + 2 }, () => rng()); return (x) => { const t = x * n, i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f); return v[i] + (v[i + 1] - v[i]) * s; }; };
  const n1 = noise(7), n2 = noise(31), n3 = noise(120), n4 = noise(r.tints ? 900 : 420), gaps = Array.from({ length: r.kind === 'super' ? rng.int(6, 14) : rng.int(1, 5) }, () => [rng.range(0.12, 0.95), rng.range(0.003, 0.03)]), tints = r.tints ?? [r.tint, r.tint, r.tint], lines = Array.from({ length: 11 }, () => [rng(), rng.range(0.0015, 0.005), rng.range(0.3, 1)]);
  for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N, fine = 0.55 + 0.45 * n3(x) * 1.2 + 0.25 * (n4(x) - 0.5); let a, c = 0.82 + 0.25 * n2(x);
    if (r.kind === 'saturn') { const q = r.in + (r.out - r.in) * x; a = q < 1.235 ? 0.05 : q < 1.526 ? 0.12 + 0.22 * smooth(1.235, 1.526, q) : q < 1.95 ? 0.82 + 0.16 * n2(x) : q < 2.025 ? 0.1 + 0.05 * n3(x) : q < 2.27 ? 0.66 + 0.1 * n2(x) : 0; if (q > 2.208 && q < 2.216) a = 0.03; if (q < 1.526) c *= 0.62; else if (q > 1.95) c *= 0.86; if (q > 2.27) a = 0; a *= 0.78 + 0.28 * fine; }
    else if (r.kind === 'dust') { a = Math.sin(Math.PI * x) ** 0.7; c = 1; } else if (r.kind === 'solid') { a = smooth(0, 0.12, x) * smooth(1, 0.88, x) * (0.8 + 0.2 * fine); }
    else if (r.kind === 'thin') { a = 0.05; for (const [p, w, k] of lines) a = Math.max(a, k * Math.exp(-(((x - p) / w) ** 2))); a = Math.max(a, Math.exp(-(((x - 0.93) / 0.006) ** 2))); }
    else if (r.kind === 'super') { // anel imenso: milhares de anéis finos, regiões densas e ralas, muitas divisões
      const thick = smooth(0.18, 0.75, n2(x) * 0.6 + n1(x) * 0.55), grain = 0.55 * n3(x) + 0.45 * n4(x); a = (0.16 + 0.84 * thick) * (0.3 + 0.95 * grain); for (const [p, w] of gaps) a *= 1 - 0.97 * Math.exp(-(((x - p) / w) ** 4)); a *= smooth(0, 0.05, x) * smooth(1, 0.985, x); c = 0.34 + 0.5 * n3(1 - x) + 0.34 * n4(x) + 0.12 * thick; }
    else if (r.kind === 'disc') { a = (0.2 + 0.5 * n1(x) * n2(x) + 0.16 * n4(x)) * smooth(0, 0.08, x) * smooth(1, 0.35, x); for (const [p, w] of gaps) a *= 1 - 0.92 * Math.exp(-(((x - p) / (w * 1.4)) ** 2)); c = 0.45 + 0.35 * n3(x); } // disco de poeira de um gigante recém-nascido
    else { a = clamp((n1(x) - 0.2) * 1.5) * fine + 0.05; for (const [p, w] of gaps) a *= 1 - 0.95 * Math.exp(-(((x - p) / w) ** 4)); a *= smooth(0, 0.05, x) * smooth(1, 0.97, x); if (r.kind === 'giant') { a = clamp(a * 1.3); c *= 0.7 + 0.6 * n1(1 - x); } }
    const h = clamp(x + (n1(x) - 0.5) * 0.35) * 2, lo = Math.min(1, Math.floor(h)), mix = (k) => tints[lo][k] + (tints[lo + 1][k] - tints[lo][k]) * (h - lo);
    for (let k = 0; k < 3; k++) data[i * 4 + k] = 255 * clamp(mix(k) ** 1.25 * c); data[i * 4 + 3] = 255 * clamp(a);
  }
  const t = new THREE.DataTexture(data, N, 1); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export class Planets {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene; this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false; this.bakeScene = new THREE.Scene(); this.bakeScene.add(this.quad); this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true; this.blank = blank; this.images = new Map(); this.maps = new Map(); this.winds = new Map(); /* giro das nuvens de cada corpo */ this.glare = 0; this.rings = new Map(); this.quality = 1; this.pace = 1; /* fatias maiores quando a placa tem folga */ this.lines = true; this.near = []; this.shown = []; this.system = null; this.size = 0; this.closest = null;
    this.solid = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: solidFrag, ...FULL, uniforms: { ...vecs(['uSeed', 'uP0', 'uP1', 'uP2', 'uP3', 'uP4', 'uSeaCol', 'uShelf', 'uVegCol', 'uTwoCol', 'uCrackCol', 'uTint']), ...floats(['uW', 'uCrater', 'uRay', 'uCrack', 'uRidge', 'uDune', 'uVolc', 'uLava', 'uFreq', 'uRelief', 'uSea', 'uVeg', 'uIce', 'uTwo', 'uBelt', 'uMare', 'uEye', 'uHot', 'uSoft', 'uGain', 'uMapOn', 'uExtraOn', 'uCover', 'uStyle', 'uBloom', 'uLayers']), uOct: val(6), uMap: val(blank), uExtra: val(blank), uMark: four(8), uMarkC: four(8), uMarkK: val(new Array(8).fill(1)), uMarks: val(0) } });
    this.deck = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: deckFrag, ...FULL, uniforms: Object.fromEntries(['uSeed', 'uFreq', 'uExtraOn', 'uExtra', 'uCover', 'uStyle', 'uLayers'].map((k) => [k, this.solid.uniforms[k]])) }); // os mesmos números do solo
    this.gas = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: gasFrag, ...FULL, uniforms: { ...vecs(['uSeed', 'uP0', 'uP1', 'uP2', 'uP3', 'uP4', 'uTint']), ...floats(['uW', 'uBands', 'uTurb', 'uContrast', 'uWisps', 'uHex', 'uPolar', 'uMapOn', 'uWash', 'uSwirl', 'uGrad', 'uAurora']), uMap: val(blank), uStorms: val(0), uStorm: four(8), uStormC: four(8), uMark: four(8), uMarkC: four(8), uMarkK: val(new Array(8).fill(1)), uMarks: val(0) } });
    const raw = (format, internalFormat) => new THREE.WebGLRenderTarget(256, 128, { format, internalFormat, type: THREE.UnsignedIntType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); this.raws = [raw(THREE.RGIntegerFormat, 'RG32UI'), raw(THREE.RedIntegerFormat, 'R32UI')]; // a faixa que acabou de ser calculada, antes de ir para os mapas
    this.raws.forEach((t) => renderer.initRenderTarget(t)); // existem desde o começo: um mundo sem nuvens também lê o segundo, e a placa recusa o desenho se ele não for de verdade
    this.join = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: joinFrag, ...FULL, uniforms: { uSurf: val(this.raws[0].texture), uSkies: val(this.raws[1].texture), uDeck: val(0), uFrom: val(0) } });
    const mesh = (mat) => { const m = new THREE.Mesh(this.quad.geometry, mat); m.frustumCulled = false; m.visible = false; scene.add(m); return m; };
    this.makeBall = () => new THREE.ShaderMaterial({ vertexShader: bodyVert, fragmentShader: planetFrag, ...OVER, uniforms: { ...LIGHTS(), uT0: val(blank), uT1: val(blank), uT2: val(blank), uRing: val(blank), uRingR: val(new THREE.Vector4(0, 0, 0, 0)), ...vecs(['uGlowCol', 'uCloudCol', 'uCloudDark', 'uRay', 'uHaze', 'uRingTint']), ...floats(['uW', 'uFlat', 'uSpin', 'uCloudSpin', 'uCloudH', 'uDeckH', 'uHighH', 'uCloudFull', 'uGas', 'uSpec', 'uGlow', 'uNight', 'uDay', 'uFlow', 'uDetail', 'uBands', 'uGrow', 'uGone', 'uMie', 'uH', 'uTop', 'uDust']) } });
    this.makeRock = () => new THREE.ShaderMaterial({ vertexShader: bodyVert, fragmentShader: rockFrag, ...OVER, uniforms: { ...LIGHTS(), ...vecs(['uSeed', 'uAx', 'uP0', 'uP1', 'uP2', 'uP3', 'uP4']), ...floats(['uSpin', 'uRough', 'uCrater', 'uBoulder', 'uBilobe', 'uRavioli', 'uTopShape', 'uBend', 'uSpec']), uMark: four(4), uMarkC: four(4), uMarks: val(0) } });
    this.balls = Array.from({ length: POOL }, () => mesh(this.makeBall())); this.rocks = Array.from({ length: ROCKS }, () => mesh(this.makeRock()));
    // Corpos distantes: pontos com o brilho da luz refletida, na mesma escala das estrelas
    const geo = new THREE.BufferGeometry(), at = (n) => new THREE.BufferAttribute(new Float32Array(DOTS * n), n).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', at(3)); geo.setAttribute('aColor', at(3)); geo.setAttribute('aData', at(2));
    this.dots = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: pointVert, fragmentShader: pointFrag, ...ADD, uniforms: { uOffset: val(V3()), uPx: val(1), uRef: val(1), uFade: val(1), uDpr: val(1) } })); this.dots.frustumCulled = false; this.dots.renderOrder = 1090; this.dots.visible = false; scene.add(this.dots);
    this.group = new THREE.Object3D(); // não é um Group: a ordem de pintura de um Group valeria para tudo o que há dentro
    scene.add(this.group); this.terrain = new Terrain(renderer); this.terrain.share(this.rocks[0].material); scene.add(this.terrain.cover, this.terrain.storm.drops);
  }

  // ---- Mapas ----
  image(name) { let t = this.images.get(name); if (!t) { t = new THREE.TextureLoader().load(`assets/maps/${name}`, () => { t.ready = true; }, undefined, () => { t.ready = t.failed = true; }); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; this.images.set(name, t); } return t; }

  /** Ajusta os uniforms do shader que assa este corpo. @returns material, ou null se um mapa real ainda não chegou */
  dressBake(b, W) {
    const { look: o } = visual(b), gas = o.mode === 'gas', m = gas ? this.gas : this.solid, u = m.uniforms, map = o.map && this.image(o.map), extra = o.extra && this.image(o.extra); if ((map && !map.ready) || (extra && !extra.ready)) return null;
    const r = makeRng(hash(b.seed, 0x5eed)); u.uSeed.value.set(r() * 40, r() * 40, r() * 40); o.pal.forEach((c, i) => u[`uP${i}`].value.copy(lin(c))); u.uW.value = W; u.uMapOn.value = map && !map.failed ? 1 : 0; u.uMap.value = map ?? this.blank; u.uTint.value.copy(lin(o.tint ?? '#ffffff'));
    if (gas) {
      u.uBands.value = o.bands; u.uTurb.value = o.turb; u.uContrast.value = o.contrast; u.uWisps.value = o.wisps ?? 0; u.uHex.value = o.hex ?? 0; u.uPolar.value = o.polar ?? 0; u.uWash.value = o.wash ?? 0; u.uSwirl.value = o.swirl ?? 0; u.uGrad.value = o.grad ?? 0; u.uAurora.value = o.aurora ? 1 : 0; const s = o.map ? [] : o.storms.slice(0, 8); u.uStorms.value = s.length;
      s.forEach(([lat, lon, rad, col, k], i) => { const d = dirAt(lat, lon), c = lin(col); u.uStorm.value[i].set(d.x, d.y, d.z, rad); u.uStormC.value[i].set(c.x, c.y, c.z, k); }); return m;
    }
    for (const k of ['Crater', 'Ray', 'Crack', 'Ridge', 'Dune', 'Volc', 'Lava', 'Freq', 'Relief', 'Sea', 'Veg', 'Ice', 'Two', 'Belt', 'Mare', 'Eye', 'Hot', 'Soft', 'Gain', 'Bloom']) u[`u${k}`].value = o[k.toLowerCase()];
    u.uExtraOn.value = extra && !extra.failed ? 1 : 0; u.uExtra.value = extra ?? this.blank; u.uCover.value = o.clouds?.cover ?? 0; u.uStyle.value = o.clouds?.style ?? 0; u.uLayers.value = layered(b) ? 1 : 0; u.uOct.value = W > 1500 ? 7 : W > 600 ? 6 : 4;
    u.uSeaCol.value.copy(lin(o.seaCol)); u.uShelf.value.copy(lin(o.shelf)); u.uVegCol.value.copy(lin(o.vegCol)); u.uTwoCol.value.copy(lin(o.twoCol)); u.uCrackCol.value.copy(lin(o.crackCol));
    const l = o.marks.slice(0, 8); u.uMarks.value = l.length; l.forEach((k, i) => { const d = dirAt(k.lat, k.lon), c = lin(k.col ?? o.pal[1]); u.uMark.value[i].set(d.x, d.y, d.z, k.r); u.uMarkC.value[i].set(c.x, c.y, c.z, k.type); u.uMarkK.value[i] = k.k; }); return m;
  }
  target(W, mip = true, b = null) { const t = new THREE.WebGLRenderTarget(W, W / 2, { count: b && layered(b) ? 3 : 2, depthBuffer: false, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, wrapS: THREE.RepeatWrapping }); t.textures.forEach((x) => { x.wrapS = THREE.RepeatWrapping; x.generateMipmaps = false; }); return t; }
  /** Esquece os mapas, que foram embora com o WebGL. Os corpos na tela pedem outros. */
  revive() { for (const e of this.maps.values()) { e.rt?.dispose(); e.job?.rt?.dispose(); e.big?.rt.dispose(); } this.maps.clear(); this.raws.forEach((t) => this.renderer.initRenderTarget(t)); this.terrain.revive(); }
  strip(rt, mat, y0, h, last) {
    const r = this.renderer, old = r.getRenderTarget(), auto = r.autoClear, W = rt.width, cloudy = mat === this.solid && mat.uniforms.uCover.value > 0; r.autoClear = false;
    const run = (m, t) => { this.quad.material = m; r.setRenderTarget(t); r.render(this.bakeScene, this.flat); }, raw = (m, t) => { if (t.width < W || t.height < h) t.setSize(Math.max(t.width, W), Math.max(t.height, h)); t.viewport.set(0, -y0, W, rt.height); t.scissorTest = true; t.scissor.set(0, 0, W, h); run(m, t); };
    raw(mat, this.raws[0]); if (cloudy) raw(this.deck, this.raws[1]); this.join.uniforms.uDeck.value = mat === this.gas ? -1 : cloudy ? 1 : 0; this.join.uniforms.uFrom.value = y0;
    rt.scissorTest = true; rt.scissor.set(0, y0, W, h); if (last) rt.textures.forEach((x) => { x.generateMipmaps = true; }); run(this.join, rt); r.setRenderTarget(old); r.autoClear = auto;
  }
  /** Mapa pronto do corpo; pede um maior se o corpo ocupa mais pixels do que o mapa tem. */
  mapFor(b, radius) {
    let e = this.maps.get(b.id); if (!e) this.maps.set(b.id, e = { W: 0, rt: null, job: null }); else { this.maps.delete(b.id); this.maps.set(b.id, e); }
    const top = this.quality < 0.6 ? 1024 : this.quality > 1.5 ? 4096 : 2048, want = Math.min(top, radius < 34 ? 256 : radius < 170 ? 1024 : radius < 400 ? 2048 : 4096); if (e.W < want && (!e.job || e.job.W < want)) { e.job?.rt?.dispose(); e.job = { W: want, y: 0, rt: null }; }
    e.want = radius; e.seen = this.tick; return e;
  }
  /** Quantos corpos na tela ainda esperam o mapa que pediram. */
  get pending() { return this.terrain.waiting + this.shown.filter((b) => this.maps.get(b.id)?.job).length; }
  bake() { // um corpo por vez, o maior na tela primeiro; os mapas pequenos saem no mesmo quadro
    let best = null, body = null; for (const b of this.shown) { const e = this.maps.get(b.id); if (e?.job && e.seen === this.tick && (!best || (best.rt && !e.rt) || (!!best.rt === !!e.rt && e.want > best.want))) { best = e; body = b; } }
    let left = 3; while (best && left-- > 0) {
      const j = best.job, m = this.dressBake(body, best.rt || j.W <= 256 ? j.W : 256); if (!m) return;
      if (!best.rt) { const W = Math.min(256, j.W), rt = this.target(W, true, body); this.strip(rt, m, 0, W / 2, true); best.rt = rt; best.W = W; if (j.W <= W) best.job = null; best = null; for (const b of this.shown) { const e = this.maps.get(b.id); if (e?.job && !e.rt && e.seen === this.tick) { best = e; body = b; break; } } continue; }
      j.rt ??= this.target(j.W, true, body); const H = j.W / 2, h = Math.min(H - j.y, Math.max(8, Math.round((j.W > 3000 ? 12 : j.W > 1500 ? 24 : 64) * Math.min(1, this.quality) * this.pace))); this.strip(j.rt, m, j.y, h, j.y + h >= H); j.y += h;
      if (j.y >= H) { best.rt.dispose(); best.rt = j.rt; best.W = j.W; best.job = null; } return;
    }
    for (const [k, e] of this.maps) if (e.W > 2048 && e.seen !== this.tick) { e.rt?.dispose(); e.job?.rt?.dispose(); e.big?.rt.dispose(); this.maps.delete(k); } // os maiores ocupam muita memória: só ficam enquanto o corpo está à vista
    while (this.maps.size > 26) { const [k, e] = this.maps.entries().next().value; if (e.seen === this.tick) break; e.rt?.dispose(); e.job?.rt?.dispose(); e.big?.rt.dispose(); this.maps.delete(k); }
  }
  ringOf(b) { let t = this.rings.get(b.id); if (!t) this.rings.set(b.id, t = ringTexture(b.rings)); return t; }

  // ---- Um corpo ----
  /** Uniforms que não mudam de quadro para quadro. */
  dress(mat, b) {
    const { look: o, air } = visual(b), u = mat.uniforms; mat.owner = b.id; const base = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...b.quat))).transpose(); mat.inv = base;
    if (o.mode === 'rock') {
      const r = makeRng(hash(b.seed, 0x5eed)), top = b.axes ? Math.max(...b.axes) : 1.15, ax = b.axes ?? [1.15, 1, 0.9], s = b.shape ?? {}; u.uSeed.value.set(r() * 40, r() * 40, r() * 40); u.uAx.value.set(...ax.map((x) => x / top)); o.pal.forEach((c, i) => u[`uP${i}`].value.copy(lin(c)));
      u.uRough.value = o.rough; u.uCrater.value = o.crater; u.uBoulder.value = o.boulder; u.uBilobe.value = s.bilobe ?? o.bilobe ?? 0; u.uRavioli.value = o.ravioli ?? 0; u.uTopShape.value = s.top ? 1 : 0; u.uBend.value = s.bend ?? 0; u.uSpec.value = o.spec ?? 0;
      const l = o.marks.slice(0, 4); u.uMarks.value = l.length; l.forEach((k, i) => { const d = dirAt(k.lat, k.lon), c = lin(k.col ?? o.pal[2]); u.uMark.value[i].set(d.x, d.y, d.z, k.r); u.uMarkC.value[i].set(c.x, c.y, c.z, k.type); }); return;
    }
    const gas = o.mode === 'gas', c = o.clouds; u.uFlat.value = b.flat ?? 0; u.uGas.value = gas ? 1 : 0; u.uSpec.value = o.spec ?? 0; u.uDetail.value = gas ? 0 : 1; u.uBands.value = o.bands ?? 0; u.uFlow.value = gas ? 0.05 : 0;
    const T = b.Teq ?? b.T, hot = lin('#ff5a14').lerp(lin('#ffd08a'), clamp((T - 1500) / 1800)); u.uGlowCol.value.copy(o.aurora ? lin(o.aurora) : gas ? hot : o.extra ? lin('#ffc36b') : lin(o.glowCol ?? '#ff5a12')); u.uGlow.value = o.aurora ? 0.55 : gas ? 1.5 * (o.glow ?? 0) : o.extra ? 1.1 : o.lava || o.volc ? 3.2 : 0; u.uNight.value = o.extra || o.aurora ? 1 : 0; u.uDay.value = gas ? o.day ?? 0 : 0;
    u.uCloudH.value = u.uDeckH.value = c?.cover > 0 ? c.height : 0; u.uHighH.value = 0; if (layered(b)) { u.uHighH.value = c.height; u.uDeckH.value = c.height * 0.32; } u.uCloudFull.value = c?.style ? 1 : 0; u.uCloudCol.value.copy(lin(c?.col ?? '#ffffff')); u.uCloudDark.value.copy(lin(c?.dark ?? '#dddddd'));
    u.uH.value = air?.H ?? 0; u.uTop.value = air ? air.H * 9 : 0; u.uRay.value.set(...(air?.ray ?? [0, 0, 0])); u.uMie.value = air?.mie ?? 0; u.uDust.value = air?.dust ?? 0; u.uHaze.value.set(...(air?.haze ?? [1, 1, 1]));
    if (b.rings) { u.uRing.value = this.ringOf(b); u.uRingR.value.set(b.rings.in, b.rings.out, b.rings.alpha, 0); } else u.uRingR.value.set(0, 0, 0, 0);
  }
  reachOf(b) { const { air, look } = visual(b); return Math.max(look.mode === 'rock' ? 1.2 : 1 + (air ? air.H * 9 : 0), b.rings ? b.rings.out : 0); }

  /** @param e { b, rel, d } @param L { sunRel(b), color, size } */
  draw(mesh, e, cam, L, { px, time, fade = 1, sun = null, low = false }) {
    const { b, rel, d } = e, mat = mesh.material, u = mat.uniforms, R = b.R, E = this.reachOf(b); if (mat.owner !== b.id) this.dress(mat, b);
    const a = sun ? 0 : angleOf(b), inv = this.tmp ??= new THREE.Matrix3(), c = Math.cos(a), s = Math.sin(a); inv.set(c, s, 0, -s, c, 0, 0, 0, 1).multiply(mat.inv);
    u.uCam.value.set(-rel[0] / R, -rel[1] / R, -rel[2] / R).applyMatrix3(inv); u.uCamRot.value.copy(inv).multiply(this.camRot ??= new THREE.Matrix3()); const t = Math.tan(cam.fov * RAD / 2), tx = t * cam.aspect; u.uTan.value.set(tx, t);
    const v = this.v ??= V3(); v.set(...rel).applyQuaternion(this.camInv ??= new THREE.Quaternion()); const side = (p, z, lim) => { const h = Math.hypot(p, z); if (low || h <= E * R) return [-1, 1]; const m = Math.atan2(p, -z), w = Math.asin(E * R / h) * 1.02, lo = m - w, hi = m + w, q = Math.PI / 2 - 0.01; if (lo > q || hi < -q) return null; return [Math.max(-1, Math.tan(Math.max(-q, lo)) / lim), Math.min(1, Math.tan(Math.min(q, hi)) / lim)]; };
    const X = side(v.x, v.z, tx), Y = side(v.y, v.z, t); mesh.visible = !!X && !!Y && X[0] < X[1] && Y[0] < Y[1] && (low || !(v.z > E * R)); if (!mesh.visible) return false; const pad = 2 / px; u.uRect.value.set(X[0] - pad, Y[0] - pad, X[1] + pad, Y[1] + pad);
    const lamp = sun ? L : this.lampOf(b, L), S = sun ?? L.star.map((x, i) => x + b.h.sun.d[i] - rel[i]), sd = Math.hypot(...S); u.uSun.value.set(S[0] / sd, S[1] / sd, S[2] / sd).applyMatrix3(inv); u.uSunCol.value.copy(lamp.color); u.uSunSize.value = sun ? 0.005 : clamp(lamp.size / sd, 0.0005, 0.35); u.uPx.value = px; u.uFade.value = fade; u.uTime.value = time % 9000; u.uAmb.value = lamp.dark ? 0.05 : 0.006;
    const occ = u.uOcc.value; let n = 0; if (!sun) for (const o of this.neighbours(b)) { if (n > 3) break; const r = o.d.map((x, i) => (x - b.d[i]) / R); v.set(...r).applyMatrix3(inv); occ[n++].set(v.x, v.y, v.z, o.R / R); } while (n < 4) occ[n++].set(0, 0, 0, 0);
    if (u.uT0) { const m = this.maps.get(b.id); if (!m?.rt) { mesh.visible = false; return false; } u.uT0.value = m.rt.textures[0]; u.uT1.value = m.rt.textures[1]; u.uT2.value = m.rt.textures[2] ?? this.blank; u.uW.value = m.W; u.uCloudSpin.value = b.locked ? 0 : this.winds.get(b.id) ?? 0; }
    return true;
  }
  /** Luz do anfitrião de um corpo. Em volta de um buraco negro sem disco só há a claridade tênue das estrelas, reforçada para se ver a forma do mundo. */
  lampOf(b, L) {
    const { s } = b.h.sun; let e = L.lamps.get(s); if (e) return e; const tint = starColor(s.T, s.kind), k = L.sol ? 0 : 0.42, dark = s.kind === 'bh' && !s.acc && !(b.h.extra > 1e-4);
    L.lamps.set(s, e = { dark, size: s.R * RSUN_LY, color: dark ? V3().set(0.05, 0.06, 0.09) : V3().set(...tint.map((x) => (1 - k + k * x) * 1.32)) }); return e;
  }
  /** Quem pode fazer sombra neste corpo: o planeta dele, irmãs e as próprias luas maiores. */
  neighbours(b) { return (b.shaders ??= [b.parent, ...(b.parent?.moons ?? b.moons)].filter((o) => o && o !== b && o.R > b.R * 0.02).sort((p, q) => q.R - p.R).slice(0, 4)); }

  // ---- Sistema ----
  lineMaterial(color) { return new THREE.ShaderMaterial({ vertexShader: lineVert, fragmentShader: lineFrag, ...ADD, uniforms: { uFrom: val(V3()), uCol: val(V3().set(...color)), uA: val(0) } }); }
  beltMaterial(tint, r) { return new THREE.ShaderMaterial({ vertexShader: beltVert, fragmentShader: beltFrag, ...ADD, uniforms: { uFrom: val(V3()), uTint: val(V3().set(...tint)), uDpr: val(1), uSunR: val(r), uA: val(0) } }); }
  enter(sys) {
    if (this.system === sys) return; this.system = sys; for (const c of this.group.children.slice()) { this.group.remove(c); c.geometry.dispose(); c.material.dispose(); } this.orbits = []; this.belts = []; this.duo = []; for (const m of [...this.balls, ...this.rocks]) m.visible = false; this.near = []; this.closest = null; if (!sys) { this.dots.visible = false; return; }
    const color = { planet: [0.42, 0.72, 0.58], dwarf: [0.55, 0.5, 0.38], moon: [0.4, 0.5, 0.62], asteroid: [0.45, 0.4, 0.34], comet: [0.35, 0.5, 0.6] };
    for (const b of sys.bodies) {
      const N = b.kind === 'planet' ? 320 : 160, p = new Float32Array((N + 1) * 3), t = new Float32Array(N + 1), k = b.orbit.a * AU_LY, o0 = orbitPoint(b.orbit, b.orbit.E);
      for (let i = 0; i <= N; i++) { const s = i / N * 2 - 1, E = b.orbit.E + Math.PI * (0.25 * s + 0.75 * s ** 3), q = orbitPoint(b.orbit, E); for (let j = 0; j < 3; j++) p[i * 3 + j] = (q[j] - o0[j]) * k; t[i] = Math.max(0, -s); } // pontos relativos ao corpo e mais densos perto dele
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aT', new THREE.BufferAttribute(t, 1));
      const l = new THREE.Line(g, this.lineMaterial(color[b.kind])); l.frustumCulled = false; l.renderOrder = 1080; l.visible = false; l.body = b; this.orbits.push(l); this.group.add(l);
    }
    if (sys.pair) { // as duas estrelas em torno do baricentro
      const { a, b, orbit: o, sep, d } = sys.pair, m = a.s.m + b.s.m, N = 320; for (const [k, at] of [[-b.s.m / m, [0, 0, 0]], [a.s.m / m, d]]) {
        const p = new Float32Array((N + 1) * 3), t = new Float32Array(N + 1), q0 = orbitPoint(o, o.E), K = k * sep * AU_LY; for (let i = 0; i <= N; i++) { const s = i / N * 2 - 1, q = orbitPoint(o, o.E + Math.PI * (0.25 * s + 0.75 * s ** 3)); for (let j = 0; j < 3; j++) p[i * 3 + j] = (q[j] - q0[j]) * K; t[i] = Math.max(0, -s); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aT', new THREE.BufferAttribute(t, 1)); const l = new THREE.Line(g, this.lineMaterial([0.95, 0.74, 0.42])); Object.assign(l, { frustumCulled: false, renderOrder: 1080, visible: false, at, alpha: 0, size: sep * AU_LY }); this.duo.push(l); this.group.add(l);
      }
    }
    sys.belts.forEach((belt, i) => {
      const r = makeRng(hash(sys.star.seed, i, 0xbe17)), N = Math.round(belt.n * (this.rocky ?? 1)), p = new Float32Array(N * 3), dat = new Float32Array(N * 2), f = sys.frame, arc = belt.arcs && Math.atan2(...['y', 'x'].map((k) => belt.arcs[0].d.reduce((s, x, j) => s + x * f[k][j], 0)));
      for (let n = 0; n < N; n++) { const a = belt.arcs ? arc + (n & 1 ? 1 : -1) * belt.arcs[1] * RAD + r.gauss() * 0.16 : r() * Math.PI * 2, q = (belt.in + (belt.out - belt.in) * (r() + r()) / 2) * AU_LY, z = r.gauss() * belt.thick * 0.45 * q, x = Math.cos(a) * q, y = Math.sin(a) * q; for (let j = 0; j < 3; j++) p[n * 3 + j] = f.x[j] * x + f.y[j] * y + f.z[j] * z; dat[n * 2] = r(); dat[n * 2 + 1] = r() ** 6; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aData', new THREE.BufferAttribute(dat, 2));
      const m = new THREE.Points(g, this.beltMaterial(belt.tint, belt.out * AU_LY)); m.frustumCulled = false; m.renderOrder = 1079; m.belt = belt; this.belts.push(m); this.group.add(m);
    });
  }

  /**
   * @param host { s, rel, d } estrela do sistema onde a nave está, ou null
   * @returns lista de esferas desenhadas, da mais distante à mais próxima, para a ordem de pintura
   */
  update(host, cam, { px, dpr, dt, time, light, ref, selected, trip, ship, w, h }) {
    const sys = host && systemOf(host.s); this.host = host; this.tick = (this.tick ?? 0) + 1; const live = sys?.alive && host.d < Math.max(sys.radius * 60, 0.002); this.enter(live ? sys : null); this.shown = []; this.size = 0; if (!live) { this.terrain.update(null); return []; }
    this.camRot = new THREE.Matrix3().setFromMatrix4(cam.matrixWorld); this.camInv = cam.quaternion.clone().invert(); const st = host.s, L = { star: host.rel, sol: st.id.endsWith('*sol'), lamps: new Map() };
    const near = this.near = sys.bodies.map((b) => { const rel = ship.vectorTo(b), d = Math.hypot(...rel); return { b, rel, d, r: b.R / d * px }; }); let first = null; for (const e of near) if (!first || e.d / e.b.R < first.d / first.b.R) first = e; this.closest = first; this.glare = this.dazzle(host.rel); // sem passar pela estrela: host.rel erra dezenas de quilômetros, mais que um asteroide inteiro
    // Pontos
    const P = this.dots.geometry.attributes; let n = 0;
    for (const e of near) { const { b, rel, d } = e, w = visual(b), c = (w.dot ??= lin(w.look.pal[2])), m = Math.max(c.x, c.y, c.z), { s: lit, d: at } = b.h.sun, vis = lit.L, from = [b.d[0] - at[0], b.d[1] - at[1], b.d[2] - at[2]], toStar = Math.hypot(...from), cos = (rel[0] * from[0] + rel[1] * from[1] + rel[2] * from[2]) / (d * toStar), phase = 0.06 + 0.94 * ((1 + cos) / 2) ** 1.5, big = b.kind === 'planet' ? 3 : 1; if (n >= DOTS) break;
      P.position.setXYZ(n, ...rel); P.aColor.setXYZ(n, 0.35 + 0.65 * c.x / m, 0.35 + 0.65 * c.y / m, 0.35 + 0.65 * c.z / m); P.aData.setXY(n, Math.max(vis * (b.A ?? 0.2) * (b.R / toStar) ** 2 / 2 * phase * big, ref * d * d * (b.kind === 'planet' ? 0.5 : b.kind === 'dwarf' ? 0.02 : 0.002) * smooth(sys.radius * 14, sys.radius * 2, host.d)), b.R / RSUN_LY * 1.6); n++; }
    for (const a of Object.values(P)) a.needsUpdate = true; this.dots.geometry.setDrawRange(0, n); this.dots.visible = true; const U = this.dots.material.uniforms; U.uPx.value = px; U.uRef.value = ref; U.uFade.value = light * smooth(sys.radius * 50, sys.radius * 8, host.d); U.uDpr.value = dpr;
    // Órbitas e cinturões
    const inside = smooth(sys.radius * 9, sys.radius * 3, host.d), hub = first && first.d < first.b.R * 600 ? first.b.parent ?? first.b : selected?.system === sys && (selected.parent ?? selected);
    for (let i = 0; i < this.orbits.length; i++) { const l = this.orbits[i], b = l.body, e = near[i], big = e.r / px; let a = 0; if (this.lines && inside > 0) { if (b.kind === 'moon') a = hub === b.parent && (b === selected || b.cls !== 'captured') ? 0.55 * smooth(1.2, 0.2, b.orbit.a * AU_LY * 0.02 / e.d) * smooth(b.orbit.a * AU_LY * 60, b.orbit.a * AU_LY * 12, e.d) : 0; else a = b.kind === 'planet' ? 0.75 : b === selected ? 0.8 : b.kind === 'dwarf' && !hub ? 0.16 : 0; if (b.group === 'Cometas' && b !== selected) a = 0; a *= smooth(0.25, 0.02, big) * inside * (first.b !== b && first.d < first.b.R * 12 ? 0.35 : 1) * (trip ? 0.7 : 1); }
      l.alpha = (l.alpha ?? 0) + (a - (l.alpha ?? 0)) * Math.min(1, dt * 5); l.visible = l.alpha > 0.004; if (l.visible) { l.material.uniforms.uFrom.value.set(...e.rel); l.material.uniforms.uA.value = l.alpha * 0.55; } }
    for (const m of this.belts) { const u = m.material.uniforms; const c = m.belt.d ?? [0, 0, 0]; u.uFrom.value.set(host.rel[0] + c[0], host.rel[1] + c[1], host.rel[2] + c[2]); u.uDpr.value = dpr; u.uA.value = 0.42 * smooth(m.belt.out * AU_LY * 30, m.belt.out * AU_LY * 5, host.d) * light; m.visible = u.uA.value > 0.004; }
    for (const l of this.duo) { l.alpha += ((this.lines ? 0.6 * inside * smooth(l.size * 0.02, l.size * 0.3, Math.min(host.d, Math.hypot(...host.rel.map((x, i) => x + sys.pair.d[i])))) : 0) - l.alpha) * Math.min(1, dt * 5); l.visible = l.alpha > 0.004; if (l.visible) { l.material.uniforms.uFrom.value.set(host.rel[0] + l.at[0], host.rel[1] + l.at[1], host.rel[2] + l.at[2]); l.material.uniforms.uA.value = l.alpha * 0.55; } }
    // Esferas: as maiores na tela, com mapa próprio
    const drawn = near.filter((e) => e.r * this.reachOf(e.b) > DISC).sort((a, b) => b.r - a.r), balls = [], rocks = []; for (const e of drawn) { const rock = visual(e.b).look.mode === 'rock'; if (rock ? rocks.length < ROCKS : balls.length < POOL) (rock ? rocks : balls).push(e); }
    for (const e of balls) { this.shown.push(e.b); this.mapFor(e.b, e.r); } this.bake(); const out = [];
    this.balls.forEach((m, i) => { const e = balls[i]; if (!e) { m.visible = false; return; } const low = e === first && e.d < e.b.R * 1.2, seen = this.draw(m, e, cam, L, { px, time, low, fade: smooth(DISC, 1.8, e.r * (e.b.rings ? 1.6 : 1)) });
      if (e === first) this.ground(e, m, seen, out, cam, { dt, px, w, h, ship }); if (seen) { if (m.visible) out.push({ mesh: m, d: e.d }); this.size = Math.max(this.size, e.r); } });
    if (!balls.includes(first) && !rocks.includes(first)) this.terrain.update(null);
    this.rocks.forEach((m, i) => { const e = rocks[i]; if (!e) { m.visible = false; return; } const seen = this.draw(m, e, cam, L, { px, time, low: e === first && e.d < e.b.R * 1.9, fade: smooth(DISC, 1.8, e.r) }); if (e === first) this.ground(e, m, seen, out, cam, { dt, px, w, h, ship }); if (seen && m.visible) out.push({ mesh: m, d: e.d }); });
    return out;
  }

  /** O chão do corpo mais próximo, que toma o lugar da esfera conforme a nave desce. */
  ground(e, ball, seen, out, cam, view) {
    const o = visual(e.b).look, u = ball.material.uniforms, rock = o.mode === 'rock'; if (!rock) u.uGone.value = 0; if (o.mode === 'gas') u.uFlow.value = 0.05 * smooth(0.12, 0.45, e.d / e.b.R - 1); /* de perto, o vento das faixas é o das nuvens */ if (!seen && !(e.d < e.b.R * (rock ? 1.9 : 1.2))) { if (this.terrain.body && this.terrain.body !== e.b) this.terrain.update(null); return; }
    if (!rock && !u.uT0.value) return; const cover = this.terrain.update(e, cam, { ...view, ball: ball.material, image: (o.extra ?? o.map) && this.image(o.extra ?? o.map), dress: (U, spec) => {
      for (const [k, v] of Object.entries({ uSea: o.sea, uTall: spec.tall, uFreq: o.freq, uIce: o.ice, uEye: o.eye, uReal: o.extra ? 1 : 0 })) U[k].value = v; for (const [k, c] of Object.entries({ uSeaCol: o.seaCol, uShelf: o.shelf, uP2: o.pal[2], uP3: o.pal[3] })) U[k].value.copy(lin(c)); U.uSeed.value.set(...spec.S); return { stone: lin(b0(e.b) ? '#7d7870' : o.pal[1]), veg: lin(o.vegCol) };
    } }); if (!cover) return;
    out.push({ mesh: cover, d: e.d * 0.9999 }); if (this.terrain.storm.drops.visible) out.push({ mesh: this.terrain.storm.drops, d: e.d * 0.9998 }); if (this.terrain.alpha >= 1) { if (!rock) u.uGone.value = 1; ball.visible = !rock && !!e.b.rings; }
  }
  /** Ar em volta da nave: { air, thick: quanto resta acima dela, up, x: raios de curvatura em alturas do ar }, ou null no vácuo. */
  aloft() {
    const c = this.closest, air = c && visual(c.b).air; if (!air) return null; const r = c.d / c.b.R, h = (r - 1) / air.H; return h > 9 ? null : { air, thick: Math.exp(-Math.max(0, h)), up: c.rel.map((x) => -x / c.d), x: r / air.H, b: c.b, rel: c.rel };
  }
  /** Cor que o ar dá a uma estrela vista na direção `rel`: vermelha no poente. O brilho total quem tira é o céu, ao cobri-la. */
  through(rel) {
    const a = this.aloft(); if (!a) return [1, 1, 1]; const d = Math.hypot(...rel), c = Math.max(0, rel.reduce((s, x, i) => s + x * a.up[i], 0) / d), k = Math.sqrt(1.5708 * a.x), way = a.thick * k / ((k - 1) * c + 1), T = a.air.ray.map((x) => Math.exp(-(x + a.air.mie * 1.1) * way)), m = (T[0] + T[1] + T[2]) / 3; return T.map((x) => x / Math.max(m, 1e-6));
  }
  /** Quanto o céu claro ofusca as estrelas, de 0 a 1. */
  dazzle(star) {
    const a = this.aloft(); if (!a || !star) return 0; const S = star.map((x, i) => x + a.b.h.sun.d[i] - a.rel[i]), c = S.reduce((s, x, i) => s + x * a.up[i], 0) / Math.hypot(...S), { ray, mie } = a.air; return 1 - Math.exp(-45 * ((ray[0] + ray[1] + ray[2]) / 3 + mie) * a.thick * smooth(-0.17, 0.1, c));
  }
  /** Avança a rotação dos corpos. Perto do chão ela desacelera, e a nave acompanha o solo. */
  turn(time, ship) {
    const dt = clamp(time - (this.then ?? time), 0, 0.1); this.then = time; if (!dt) return; const c = this.closest, low = c && ship.anchor === c.b.pos ? smooth(0.6, 0.2, c.d / c.b.R - 1) : 0;
    for (const { b } of this.near) if (!b.locked && visual(b).look.clouds) this.winds.set(b.id, ((this.winds.get(b.id) ?? 0) + dt * 0.0011 ** (1 - (b === c?.b ? low : 0)) * (15 / (b.R * LY_M)) ** (b === c?.b ? low : 0)) % (Math.PI * 2)); // de perto, um vento de 15 m/s
    for (const { b } of this.near) { const own = low && b === c.b ? low : 0, a = turnOf(b, dt, own); if (!a) continue; setAngle(b, angleOf(b) + a); if (own) ship.carry(b, a * own); }
  }

  /** Corpo sob o cursor. `project(x,y,z)` devolve [px, py] na tela ou null. H: pixels de tela por radiano. */
  pick(project, x, y, reach, H) {
    let best = null, score = Infinity; const weight = { planet: 0, moon: 5, dwarf: 5, asteroid: 9, comet: 9 };
    for (const e of this.near) { const q = project(...e.rel); if (!q) continue; const r = Math.min(e.b.R / e.d * H, 1e5), m = Math.hypot(q[0] - x, q[1] - y); if (m > Math.max(r, e.b.kind === 'planet' ? reach : reach * 0.6)) continue; const s = r > 14 && m < r ? -1e3 + e.d / 1e-4 : m + weight[e.b.kind]; if (s < score) { score = s; best = e.b; } }
    return best;
  }

  /** Retrato do corpo em um <canvas>, iluminado de lado. @returns falso se um mapa real ainda está chegando */
  thumbnail(b, canvas, studio) {
    const H = canvas.height, big = isPhoto(canvas), aspect = canvas.width / H, rock = visual(b).look.mode === 'rock', E = this.reachOf(b); let done = true;
    if (!rock) {
      let e = this.maps.get(b.id); if (!e?.rt) { const m = this.dressBake(b, 256), rt = m && this.target(256, true, b); if (!m) return false; this.strip(rt, m, 0, 128, true); this.maps.set(b.id, e = Object.assign(e ?? { job: null, seen: -1, want: 0 }, { W: 256, rt })); }
      if (big && e.W < 1024) { // a foto sai logo com o mapa pequeno e ganha nitidez em poucos quadros, sem travar a cena
        const m = this.dressBake(b, 1024), g = e.big ??= { rt: this.target(1024, true, b), y: 0 }, h = Math.min(512 - g.y, 64 * this.pace); if (!m) return false; this.strip(g.rt, m, g.y, h, g.y + h >= 512); g.y += h;
        if (g.y >= 512) { e.rt.dispose(); e.rt = g.rt; e.W = 1024; e.big = null; } else { done = false; if (canvas.dataset.early) return false; canvas.dataset.early = 1; }
      }
    }
    const cam = this.eye ??= new THREE.PerspectiveCamera(30, 1, 0.1, 10), base = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...b.quat))), up = V3().set(0, 0, 1).applyMatrix3(base), face = V3().set(b.locked && b.kind === 'moon' ? 1 : 0.95, b.locked && b.kind === 'moon' ? 0.15 : 0.3, b.rings ? 0.42 : 0.2).normalize().applyMatrix3(base); cam.aspect = aspect;
    const wide = b.rings?.alpha < 0.15 ? 1.4 : Math.min(E, 5), D = Math.max(big ? 1.2 : 1.35, big ? Math.max(wide * 0.5, wide * 1.06 / aspect) : wide) / Math.sin(13.5 * RAD), rel = face.clone().multiplyScalar(-D * b.R).toArray(); aim(cam, face, up);
    const right = V3().set(1, 0, 0).applyQuaternion(cam.quaternion), sun = face.clone().multiplyScalar(0.75).addScaledVector(right, -0.55).addScaledVector(V3().set(0, 1, 0).applyQuaternion(cam.quaternion), 0.35).toArray();
    const mesh = this.portrait ??= {}, m = (mesh[rock] ??= new THREE.Mesh(this.quad.geometry, rock ? this.makeRock() : this.makeBall())); m.frustumCulled = false; const keep = [this.camRot, this.camInv]; this.camRot = new THREE.Matrix3().setFromMatrix4(cam.matrixWorld); this.camInv = cam.quaternion.clone().invert();
    const seen = this.draw(m, { b, rel, d: D * b.R }, cam, { color: V3().set(1.32, 1.32, 1.32), size: 0 }, { px: H / 2 / Math.tan(15 * RAD), time: 0, sun }); [this.camRot, this.camInv] = keep; if (!seen) return done;
    const scene = this.stage ??= new THREE.Scene(); scene.clear(); scene.add(m); studio.shoot(scene, cam, canvas, TONES.world, big ? b.seed : null); m.material.owner = null; return done;
  }
}
