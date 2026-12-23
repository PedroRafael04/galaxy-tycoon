// Desenha o interior da galáxia: as estrelas do censo como pontos, com o brilho que teriam vistas da nave.
import * as THREE from 'three';
import { describe } from '../universe/galaxy.js';
import { censusOf } from '../stellar/census.js';
import { pointVert, pointFrag, RSUN_LY } from './glsl-stars.js';

const CAP = 52000, REF_RANK = 2600;  // pontos na tela; a referência de brilho é a estrela nº REF_RANK
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Quanto do céu interno aparece: começa a surgir pouco antes de cruzar a borda. */
export const insideness = (d, R) => 1 - step(0.92, 1.3, d / R);

export class StarField {
  constructor(scene) {
    const geo = this.geo = new THREE.BufferGeometry(), at = (n) => new THREE.BufferAttribute(new Float32Array(CAP * n), n);
    geo.setAttribute('position', at(3)); geo.setAttribute('aColor', at(3)); geo.setAttribute('aData', at(2));
    this.mat = new THREE.ShaderMaterial({ vertexShader: pointVert, fragmentShader: pointFrag, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uOffset: { value: new THREE.Vector3() }, uPx: { value: 1 }, uRef: { value: 1 }, uFade: { value: 0 }, uDpr: { value: 1 } } });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 110; this.points.visible = false; scene.add(this.points);
    this.owner = new Array(CAP); this.slot = new Uint16Array(CAP); this.count = this.shown = 0; this.near = []; this.census = null; this.budget = 42000; this.wait = 0;
  }

  clear() { this.census = null; this.count = 0; this.near = []; this.eye = this.next = null; this.fresh = false; this.points.visible = false; this.state = null; }

  /** @param host galáxia onde a nave está ou null; eye: posição da nave a partir do centro dela, em anos-luz */
  update(host, eye, { px, dpr, dt, fade, light }) {
    if (!host || fade <= 0.001) { if (this.census) this.clear(); return; }
    if (this.census?.g !== host) { this.clear(); this.census = censusOf(host); }
    const u = this.mat.uniforms;
    if (!this.census.prepare(7)) return;
    this.wait -= dt;
    const moved = this.eye ? Math.hypot(eye[0] - this.eye[0], eye[1] - this.eye[1], eye[2] - this.eye[2]) : Infinity;
    if (!this.eye || (this.wait <= 0 && (!this.state.done || moved > this.scale * 0.25))) {
      if (!this.next) this.next = this.census.look(eye, this.budget, 6); // escolher e preencher em quadros separados evita engasgos
      if (this.eye && !this.fresh) this.fresh = true; else { this.rebuild(eye, this.next); this.next = null; this.fresh = false; this.wait = this.state.done ? 0.16 : 0.05; }
    }
    if (!this.eye) return;
    u.uOffset.value.set(this.eye[0] - eye[0], this.eye[1] - eye[1], this.eye[2] - eye[2]);
    const goal = Math.log(this.ref); this.logRef = this.logRef == null || !this.points.visible ? goal : this.logRef + (goal - this.logRef) * Math.min(1, dt * 3);
    u.uRef.value = Math.exp(this.logRef); u.uPx.value = px; u.uDpr.value = dpr; u.uFade.value = fade * light;
    this.points.visible = true;
    for (const n of this.near) n.d = Math.hypot(n.p[0] - eye[0], n.p[1] - eye[1], n.p[2] - eye[2]);
  }

  rebuild(eye, s) {
    this.state = s; const c = this.census, pos = this.geo.attributes.position.array, col = this.geo.attributes.aColor.array, dat = this.geo.attributes.aData.array, flux = this.flux ??= new Float32Array(CAP), near = [];
    let n = 0;
    const put = (x, y, z, look, o, owner, slot) => {
      const rx = x - eye[0], ry = y - eye[1], rz = z - eye[2], d2 = rx * rx + ry * ry + rz * rz, i = n * 3;
      pos[i] = rx; pos[i + 1] = ry; pos[i + 2] = rz; col[i] = look[o]; col[i + 1] = look[o + 1]; col[i + 2] = look[o + 2]; dat[n * 2] = look[o + 3]; dat[n * 2 + 1] = look[o + 4];
      flux[n] = look[o + 3] / Math.max(d2, 1e-24); this.owner[n] = owner; this.slot[n] = slot;
      if (near.length < 10 || d2 < near[near.length - 1].d2) { let j = near.length; const e = { d2, d: Math.sqrt(d2), p: [x, y, z], R: look[o + 4] * RSUN_LY, owner, slot }; while (j && near[j - 1].d2 > d2) j--; near.splice(j, 0, e); if (near.length > 10) near.pop(); }
      n++;
    };
    for (const r of c.real) put(...r.rel, r.look, 0, r, 0);
    const bh = describe(c.g).bh; // o disco de acreção, visto de longe, é mais um ponto de luz no centro
    if (!bh.none) put(0, 0, 0, [1, 0.72, 0.45, Math.min(3e6, 2e3 + bh.lum * 0.1), 0], 0, null, 0);
    for (const node of s.nodes) { const { pos: p, look } = node.stars; for (let i = 0; i < node.k && n < CAP; i++) put(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], look, i * 5, node, i); }
    this.shown = n - (bh.none ? 0 : 1); this.count = n; this.eye = [...eye]; this.near = near; this.geo.setDrawRange(0, n);
    for (const a of Object.values(this.geo.attributes)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    const sorted = flux.slice(0, n).sort(), rank = Math.max(0, n - 1 - REF_RANK);
    this.ref = Math.max(1e-30, sorted[n > REF_RANK * 1.5 ? rank : Math.floor(n * 0.3)]);
    this.scale = near.length > 4 ? near[4].d : 1;
  }

  star(owner, slot) { return !owner ? null : owner.star ? owner : this.census.star(owner, slot); }
  /** Estrela mais próxima da nave: { s, d, R }, com raio em anos-luz. */
  nearest() { let best = null; for (const n of this.near) if (n.owner && (!best || n.d < best.d)) best = n; return best && { s: this.star(best.owner, best.slot), d: best.d, R: best.R }; }
  /** As maiores no céu, candidatas a aparecer como esfera. */
  largest() { return this.near.filter((n) => n.owner).sort((a, b) => b.R / b.d - a.R / a.d).slice(0, 2).map((n) => this.star(n.owner, n.slot)); }

  /** Estrela sob o cursor. `project(x,y,z)` devolve [px, py] na tela ou null. */
  pick(project, x, y, reach) {
    if (!this.points.visible) return null;
    const p = this.geo.attributes.position.array, dat = this.geo.attributes.aData.array, o = this.mat.uniforms.uOffset.value, ref = this.mat.uniforms.uRef.value; let best = -1, score = Infinity;
    for (let i = 0; i < this.count; i++) {
      if (!this.owner[i]) continue;
      const rx = p[i * 3] + o.x, ry = p[i * 3 + 1] + o.y, rz = p[i * 3 + 2] + o.z, q = project(rx, ry, rz); if (!q) continue;
      const px = Math.hypot(q[0] - x, q[1] - y); if (px > reach) continue;
      const d2 = rx * rx + ry * ry + rz * rz, s = px - 2.2 * Math.max(-2, Math.min(4, Math.log10(dat[i * 2] / d2 / ref + 1e-9))); // entre vizinhas na tela, vence a mais brilhante
      if (s < score) { score = s; best = i; }
    }
    return best < 0 ? null : this.star(this.owner[best], this.slot[best]);
  }
}
