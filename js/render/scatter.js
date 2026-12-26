// O que fica sobre o chão: pedras, cascalho, grama, a nave pousada, o veículo e as sombras deles. Tudo é desenhado no passe do terreno.
// O lugar e a forma vêm de js/planet/stones.js. O que aparece mora nos blocos do terreno, e chega e some junto com eles.
import * as THREE from 'three';
import { GRID } from '../planet/chunk.js';
import { PEBBLES, STRIDE, TIERS } from '../planet/stones.js';
import { toSpace } from '../planet/spin.js';
import { hulls } from './models.js';
import { PARTS } from '../flight/hull.js';
import { castFrag, LEAST, grassFrag, grassVert, hullVert, objectFrag, pebbleVert, stoneVert } from './glsl-scatter.js';

const val = (value) => ({ value }), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = GRID + 1, SHADOW = 2048, NEAR = 26, FAR = 230;  // pontos de cada mapa de sombra; metade do lado deles, em metros
const GRASS = 13, LUSH = 9, STONY = 32, PAD = 3;          // tufos por metro quadrado; até onde a grama tem a densidade toda; alcance do cascalho; folga na borda dos mapas
const OWN = { uOrigin: 'v', uLocal: 'v', uAt: 'v', uClear: 'q', uSharp: 9, uRange: 1, uGrow: 1 };

