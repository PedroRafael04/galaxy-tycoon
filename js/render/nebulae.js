// Desenha as nebulosas da galáxia onde a nave está: todas como pontos, e as maiores no céu como volumes de gás.
// Os volumes são calculados em resolução reduzida, porque gás é difuso, e somados à cena logo depois das estrelas.
import * as THREE from 'three';
import { catalogOf, lookOf } from '../nebula/catalog.js';
import { REDDEN, dustOf, opticalDepth } from '../nebula/dust.js';
import { MAP, paintShape } from '../nebula/visual.js';
import { makeRng } from '../core/rng.js';
import { bakeVert } from './glsl.js';
import { farFrag, farVert, nebFrag, nebVert, overFrag } from './glsl-nebula.js';

const val = (value) => ({ value }), POOL = 7, step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PREMUL = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, transparent: true };

/** Ruído 3D que se repete sem emenda. Três canais independentes, cada um com três oitavas. */
function noiseTexture(S = 64) {
  const out = new Uint8Array(S ** 3 * 4), r = makeRng(0x4eb), base = [4, 8, 16];
  for (let c = 0; c < 3; c++) {
    const sum = new Float32Array(S ** 3); let lo = 9, hi = -9;
    base.forEach((N, o) => {
      const g = Float32Array.from({ length: N ** 3 }, () => r()), amp = [0.55, 0.3, 0.15][o], at = (x, y, z) => g[((z % N) * N + (y % N)) * N + (x % N)], f = S / N, I = [], W = [];
      for (let i = 0; i < S; i++) { const t = i / f, k = Math.floor(t), u = t - k; I.push(k); W.push(u * u * (3 - 2 * u)); }
      for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) {
        const a = I[z], b = I[y], w = W[z], v = W[y], row = (n) => (at(n, b, a) * (1 - v) + at(n, b + 1, a) * v) * (1 - w) + (at(n, b, a + 1) * (1 - v) + at(n, b + 1, a + 1) * v) * w, line = Array.from({ length: N + 1 }, (_, n) => row(n));
        for (let x = 0; x < S; x++) sum[(z * S + y) * S + x] += amp * (line[I[x]] + (line[I[x] + 1] - line[I[x]]) * W[x]);
      }
    });
    for (const v of sum) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < sum.length; i++) out[i * 4 + c] = 255 * (sum[i] - lo) / (hi - lo);
  }
  for (let i = 3; i < out.length; i += 4) out[i] = 255;
  const t = new THREE.Data3DTexture(out, S, S, S); t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export class Nebulae {
  constructor(renderer, scene) {
    this.renderer = renderer; this.noise = noiseTexture(); this.maps = new Map(); this.live = new Map(); this.catalog = null; this.near = []; this.wait = 0; this.quality = 1;
    this.box = new THREE.SphereGeometry(1.06, 24, 16); this.blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.blank.needsUpdate = true;
    this.mat = new THREE.ShaderMaterial({ vertexShader: farVert, fragmentShader: farFrag, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uNoise: val(this.noise), uEye: val(new THREE.Vector3()), uPx: val(1), uRef: val(1), uFade: val(0), uDpr: val(1), uLight: val(1), uAxis: val(new THREE.Vector3(0, 0, 1)), uDisc: val(new THREE.Vector4(0, 1, 1, 0)) } });
    this.points = new THREE.Points(new THREE.BufferGeometry(), this.mat); this.points.frustumCulled = false; this.points.renderOrder = 105; this.points.visible = false; scene.add(this.points);
    this.volumes = new THREE.Scene(); this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.over = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: bakeVert, fragmentShader: overFrag, ...PREMUL, uniforms: { uTex: val(this.rt.texture) } }));
    this.over.frustumCulled = false; this.over.renderOrder = 120; this.over.visible = false; scene.add(this.over);
  }

  clear() { for (const e of this.live.values()) this.drop(e); this.live.clear(); this.catalog = null; this.near = []; this.top = this.index = this.closest = null; this.points.visible = this.over.visible = false; this.filled = false; }
  drop(e) { this.volumes.remove(e.mesh); e.mesh.material.dispose(); }

  map(n, v) {
    const key = n.rec.sh; let t = this.maps.get(key); if (t) return t;
    t = new THREE.DataTexture(paintShape(v.shape), MAP, MAP); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.maps.set(key, t); return t;
  }

  create(n) {
    const v = lookOf(n), c = (a) => new THREE.Vector3(...a), p = v.p, dark = n.type === 'dark';
    const stars = Array.from({ length: 6 }, (_, i) => { const s = v.stars[i]; return s ? new THREE.Vector4(s[0], s[1], s[3] ?? 0, s[2]) : new THREE.Vector4(0, 0, 0, 0); });
    if (v.cs && v.mode !== 0) stars[5].set(0, 0, 0, v.cs);
    const mat = new THREE.ShaderMaterial({ vertexShader: nebVert, fragmentShader: nebFrag, side: THREE.BackSide, ...PREMUL, uniforms: { uNoise: val(this.noise), uMap: val(v.shape ? this.map(n, v) : this.blank), uCam: val(c([0, 0, 3])), uRot: val(new THREE.Matrix3()),
      cIn: val(c(v.colors[0])), cMid: val(c(v.colors[1])), cOut: val(c(v.colors[2])), uA: val(new THREE.Vector4(...p.slice(0, 4))), uB: val(new THREE.Vector4(...p.slice(4, 8))), uC: val(new THREE.Vector4(...p.slice(8, 12))), uD: val(new THREE.Vector4(...p.slice(12, 16))),
      uCloud: val(new THREE.Vector4(v.cloud[0], v.cloud[1], v.cloud[2], dark ? 1 : v.cloud[3])), uForm: val(new THREE.Vector4(...v.form)), uStars: val(stars), uMode: val(v.mode), uShape: val(v.shape ? 1 : 0), uGain: val(v.gain), uDust: val(v.dust), uSeed: val(v.seed), uThin: val(v.thin), uBlue: val(v.blue), uCs: val(v.cs), uPx: val(1), uSteps: val(24), uFade: val(0), uTime: val(0), uSoft: val(0), uVeil: val(c([1, 1, 1])) } });
    const mesh = new THREE.Mesh(this.box, mat), rot = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...n.quat))); mesh.frustumCulled = false; mat.uniforms.uRot.value.copy(rot);
    return { n, mesh, inv: rot.clone().transpose(), fade: 0 };
  }

  /** @param host galáxia onde a nave está; eye: posição da nave a partir do centro dela; see(n): vetor nave->objeto; chosen: nebulosa selecionada */
  update(host, eye, see, chosen, cam, { px, dpr, dt, time, fade, light, ref, w, h }) {
    if (!host || fade <= 0.001) { if (this.catalog) this.clear(); return; }
    if (this.catalog?.g !== host) { this.clear(); this.catalog = catalogOf(host); const D = this.dust = dustOf(host), U = this.mat.uniforms; U.uAxis.value.set(...D.axis); U.uDisc.value.set(D.k, D.h, D.R, D.haze); }
    const cat = this.catalog, u = this.mat.uniforms; const ready = cat.prepare(4);
    if (ready && !this.filled) {
      this.filled = true; this.points.geometry.dispose(); const g = this.points.geometry = new THREE.BufferGeometry(), a = (x, n) => new THREE.BufferAttribute(x, n);
      g.setAttribute('position', a(cat.pos, 3)); g.setAttribute('aColor', a(cat.col, 3)); g.setAttribute('aData', a(cat.dat, 3)); g.setAttribute('aForm', a(cat.form, 1)); g.setAttribute('aNear', a(this.gone = new Float32Array(cat.size), 1)); this.top = [];
    }
    this.eye = eye; u.uEye.value.set(...eye); u.uPx.value = px; u.uRef.value = ref; u.uFade.value = fade; u.uDpr.value = dpr; u.uLight.value = light; this.points.visible = this.filled;
    if (this.filled && (this.wait -= dt) <= 0) { // as maiores no céu, reavaliadas algumas vezes por segundo
      this.wait = 0.12; const top = [], P = cat.pos, D = cat.dat; let close = null, cd = Infinity;
      for (let j = 0; j < cat.size; j++) { const x = P[j * 3] - eye[0], y = P[j * 3 + 1] - eye[1], z = P[j * 3 + 2] - eye[2], d = Math.sqrt(x * x + y * y + z * z); if (!D[j * 3]) continue; let a = D[j * 3] / Math.max(d, D[j * 3] * 0.3); if (d / D[j * 3] < cd) { cd = d / D[j * 3]; close = j; }
        if (a * px < 20 * dpr || (top.length === POOL && a <= top[POOL - 1][1])) continue; a *= Math.sqrt(this.through(j)); if (a * px < 9 * dpr || (top.length === POOL && a <= top[POOL - 1][1])) continue; let k = top.length; while (k && top[k - 1][1] < a) k--; top.splice(k, 0, [j, a]); if (top.length > POOL) top.pop(); }
      this.top = top.map(([j]) => cat.at(j)); this.index = new Map(top.map(([j], i) => [this.top[i].id, j])); this.closest = close == null ? null : cat.at(close);
    }
    const want = new Set(this.top ?? []); if (chosen && chosen.g === host) want.add(chosen);
    for (const [id, e] of this.live) if (!want.has(e.n)) { e.fade -= dt * 3; if (e.fade <= 0) { this.drop(e); this.live.delete(id); if (e.j != null) this.hide(e.j, 0); } }
    let made = 0; this.near = [];
    for (const n of want) { let e = this.live.get(n.id); if (!e) { if (made++ > 1) continue; this.live.set(n.id, e = this.create(n)); this.volumes.add(e.mesh); } e.j = this.index?.get(n.id) ?? e.j; e.fade = Math.min(1, e.fade + dt * 2.5); }
    const scale = dpr > 1.2 ? 0.6 : 0.75; let any = false; const list = [...this.live.values()].map((e) => { const rel = see(e.n); return { e, rel, d: Math.hypot(...rel) }; }).sort((a, b) => b.d - a.d);
    list.forEach(({ e, rel, d }, i) => {
      const R = e.n.R, ang = R / d * px, U = e.mesh.material.uniforms, on = step(17 * dpr, 40 * dpr, ang) * e.fade; e.mesh.visible = on > 0.002; e.mesh.renderOrder = i; if (e.j != null) this.hide(e.j, on);
      this.near.push({ n: e.n, rel, d }); if (!e.mesh.visible) return; any = true;
      U.uCam.value.set(-rel[0] / R, -rel[1] / R, -rel[2] / R).applyMatrix3(e.inv); U.uFade.value = on * fade; U.uGain.value = lookOf(e.n).gain * light * (lookOf(e.n).mode === 1 ? Math.min(1, (45 / R) ** 0.8) * (R > 60 ? 0.14 + 0.86 * (1 - step(1.2, 4.5, d / R)) : 1) : 1); // o gás das cascas gigantes está muito espalhado
      U.uPx.value = px * scale; U.uTime.value = time % 6283; U.uSoft.value = 1 - step(35, 170, ang / dpr);
      const tau = opticalDepth(this.dust, eye, e.n.rel) * step(0.9, 2.5, d / R) * (0.7 + 0.6 * (((R * 7.13) % 1) * 17 * 3.7 % 1)); U.uVeil.value.set(...REDDEN.map((k) => Math.exp(-tau * k)));
      U.uSteps.value = Math.round(16 + 38 * step(15, 260, ang / dpr) * this.quality) * (e.n.type === 'snr' || e.n.type === 'pn' ? 1.25 : 1) | 0;
    });
    this.over.visible = any; if (!any) return;
    const W = Math.max(2, Math.round(w * dpr * scale)), H = Math.max(2, Math.round(h * dpr * scale)); if (this.rt.width !== W || this.rt.height !== H) this.rt.setSize(W, H);
    this.draw(this.rt, cam);
  }
  /** Fração da luz da nebulosa j que atravessa a poeira até a nave. */
  through(j) { const P = this.catalog.pos; return Math.exp(-opticalDepth(this.dust, this.eye, [P[j * 3], P[j * 3 + 1], P[j * 3 + 2]])); }
  hide(j, x) { if (Math.abs(this.gone[j] - x) < 0.002) return; this.gone[j] = x; this.points.geometry.attributes.aNear.needsUpdate = true; }

  draw(rt, cam) {
    const r = this.renderer, tone = r.toneMapping, col = new THREE.Color(), al = r.getClearAlpha(); r.getClearColor(col);
    r.toneMapping = THREE.NoToneMapping; r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(this.volumes, cam); r.setRenderTarget(null); r.setClearColor(col, al); r.toneMapping = tone;
  }

  /** Nebulosa sob o cursor. `project(x,y,z)` devolve [px, py] na tela ou null. `starAt`: distância em pixels da estrela já encontrada. */
  pick(project, x, y, reach, px, starAt) {
    if (!this.points.visible || !this.filled) return null; const c = this.catalog, P = c.pos, D = c.dat, e = this.eye; let best = -1, score = Infinity;
    for (let j = 0; j < c.size; j++) {
      const rx = P[j * 3] - e[0], ry = P[j * 3 + 1] - e[1], rz = P[j * 3 + 2] - e[2], d = Math.hypot(rx, ry, rz), a = D[j * 3] / d * px, sn = D[j * 3 + 2] === 2; if (a < 1.6 && !sn && !(D[j * 3 + 2] === 1 && d < 1500)) continue;
      if (!D[j * 3] || d < D[j * 3] * 0.9 || a * this.through(j) < 1) continue; const q = project(rx, ry, rz); if (!q) continue; const m = Math.hypot(q[0] - x, q[1] - y), r = sn ? reach : Math.max(5, a * 0.62); if (m > r) continue;
      if (!sn && starAt < Math.min(5, m * 0.6)) continue; const s = m / r + Math.min(a, 300) * 0.004; if (s < score) { score = s; best = j; }
    }
    return best < 0 ? null : c.at(best);
  }

  /** Miniatura em um <canvas>, vista da Terra quando a nebulosa é real. */
  thumbnail(n, canvas) {
    const S = canvas.width, rt = this.small ??= new THREE.WebGLRenderTarget(S, S, { type: THREE.FloatType, depthBuffer: false }), cam = this.eyeCam ??= new THREE.PerspectiveCamera(40, 1, 0.1, 10), e = this.create(n), U = e.mesh.material.uniforms;
    U.uRot.value.identity(); const dir = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0); if (n.view) { dir.set(...n.view.dir).applyMatrix3(e.inv); up.set(...n.view.up).applyMatrix3(e.inv); }
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), up)); cam.updateMatrixWorld(true);
    U.uCam.value.copy(dir).multiplyScalar(2.7); U.uPx.value = S * 1.37; U.uSteps.value = 40; U.uFade.value = 1; U.uGain.value *= 1.25;
    const kept = this.volumes; this.volumes = new THREE.Scene(); this.volumes.add(e.mesh); this.draw(rt, cam); this.volumes = kept; e.mesh.material.dispose();
    const px = new Float32Array(S * S * 4), img = new ImageData(S, S); this.renderer.readRenderTargetPixels(rt, 0, 0, S, S, px); const dark = n.type === 'dark';
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((S - 1 - y) * S + x) * 4, o = (y * S + x) * 4; for (let k = 0; k < 3; k++) img.data[o + k] = dark ? [120, 105, 90][k] * (1 - px[i + 3]) * (((x * 7919 + y * 104729 + ((x * y) % 97) * 131) % 211) < 9 ? 1.7 : 0.45) : 255 * (1 - Math.exp(-px[i + k] * 1.5)) ** 0.8; img.data[o + 3] = 255; }
    canvas.getContext('2d').putImageData(img, 0, 0);
  }
}
