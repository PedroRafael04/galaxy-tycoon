// Desenha o interior da galáxia: as estrelas do censo como pontos, com o brilho que teriam vistas da nave.
import * as THREE from 'three';
import { describe } from '../universe/galaxy.js';
import { turn } from '../universe/sky.js';
import { EDGE, censusOf, reachOf } from '../stellar/census.js';
import { pointVert, pointFrag, RSUN_LY } from './glsl-stars.js';
import { pairOf } from '../stellar/binary.js';
import { starColor, visible } from '../stellar/evolution.js';
import { ranked } from '../core/rank.js';
import { crowd } from '../stellar/density.js';

const CAP = 150000, REF_RANK = 2600;  // pontos na tela; a referência de brilho é a estrela nº REF_RANK, mais adiante onde o céu é cheio
export const BUDGET = 68000;          // estrelas examinadas; cerca de metade passa no corte de brilho
const DARK = 1.6e-6;                 // fora do disco o olho não se adapta além disso (perto da magnitude 11,7): o halo é ralo e escuro
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Quanto do céu interno aparece: começa a surgir pouco antes de cruzar a borda. */
export const insideness = (d, R) => 1 - step(0.92, 1.3, d / R);
/** Quanto aparecem as estrelas do halo, que vão muito além do disco. */
export const haloness = (d, g) => 1 - step(0.8, 1.02, d / g.R / reachOf(g));