/** Esfera de poucos triângulos, com os vértices partilhados. */
function ball(n) {
  const g = new THREE.IcosahedronGeometry(1, n).attributes.position, keys = new Map(), pos = [], index = []; for (let i = 0; i < g.count; i++) { const p = [g.getX(i), g.getY(i), g.getZ(i)], k = p.map((x) => Math.round(x * 1e4)).join(); if (!keys.has(k)) { keys.set(k, pos.length / 3); pos.push(...p); } index.push(keys.get(k)); }
  return { pos: new THREE.BufferAttribute(new Float32Array(pos), 3), index: new THREE.BufferAttribute(new Uint16Array(index), 1) };
}
/** Um tufo de `n` lâminas com `k` dobras cada. */
function tuft(n, k) {
  const P = [], I = []; for (let b = 0; b < n; b++) { const o = P.length / 3; for (let i = 0; i < k; i++) P.push(-1, i / k, b, 1, i / k, b); P.push(0, 1, b); for (let i = 0; i < k - 1; i++) { const a = o + i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const a = o + (k - 1) * 2; I.push(a, a + 1, a + 2); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aBlade', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('position', g.attributes.aBlade); g.setIndex(I); return g;
}

export class Scatter {
  /** @param ground, rock materiais do chão, de mundos redondos e de corpos irregulares */
  constructor(renderer, ground, rock) {
    this.renderer = renderer; this.quality = 1; this.near = []; this.props = []; this.pool = []; this.used = 0; this.shadow = this.room(); this.cast = new THREE.Scene(); this.cast.matrixWorldAutoUpdate = false; this.eye = new THREE.Camera(); this.balls = [ball(3), ball(1), ball(0)];
    const G = ground.uniforms, own = () => Object.fromEntries(Object.entries(OWN).map(([k, t]) => [k, val(t === 'v' ? new THREE.Vector3() : t === 'q' ? new THREE.Vector4() : t)])); this.shade = { uShadow: val(this.shadow.depthTexture), uShA: val(new THREE.Matrix3()), uShO: val(new THREE.Vector4()), uShR: val(new THREE.Vector3(NEAR, FAR, 0)), uSlot: val(new THREE.Vector3()) };
    for (const m of [ground, rock]) for (const k of ['uShadow', 'uShA', 'uShO', 'uShR']) m.uniforms[k] = this.shade[k];
    this.look = { uClear: val(new THREE.Vector4()), uClearF: val(new THREE.Vector3(1, 0, 0)), uSharp: val(9), uStone: val(new THREE.Vector3(0.3, 0.3, 0.3)), uOwn: val(0) }; const field = () => ({ uField: val(null), uSub: val(new THREE.Vector4()), uSalt: val(0) });
    const rig = () => ({ uPose: val(new Float32Array(9 * PARTS)), uMove: val(new Float32Array(3 * PARTS)) }), mat = (vertexShader, fragmentShader, base, more, opts) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...base, ...own(), ...this.look, ...more }, ...opts }), on = { ball: G, rock: rock.uniforms }, cast = { ...this.shade, uPx: G.uPx };
    this.mats = Object.fromEntries(['ball', 'rock'].map((m) => [m, { stone: mat(stoneVert(m), objectFrag[m].stone, on[m]), pebble: mat(pebbleVert(m), objectFrag[m].stone, on[m], field()), hull: mat(hullVert(m), objectFrag[m].hull, on[m], rig()) }]));
    this.casts = { stone: mat(stoneVert('cast'), castFrag, cast), pebble: mat(pebbleVert('cast'), castFrag, cast, field()), hull: mat(hullVert('cast'), castFrag, cast, rig()) };
    this.grass = mat(grassVert, grassFrag, G, { ...field(), uTall0: val(0.45), uWindK: val(0), uWindTo: val(new THREE.Vector3(1, 0, 0)), uFull: val(LUSH), uWide: val(1), uVegCol: val(new THREE.Vector3(0.05, 0.12, 0.03)) }, { side: THREE.DoubleSide }); this.tufts = [tuft(9, 3), tuft(5, 1)];
    this.gravel = [1, 2].map((i) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', this.balls[i].pos); g.setIndex(this.balls[i].index); return g; });
  }
  /** Rocha irregular troca de material conforme o corpo: os números dele mudam de dono. */
  adopt(rock) { for (const m of Object.values(this.mats.rock)) for (const k of Object.keys(rock.uniforms)) if (!(k in OWN)) m.uniforms[k] = rock.uniforms[k]; }
  /** Novo corpo. @param look { uStone, uOwn, uVegCol } */
  use(spec, b, look) { this.spec = spec; this.body = b; this.kind = spec.rock ? 'rock' : 'ball'; this.look.uSharp.value = spec.stones?.sharp ?? 9; this.look.uOwn.value = spec.stones?.own ?? 0; if (look) { this.look.uStone.value.copy(look.stone); this.grass.uniforms.uVegCol.value.copy(look.veg); } this.grass.uniforms.uTall0.value = 0.46 * clamp((b.gravity ?? 1) ** -0.4, 0.6, 1.5); }

  // ---- Blocos ----
  /** Um bloco novo chegou dos processos paralelos. */
  add(n) {
    const { stones: A, field: F } = n.c; if (A) {
      const buf = new THREE.InstancedInterleavedBuffer(A, STRIDE, 1), at = (g) => { for (const [k, s, o] of [['sPos', 3, 0], ['sQuat', 4, 3], ['sSize', 4, 7], ['sD', 1, 11]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, s, o)); return g; };
      n.stones = { A, count: A.length / STRIDE, geo: this.balls.slice(0, 2).map((s) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', s.pos); g.setIndex(s.index); return at(g); }), top: A[11] };
    }
    if (F) { const t = n.field = new THREE.DataTexture(F, V, V, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; n.cover = [0, 0]; for (let i = 3; i < F.length; i += 4) { n.cover[0] = Math.max(n.cover[0], Math.floor(F[i])); n.cover[1] = Math.max(n.cover[1], F[i] % 1); } }
  }
  revive() { this.renderer.initRenderTarget(this.shadow); }
  drop(n) { n.stones?.geo.forEach((g) => g.dispose()); n.field?.dispose(); n.stones = n.field = null; }

  // ---- Quadro ----
  /** Malha emprestada para este quadro. `set` ajusta os números logo antes do desenho. */
  mesh(geometry, material, set) {
    const m = this.pool[this.used] ??= Object.assign(new THREE.Mesh(), { frustumCulled: false, matrixAutoUpdate: false, matrixWorldAutoUpdate: false }); this.used++; m.geometry = geometry; m.material = material; m.onBeforeRender = (r, s, c, g, mat) => { set(mat.uniforms, g); mat.uniformsNeedUpdate = true; }; return m;
  }
  /**
   * Monta o que aparece neste quadro.
   * @param T terreno: eye, core, axes, world, clock, reach @param beds blocos em volta da nave que levam pedras ou grama @param sight(x, y, z, raio) está na tela?
   * @returns malhas na ordem de desenho, das que tapam mais para as que tapam menos
   */
  gather(T, beds, sight, { px, clear, props, wind }) {
    this.used = 0; const { spec, quality: q } = this, mats = this.mats[this.kind], out = [], shade = [], place = (m, at) => { m.matrixWorld.copy(T.world); m.matrixWorld.setPosition(...toSpace(T.axes, at)); return m; }; this.near = []; this.px = px;
    if (clear) { this.look.uClear.value.set(...clear.at.map((x, i) => x - T.eye[i]), clear.r); this.look.uClearF.value.set(...clear.ahead); } else this.look.uClear.value.w = 0; this.clear = clear;
    for (const p of props) { // nave e veículo
      const at = p.at.map((x, i) => x - T.eye[i]), set = (u) => { u.uPose.value = p.pose; u.uMove.value = p.move; u.uAt.value.set(...at); u.uOrigin.value.set(...p.at.map((x, i) => x + T.core[i])); u.uLocal.value.set(...p.at.map((x) => ((x % 1024) + 1024) % 1024)); };
      if (sight(...at, p.r)) out.push(place(this.mesh(p.geometry, mats.hull, set), at)); shade.push({ at, r: p.r, big: 9, make: () => this.mesh(p.geometry, this.casts.hull, set) });
    }
    if (!spec.stones) return this.shadows(T, shade, out);
    for (const n of beds) {
      const o = n.c.origin, at = o.map((x, i) => x - T.eye[i]), d = Math.max(0, Math.hypot(...at) - n.c.rad), range = T.reach * n.side * 2 * (this.kind === 'rock' ? Math.hypot(...o) / spec.R : 1) * 0.95, base = (u) => { u.uOrigin.value.set(...o.map((x, i) => x + T.core[i])); u.uLocal.value.set(...o.map((x) => ((x % 1024) + 1024) % 1024)); u.uAt.value.set(...at); u.uGrow.value = smooth(0, 0.6, T.clock - n.since); }, S = n.stones;
      if (S && d < range) {
        this.near.push(n); let k = S.count; const least = d * LEAST[this.kind] / px; if (S.A[(k - 1) * STRIDE + 11] < least) { let a = 0, b = k; while (a < b) { const m = (a + b) >> 1; if (S.A[m * STRIDE + 11] >= least) a = m + 1; else b = m; } k = a; } // estão em ordem de tamanho: longe, só as grandes
        const set = (u, g) => { base(u); u.uRange.value = range; g.instanceCount = k; }, g = S.geo[d < S.top * (this.kind === 'rock' ? 7 : 26) ? 0 : 1]; if (k) { if (sight(...at, n.c.rad + S.top)) out.push(place(this.mesh(g, mats.stone, set), at)); shade.push({ at, r: n.c.rad + S.top, big: S.top, make: () => this.mesh(g, this.casts.stone, set) }); }
      }
      if (n.field && d < 140 && q > 0.35) this.parts(n, at, d, { base, place, sight, mats, out, shade, px, q, reach: T.reach });
    }
    if (wind) { const g = this.grass.uniforms; g.uWindTo.value.set(...wind.to); g.uWindK.value = clamp(wind.speed / 16, 0.04, 0.85); }
    out.sort((a, b) => a.rank - b.rank); return this.shadows(T, shade, out);
  }
  /** Grama e cascalho: o bloco se divide em pedaços, e cada um pede à placa só o que a distância dele deixa ver. */
  parts(n, at, d, { base, place, sight, mats, out, shade, px, q, reach }) {
    const stony = STONY * clamp(q, 0.45, 1), /* abaixo do Alto o cascalho vai menos longe: cada pedaço custa ao processador */ F = n.c.field, side = n.side, N = 4, s = side / N, r = s * 0.95, far = Math.min(120, reach * side * 1.3), salt = (n.x * 73 + n.y * 151 + n.f * 37) & 0xffff;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = (((j + 0.5) * GRID / N) * V + (i + 0.5) * GRID / N) * 4, p = [at[0] + F[o], at[1] + F[o + 1], at[2] + F[o + 2]], e = Math.max(0, Math.hypot(...p) - r), seen = e < far && sight(...p, r + 1); if (!seen && e > stony) continue;
      const sub = (u, full, range) => { base(u); u.uField.value = n.field; u.uSub.value.set(i / N, j / N, 1 / N, full); u.uSalt.value = (salt * 16 + j * 4 + i) & 0x7fffffff; u.uRange.value = range; };
      if (n.cover[1] > 0.02 && e < stony) { const full = s * s * PEBBLES * 0.46 * 3, k = Math.max(1, Math.round(full * Math.min(1, (0.07 * px / Math.max(0.5, e) / LEAST[this.kind]) ** 2.3))), set = (u, g) => { sub(u, full, stony); g.instanceCount = k; }; if (seen) { const m = place(this.mesh(this.gravel[e < 6 ? 0 : 1], mats.pebble, set), at); m.rank = e; out.push(m); } if (e < NEAR * 0.6 * clamp(q, 0.45, 1)) shade.push({ at: p, r, big: 0, make: () => this.mesh(this.gravel[1], this.casts.pebble, set) }); }
      if (n.cover[0] > 4 && seen) { const near = e < 16, dens = GRASS * clamp(q, 0.4, 1.4), full = s * s * dens, k = Math.round(full * Math.min(1, LUSH / Math.max(e, 0.1))), m = place(this.mesh(this.tufts[near ? 0 : 1], this.grass, (u, g) => { sub(u, full, far); u.uWide.value = (near ? 1 : 1.7) / Math.sqrt(clamp(q, 0.4, 1.4)); g.instanceCount = k; }), at); m.rank = e; if (k) out.push(m); }
    }
  }
  /** Dois mapas de sombra em volta da câmera, na direção do Sol. */
  shadows(T, list, out) {
    const { shade: u, renderer: R } = this, S = T.sun, on = this.quality > 0.55 && list.length > 0 && S.up > -0.02; const G = T.ball.uniforms, soft = (G.uH.value > 0 ? 0.84 : 0.985) * (1 - 0.8 * Math.max(G.uCloudFull.value, smooth(0.45, 0.9, T.clouds.on ? T.clouds.here.cloud : 0))); this.soft = this.soft === undefined ? soft : this.soft + (soft - this.soft) * 0.03; u.uShR.value.z = on ? smooth(-0.02, 0.03, S.up) * this.soft : 0; // o céu ilumina a sombra, e sob nuvens ela quase some
    for (const m of out) m.rank ??= 0; if (!on) return out;
    const t = this.shadow, z = S.dir, k = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], X = [k[1] * z[2] - k[2] * z[1], k[2] * z[0] - k[0] * z[2], k[0] * z[1] - k[1] * z[0]], l = Math.hypot(...X), x = X.map((v) => v / l), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    u.uShA.value.set(...x, ...y, ...z); const snap = (axis, r) => { const c = 2 * r / SHADOW, v = dot(T.eye, axis); return v - Math.floor(v / c) * c; }; // o mapa anda de ponto em ponto: a borda das sombras não treme
    const old = R.getRenderTarget(), auto = R.autoClear; R.autoClear = false; [NEAR, FAR].forEach((r, i) => {
      const a = snap(x, r), b = snap(y, r); u.uShO.value[i ? 'z' : 'x'] = a; u.uShO.value[i ? 'w' : 'y'] = b; u.uSlot.value.set(a, b, r); this.cast.clear();
      for (const c of list) if ((c.big > 0.6 || !i) && Math.max(Math.abs(dot(c.at, x)), Math.abs(dot(c.at, y))) < r + c.r + PAD && Math.abs(dot(c.at, z)) < 690) this.cast.add(c.make());
      t.viewport.set(i * SHADOW, 0, SHADOW, SHADOW); t.scissor.set(i * SHADOW, 0, SHADOW, SHADOW); R.setRenderTarget(t); R.clear(false, true, false); R.render(this.cast, this.eye);
    }); R.setRenderTarget(old); R.autoClear = auto; return out;
  }
  room() { const depthTexture = new THREE.DepthTexture(SHADOW * 2, SHADOW, THREE.UnsignedIntType); depthTexture.compareFunction = THREE.LessEqualCompare; depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter; const t = new THREE.WebGLRenderTarget(SHADOW * 2, SHADOW, { depthBuffer: true, depthTexture, format: THREE.RedFormat }); t.scissorTest = true; this.renderer.initRenderTarget(t); return t; } // existe desde o começo: sem um mapa de verdade ligado, a placa recusa o desenho do chão

  /** Ensaio do aquecimento: desenha de verdade uma pedra, cascalho, casco e grama, com sombra. Sem pixels na tela, o driver deixaria parte da compilação para a primeira vez, no meio de uma descida. */
  rehearse() {
    const R = this.renderer, cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100), scene = new THREE.Scene(), F = new Float32Array(V * V * 4); for (let i = 0; i < V * V; i++) F.set([(i % V) / GRID * 4 - 2, Math.floor(i / V) / GRID * 4 - 2, 0, 255.9], i * 4);
    const t = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(64, 64, THREE.UnsignedIntType) }), field = new THREE.DataTexture(F, V, V, THREE.RGBAFormat, THREE.FloatType), all = [...Object.values(this.mats.ball), ...Object.values(this.mats.rock), this.grass, ...Object.values(this.casts)], was = new Map(); field.needsUpdate = true;
    const put = (m, o) => { for (const [k, v] of Object.entries(o)) if (m.uniforms[k]) { const u = m.uniforms[k]; if (!was.has(u)) was.set(u, u.value?.clone && !u.value.isTexture ? u.value.clone() : u.value); if (u.value?.set && !u.value.isTexture && !ArrayBuffer.isView(u.value)) u.value.set(...[v].flat()); else u.value = v; } };
    const stone = new Float32Array([0, 0, 0, 0, 0, 0, 1, 0.5, 0.5, 0.5, 0.3, 1]), buf = new THREE.InstancedInterleavedBuffer(stone, STRIDE, 1), rock = this.balls.map((s) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', s.pos); g.setIndex(s.index); g.instanceCount = 1; for (const [k, s2, o] of [['sPos', 3, 0], ['sQuat', 4, 3], ['sSize', 4, 7], ['sD', 1, 11]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, s2, o)); return g; }), casing = hulls(), pose = new Float32Array(9 * PARTS).map((_, i) => (i % 9 % 4 ? 0 : 0.05)), move = new Float32Array(3 * PARTS);
    const draw = (m, g, to) => { put(m, { uAt: [0, 0, -4], uOrigin: [0, 0, 6e6], uLocal: [0, 0, 0], uClear: [0, 0, 0, 0], uRange: 100, uGrow: 1, uPx: 500, uFar: 24, uR: 6e6, uField: field, uSub: [0, 0, 1, 64], uSalt: 1, uFull: 1e3, uWide: 4, uSlot: [0, 0, 3], uPose: pose, uMove: move }); if (g.isInstancedBufferGeometry) g.instanceCount = Math.min(64, m === this.grass || !g.attributes.sPos ? 64 : 1); m.uniformsNeedUpdate = true; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.position.z = -4; scene.clear(); scene.add(o); R.setRenderTarget(to); R.render(scene, cam); };
    const old = R.getRenderTarget(); for (const set of Object.values(this.mats)) { for (const g of rock) draw(set.stone, g, t); for (const g of this.gravel) draw(set.pebble, g, t); for (const g of casing) draw(set.hull, g, t); } for (const g of this.tufts) draw(this.grass, g, t);
    this.shadow.viewport.set(0, 0, 64, 64); this.shadow.scissor.set(0, 0, 64, 64); for (const g of rock) draw(this.casts.stone, g, this.shadow); draw(this.casts.pebble, this.gravel[1], this.shadow); for (const g of casing) draw(this.casts.hull, g, this.shadow); R.setRenderTarget(this.shadow); R.clear(); R.setRenderTarget(old);
    for (const [u, v] of was) if (u.value?.copy && v && !v.isTexture) u.value.copy(v); else u.value = v; for (const m of all) m.uniformsNeedUpdate = true; rock.forEach((g) => g.dispose()); field.dispose(); t.dispose();
  }

  /** Materiais e formas para o aquecimento. */
  samples() {
    const one = (g, extra) => { const c = new THREE.InstancedBufferGeometry(); c.setAttribute('position', g.pos ?? g.attributes.position); c.setIndex(g.index); c.instanceCount = 1; for (const [k, n] of extra) c.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n).fill(0.5), n)); return c; }, stone = one(this.balls[2], [['sPos', 3], ['sQuat', 4], ['sSize', 4], ['sD', 1]]), hull = one(this.balls[2], [['normal', 3], ['aCol', 3], ['aMat', 2], ['aPart', 1]]), bare = one(this.balls[2], []), grass = one(this.tufts[1], [['aBlade', 3]]);
    return [...['ball', 'rock'].flatMap((k) => [[this.mats[k].stone, stone], [this.mats[k].pebble, bare], [this.mats[k].hull, hull]]), [this.casts.stone, stone], [this.casts.pebble, bare], [this.casts.hull, hull], [this.grass, grass]];
  }
}