export class StarField {
  constructor(scene) {
    const geo = this.geo = new THREE.BufferGeometry(), at = (n) => new THREE.BufferAttribute(new Float32Array(CAP * n), n);
    geo.setAttribute('position', at(3)); geo.setAttribute('aColor', at(3)); geo.setAttribute('aData', at(2));
    this.mat = new THREE.ShaderMaterial({ vertexShader: pointVert, fragmentShader: pointFrag, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uOffset: { value: new THREE.Vector3() }, uPx: { value: 1 }, uRef: { value: 1 }, uFade: { value: 0 }, uDpr: { value: 1 }, uOuter: { value: 0 } } });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 110; this.points.visible = false; scene.add(this.points);
    // As que estão dentro ou na frente de uma nebulosa são pintadas depois dela: o gás de trás não as esconde
    const g2 = this.frontGeo = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(geo.attributes)) g2.setAttribute(k, a);
    this.front = new THREE.Points(g2, this.mat); this.front.frustumCulled = false; this.front.renderOrder = 121; this.front.visible = false; scene.add(this.front);
    this.owner = new Array(CAP); this.slot = new Uint16Array(CAP); this.count = this.shown = 0; this.near = []; this.census = null; this.budget = BUDGET; this.wait = 0;
  }

  clear() { this.census = null; this.count = 0; this.near = []; this.eye = this.next = null; this.fresh = false; this.points.visible = this.front.visible = false; this.state = null; }

  /** @param clouds nebulosas grandes no céu, [{ n, rel, d }]; outer: quanto o halo aparece
   * @param host galáxia onde a nave está ou null; eye: posição da nave a partir do centro dela, em anos-luz */
  update(host, eye, { px, dpr, dt, fade, light, outer = 0, clouds = [] }) {
    if (!host || Math.max(fade, outer) <= 0.001) { if (this.census) this.clear(); return; }
    if (this.census?.g !== host) { this.clear(); this.census = censusOf(host); }
    const u = this.mat.uniforms;
    if (!this.census.prepare(7)) return;
    this.wait -= dt;
    const outside = fade <= 0.001; this.clouds = outside ? [] : clouds.filter((c) => c.n.g === host && c.d < c.n.R * 90); const key = `${outside}${this.clouds.map((c) => c.n.id).sort()}`, fresh = key !== this.key;
    const moved = this.eye ? Math.hypot(eye[0] - this.eye[0], eye[1] - this.eye[1], eye[2] - this.eye[2]) : Infinity;
    if (!this.eye || (this.wait <= 0 && (!this.state.done || fresh || moved > this.scale * 0.25))) {
      // Acima do disco o céu é só do halo, e o olho se adapta à pouca luz dele. No plano, onde se veem as constelações, nada muda
      const c = this.census, adapt = c.halo ? step(0.012, 0.13, Math.abs(turn(c.inv, eye)[2] / host.R)) * step(0, 0.4, fade) : 0;
      if (!this.next) {
        this.next = Object.assign(c.look(eye, this.budget * (this.crowd = outside ? 1 : crowd(Math.hypot(...eye) / host.R)), 4, outside, adapt > 0.01 ? c.trees : c.all), { key, outside, gain: 1, veil: null });
        if (adapt > 0.01) { const h = c.look(eye, 1500 + 7500 * adapt, 2, false, [c.halo]), s = this.next; s.veil = h; s.done &&= h.done; s.gain = h.faint && s.faint ? Math.max(1, s.faint / h.faint) ** adapt : 1; } // cota própria: o disco não perde nenhuma
      } // escolher e preencher em quadros separados evita engasgos
      if (!this.next.pits && c.holes) { const h = outside ? null : c.look(eye, 1400, 2, false, [c.holes], true); this.next.pits = h?.nodes ?? []; if (h) this.next.done &&= h.done; }
      if (this.eye && !this.fresh) this.fresh = true; else { this.rebuild(eye, this.next); this.next = null; this.fresh = false; this.wait = this.state.done ? 0.16 : 0.05; }
    }
    if (!this.eye) return;
    u.uOffset.value.set(this.eye[0] - eye[0], this.eye[1] - eye[1], this.eye[2] - eye[2]);
    const goal = Math.log(this.ref); this.logRef = !Number.isFinite(this.logRef) || !this.points.visible ? goal : this.logRef + (goal - this.logRef) * Math.min(1, dt * 3);
    u.uRef.value = Math.exp(this.logRef); u.uPx.value = px; u.uDpr.value = dpr; u.uFade.value = fade * light; u.uOuter.value = outer * light;
    this.points.visible = true; this.front.visible = this.ahead > 0;
    for (const n of this.near) n.d = Math.hypot(n.p[0] - eye[0], n.p[1] - eye[1], n.p[2] - eye[2]);
  }

  rebuild(eye, s) {
    this.state = s; this.key = s.key; const c = this.census, edge = EDGE * c.R, floor = s.faint, pos = this.geo.attributes.position.array, col = this.geo.attributes.aColor.array, dat = this.geo.attributes.aData.array, flux = this.flux ??= new Float32Array(CAP), near = [];
    let n = 0; const front = [];
    const veils = this.clouds.map((c) => ({ x: c.n.rel[0] - eye[0], y: c.n.rel[1] - eye[1], z: c.n.rel[2] - eye[2], R: c.n.R, d: Math.hypot(c.n.rel[0] - eye[0], c.n.rel[1] - eye[1], c.n.rel[2] - eye[2]) })), range = veils.reduce((m, v) => Math.max(m, v.d + v.R), 0) ** 2;
    /** Dentro ou na frente das nebulosas que cobrem esta estrela? */
    const ahead = (x, y, z, d2) => { let yes = false; const d = Math.sqrt(d2) || 1e-12; for (const v of veils) { const t = (x * v.x + y * v.y + z * v.z) / d; if (v.d > v.R && (t <= 0 || v.d * v.d - t * t > v.R * v.R)) continue; if (d > v.d && Math.hypot(x - v.x, y - v.y, z - v.z) > v.R * 0.95) return false; yes = true; } return yes; };
    const put = (x, y, z, look, o, owner, slot) => {
      const rx = x - eye[0], ry = y - eye[1], rz = z - eye[2], d2 = rx * rx + ry * ry + rz * rz, i = n * 3, out = !owner?.tree?.disc && x * x + y * y + z * z > edge * edge; if (s.outside && !out || n >= CAP) return;
      // Cada estrela responde pelo próprio brilho visto da nave. Sem isto, as caixas abertas do censo apareceriam como cubos de estrelas
      const lum = owner?.tree?.key === 'halo' ? look[o + 3] * s.gain : look[o + 3]; let w = owner?.neb ? 1 + 1.8 * (1 - step(2, 6, Math.sqrt(d2) / owner.neb.R)) : 1; /* contra o gás, as do aglomerado precisam de realce */ if (floor && !owner?.star && !owner?.neb && owner && owner.tree.key !== 'hole') { w = step(0.16, 0.6, lum / Math.max(d2, 1e-24) / (owner.tree.key === 'halo' && s.veil ? s.veil.faint * s.gain || floor : floor)); if (w <= 0) return; }
      pos[i] = rx; pos[i + 1] = ry; pos[i + 2] = rz; col[i] = look[o] * w; col[i + 1] = look[o + 1] * w; col[i + 2] = look[o + 2] * w; dat[n * 2] = lum; dat[n * 2 + 1] = out ? -Math.max(look[o + 4], 1e-9) : look[o + 4];
      if (d2 < range && ahead(rx, ry, rz, d2)) front.push(n);
      flux[n] = lum / Math.max(d2, 1e-24); this.owner[n] = owner; this.slot[n] = slot;
      if (near.length < 10 || d2 < near[near.length - 1].d2) { let j = near.length; const e = { d2, d: Math.sqrt(d2), n, p: [x, y, z], R: look[o + 4] * RSUN_LY, owner, slot }; while (j && near[j - 1].d2 > d2) j--; near.splice(j, 0, e); if (near.length > 10) near.pop(); }
      n++;
    };
    for (const r of c.real) put(...r.rel, r.look, 0, r, 0);
    const bh = describe(c.g).bh; // o disco de acreção, visto de longe, é mais um ponto de luz no centro
    if (!bh.none && !s.outside) put(0, 0, 0, [1, 0.72, 0.45, Math.min(3e6, 2e3 + bh.lum * 0.1), 0], 0, null, 0);
    for (const v of this.clouds) { const node = c.nestOf(v.n); if (node) { const { pos: p, look } = node.stars; for (let i = 0; i < node.k; i++) put(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], look, i * 5, node, i); } }
    for (const node of s.veil ? [...s.nodes, ...s.veil.nodes] : s.nodes) { const { pos: p, look } = node.stars; for (let i = 0; i < node.k && n < CAP; i++) put(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], look, i * 5, node, i); }
    // Buracos negros não brilham, então não disputam lugar por brilho: entram os mais próximos da nave. Os que têm companheira aparecem com a luz dela
    const lit = n; for (const node of s.pits ?? []) { const { pos: p, look } = node.stars; for (let i = 0; i < node.k; i++) { const d2 = (p[i * 3] - eye[0]) ** 2 + (p[i * 3 + 1] - eye[1]) ** 2 + (p[i * 3 + 2] - eye[2]) ** 2, L = look[i * 5 + 3]; if (!L || !floor || L / Math.max(d2, 1e-24) > floor * 0.6) put(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], look, i * 5, node, i); else if (d2 < 9) put(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], look, i * 5, node, i); } }
    // Companheiras das estrelas em volta: de longe, o par é um ponto só
    for (const e of near.slice(0, 6)) { if (!e.owner || e.d > 0.3) continue; const st = this.star(e.owner, e.slot), pair = pairOf(st); if (!pair || pair.a !== st) continue; if (st.s.kind === 'bh') dat[e.n * 2] = 0; const b = pair.b; if (pair.real && !b.id.endsWith(':b')) continue; put(...b.rel, [...starColor(b.s.T, b.s.kind), b.s.kind === 'bh' ? 0 : visible(b.s.L, b.s.T), b.s.R], 0, b, 0); }
    // Só o que brilha regula a exposição. Com os buracos negros na conta, um céu de poucas estrelas viraria um punhado de bolhas brancas
    const rank = REF_RANK * (s.outside ? 1 : this.crowd ** 3); this.ref = Math.max(s.outside ? DARK : 1e-30, ranked(flux, lit, lit > rank * 1.5 ? rank : Math.ceil(lit * 0.7), this.bins ??= new Uint32Array(32768)));
    this.group(front); this.ahead = front.length; this.shown = lit - (bh.none || s.outside ? 0 : 1); this.count = n; this.eye = [...eye]; this.near = near; this.geo.setDrawRange(front.length, n - front.length); this.frontGeo.setDrawRange(0, front.length);
    for (const a of Object.values(this.geo.attributes)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    this.scale = near.length > 4 ? near[4].d : 1;
  }

  /** Leva os pontos da lista para o começo dos vetores. */
  group(list) {
    const A = this.geo.attributes, swap = (a, k, i, j) => { for (let q = 0; q < k; q++) { const t = a[i * k + q]; a[i * k + q] = a[j * k + q]; a[j * k + q] = t; } };
    list.forEach((j, i) => { if (i === j) return; swap(A.position.array, 3, i, j); swap(A.aColor.array, 3, i, j); swap(A.aData.array, 2, i, j); swap(this.flux, 1, i, j); swap(this.owner, 1, i, j); swap(this.slot, 1, i, j); }); // a lista é crescente: i nunca passa de j
  }
  star(owner, slot) { return !owner ? null : owner.star ? owner : this.census.star(owner, slot); }
  /** Estrela mais próxima da nave: { s, d, R }, com raio em anos-luz. Conta até a superfície: ao lado de uma supergigante, a companheira dela não toma o lugar. */
  nearest() { let best = null; for (const n of this.near) if (n.owner && (!best || n.d - n.R < best.d - best.R)) best = n; return best && { s: this.star(best.owner, best.slot), d: best.d, R: best.R }; }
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
