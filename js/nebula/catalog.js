// Nebulosas, restos de supernova e supernovas de uma galáxia. As reais vêm do banco; as demais são sorteadas pelo índice,
// nos mesmos braços, disco e bojo em que o censo põe as estrelas. O sorteio é sempre igual e não altera o das estrelas.
import { hash, makeRng } from '../core/rng.js';
import { describe } from '../universe/galaxy.js';
import { MILKY_WAY, atlasById, CON } from '../universe/atlas.js';
import { EARTH, offset, relative, len } from '../universe/position.js';
import { frame, sky, turn } from '../universe/sky.js';
import { NEBULAE } from '../data/nebulae.js';
import { censusOf } from '../stellar/census.js'; // e o censo usa este módulo de volta: só dentro de funções
import { noise3 } from '../core/noise.js';
import { appearance, PALETTES } from './visual.js';

export const TYPES = {
  hii: { code: 'HII', kind: 'Berçário de estrelas', one: 'região H II', many: 'berçários de estrelas' }, refl: { code: 'RFN', kind: 'Nebulosa de reflexão', one: 'reflexão', many: 'nebulosas de reflexão' },
  dark: { code: 'DKN', kind: 'Nebulosa escura', one: 'escura', many: 'nebulosas escuras' }, wind: { code: 'WRB', kind: 'Bolha de estrela massiva', one: 'bolha', many: 'bolhas de estrelas massivas' },
  pn: { code: 'PN', kind: 'Nebulosa planetária', one: 'planetária', many: 'nebulosas planetárias' }, snr: { code: 'SNR', kind: 'Resto de supernova', one: 'resto', many: 'restos de supernova' }, sn: { code: 'SN', kind: 'Supernova em erupção', one: 'supernova', many: 'supernovas em erupção' },
};
const ORDER = ['hii', 'refl', 'dark', 'wind', 'snr', 'sn', 'pn'], CAP = 32000, SUN_CLEAR = 6000;
const poisson = (m, r) => { if (m > 40) return Math.max(0, Math.round(m + r.gauss() * Math.sqrt(m))); const L = Math.exp(-m); let k = 0, t = r(); while (t > L) { t *= r(); k++; } return k; };

/** Quantas de cada tipo, a partir da formação estelar e do número de estrelas. Ordem de grandeza da Via Láctea, com reflexão e bolhas
 * mais comuns que na natureza: elas quebram a monotonia dos berçários. */
export function nebulaCounts(g) {
  const d = describe(g), r = makeRng(hash(g.seed, 0x4eb0)), s = d.sfr, N = d.starCount, big = N > 1e6 ? 1 : 0;
  const c = { hii: poisson(1500 * s, r), refl: poisson(1000 * s, r), dark: poisson(450 * s, r), wind: poisson(300 * s, r), snr: poisson(630 * s + N * 1.5e-9, r), pn: poisson(N * 1e-7, r), sn: big * Math.min(9, 1 + poisson(0.5 * s, r)) };
  if (s > 0.0005 && big) for (const k of ['hii', 'refl', 'dark']) c[k] = Math.max(c[k], 2);
  c.pn = Math.max(c.pn, 2); c.snr = Math.max(c.snr, big);
  const rest = ORDER.reduce((a, k) => a + (k === 'pn' ? 0 : c[k]), 0), room = Math.max(CAP * 0.35, CAP - rest), capped = rest + c.pn > CAP; // só as mais brilhantes das galáxias grandes
  if (capped) { if (rest > CAP * 0.65) for (const k of ORDER) if (k !== 'sn' && k !== 'pn') c[k] = Math.ceil(c[k] * CAP * 0.65 / rest); c.pn = Math.min(c.pn, Math.round(room)); }
  return { ...c, capped, total: ORDER.reduce((a, k) => a + c[k], 0) };
}

const THING = ['da Fênix', 'da Harpa', 'da Lanterna', 'do Tridente', 'da Coroa', 'do Cálice', 'da Medusa Azul', 'do Colibri', 'da Âncora', 'do Vitral', 'da Bigorna', 'do Manto', 'da Orquídea', 'do Leque', 'da Catedral', 'do Dragão', 'da Máscara', 'do Labirinto', 'da Sereia', 'do Farol', 'da Brasa', 'do Pavão', 'da Concha', 'do Oráculo', 'da Samambaia', 'do Corvo', 'da Teia', 'do Relicário', 'da Aurora', 'do Cometa', 'da Ampola', 'do Carrilhão', 'da Tocha', 'do Recife', 'da Mariposa', 'do Portal', 'da Clepsidra', 'do Lince', 'da Magnólia', 'do Alquimista'];
const LOOK = ['', '', '', '', ' Austral', ' Boreal', ' Profunda', ' Velada', ' Menor', ' Maior', ' Serena', ' Errante'];
const p2 = (x, w) => x.toFixed(2).padStart(w, '0').replace('.', ',');
/** Designação por coordenadas galácticas, vistas do centro da galáxia: "PN G214,53−01,32". */
function coords(g, rel) { const q = g.quat, v = turn([-q[0], -q[1], -q[2], q[3]], rel), l = (Math.atan2(v[1], v[0]) / Math.PI * 180 + 360) % 360, b = Math.asin(v[2] / (len(v) || 1)) / Math.PI * 180; return `G${p2(l, 6)}${b < 0 ? '−' : '+'}${p2(Math.abs(b), 5)}`; }

const memo = new WeakMap();
export const lookOf = (n) => { let v = memo.get(n); if (!v) memo.set(n, v = appearance(n, makeRng(hash(n.seed, 0x100c)))); return v; };

// ---- Reais ----
const ARC = Math.PI / 180 / 3600, REAL = new Map();
function buildReal() {
  for (const o of NEBULAE) {
    const g = o.gal ? atlasById(o.gal) : MILKY_WAY, s = sky(o.ra, o.dec), c = relative(g.pos, EARTH); let ly = o.ly ?? len(c);
    if (o.gal && !/lmc|smc/.test(o.gal)) { // põe o objeto no plano do disco, na linha de visada observada
      const z = turn(g.quat, [0, 0, 1]), k = z[0] * s.u[0] + z[1] * s.u[1] + z[2] * s.u[2], t = (z[0] * c[0] + z[1] * c[1] + z[2] * c[2]) / (k || 1e-9);
      if (g.family !== 'E' && Math.abs(k) > 0.15 && Math.abs(t / ly - 1) < g.R / ly) ly = t; }
    const pos = offset(EARTH, s.u.map((x) => x * ly)), R = o.t === 'sn' ? 0.014 : o.fov ? ly * Math.tan(o.fov * Math.PI / 360) : ly * o.as * ARC;
    // Eixos locais: x para o oeste, y para o norte, z para a Terra. Nos modelos, z é o eixo de simetria.
    const west = s.e.map((x) => -x), back = s.u.map((x) => -x), pa = (o.pa ?? 0) * Math.PI / 180, inc = (o.inc ?? 0) * Math.PI / 180;
    const plane = [0, 1, 2].map((i) => Math.cos(pa) * s.n[i] + Math.sin(pa) * s.e[i]), side = [0, 1, 2].map((i) => Math.cos(pa) * s.e[i] - Math.sin(pa) * s.n[i]);
    const axis = [0, 1, 2].map((i) => Math.sin(inc) * plane[i] + Math.cos(inc) * back[i]), model = o.p || o.m;
    const age = o.age ?? (o.year ? 2026 - o.year : undefined);
    const n = { neb: true, real: true, rec: o, type: o.t, id: `${g.id}~${o.id}`, g, seed: hash(...[...o.id].map((x) => x.charCodeAt(0)), 0x4eb), pos, rel: relative(pos, g.pos), R, quat: model ? frame(side, axis) : frame(west, back), age, sn: o.sn, ly: len(relative(pos, EARTH)),
      group: o.g ?? (o.t === 'sn' ? 'sn' : o.t), view: { dir: back, up: s.n }, lum: o.t === 'sn' ? 10 ** (0.4 * (4.83 - o.mag)) : 0 };
    if (!REAL.has(g.id)) REAL.set(g.id, []); REAL.get(g.id).push(n);
  }
}
export const realNebulae = (g) => { if (!REAL.size) buildReal(); return REAL.get(g.id) ?? []; };
export const nebulaCompass = () => { realNebulae(MILKY_WAY); return [...REAL.values()].flat(); };

/** Cor vista de longe, onde só o gás dominante conta: hidrogênio rosado, luz azul espalhada, oxigênio esverdeado. */
const FAR = { hii: [0.95, 0.42, 0.5], refl: [0.42, 0.55, 0.95], wind: [0.6, 0.6, 0.75], pn: [0.45, 0.8, 0.75], snr: [0.8, 0.5, 0.5] };

// ---- Sorteadas ----
export class Catalog {
  constructor(g) { this.g = g; this.counts = nebulaCounts(g); this.real = realNebulae(g); this.total = this.counts.total; this.made = new Map(); this.next = 0; this.census = censusOf(g); this.size = this.total + this.real.length;
    this.pos = new Float32Array(this.size * 3); this.col = new Float32Array(this.size * 3); this.dat = new Float32Array(this.size * 3); this.form = new Float32Array(this.size); this.home = g.id === MILKY_WAY.id ? relative(EARTH, g.pos) : null; }

  typeAt(i) { for (const k of ORDER) { if (i < this.counts[k]) return k; i -= this.counts[k]; } return null; }

  /** Tipo, tamanho e lugar da nebulosa i. Exige o mapa de densidade do censo pronto. */
  seed(i) {
    const { g, census } = this, type = this.typeAt(i), seed = hash(g.seed, 0x4eb1, i), r = makeRng(seed), young = !/pn/.test(type) && !(type === 'snr' && r() < 0.25) && !(type === 'sn' && r() < 0.35);
    const tree = (k) => census.trees.find((t) => t.key === k), u = r(), core = census.clouds, old = tree('old')?.root, box = (young && tree('young')?.root) || (u < describe(g).visual.bulge * 0.6 ? core ?? old : old ?? core) || census.trees[0].root;
    const e = (a, b, p = 1) => a * (b / a) ** (r() ** p); let age, sn, R;
    if (type === 'hii') { R = e(9, 330, 2.4); age = e(2e5, 8e6); } else if (type === 'refl') { R = e(4, 95, 1.7); age = e(5e5, 2e7); } else if (type === 'dark') { R = e(0.8, 75, 1.4); age = e(1e6, 2e7); }
    else if (type === 'wind') { R = e(5, 75, 1.3); age = e(1e4, 1.5e5); } else if (type === 'pn') { age = e(300, 26000, 0.7); R = (0.05 + age * r.range(17, 32) * 3.336e-6) * 1.35; } // expansão a dezenas de km/s
    else if (type === 'snr') { age = e(150, 60000, 0.8); R = 1.15 * (age < 1200 ? 9 * (age / 1200) ** 0.85 : 9 * (age / 1200) ** 0.4 * r.range(0.9, 1.3)); sn = r() < 0.25 ? 'Ia' : r() < 0.7 ? 'II' : 'Ibc'; } // expansão livre e depois a fase de Sedov
    else { sn = r() < 0.3 ? 'Ia' : r() < 0.75 ? 'II-P' : r.pick(['Ib', 'Ic', 'IIn']); age = r.range(6, sn === 'II-P' ? 95 : 45) / 365.25; R = Math.max(0.0015, age * r.range(7000, 13000) * 3.336e-6) * 1.4; }
    R = Math.min(R, g.R * 0.09); let rel;
    for (let k = 0; k < 40; k++) { rel = turn(g.quat, census.place(box, r)).map((x) => x * g.R); if (!this.home || Math.hypot(rel[0] - this.home[0], rel[1] - this.home[1], rel[2] - this.home[2]) > SUN_CLEAR + R) break; } // perto do Sol, só as reais
    return { i, type, seed, age, sn, R, rel, lum: type === 'sn' ? 10 ** r.range(8.9, 9.8) : 0 };
  }

  /**
   * Quais das sorteadas existem de fato. O gás se junta em grandes complexos, com vazios entre eles, e duas nebulosas não ocupam o mesmo
   * lugar: as maiores ficam, e as que cairiam em cima delas saem. As demais não mudam de número, nome ou lugar.
   */
  thin() {
    const { g, pos, dat } = this, n0 = this.real.length, gone = this.absent = new Uint8Array(this.size), cell = 320, grid = new Map(), key = (x, y, z) => (x * 73856093) ^ (y * 19349663) ^ (z * 83492791);
    const seen = { ...this.counts }, list = [], wide = Math.min(2600, g.R * 0.12), seed = hash(g.seed, 0x601d), sfr = describe(g).sfr; let novas = 0; const types = {};
    const drop = (j) => { gone[j] = 1; seen[this.typeOf(j)]--; dat[j * 3] = dat[j * 3 + 1] = 0; };
    const claim = (j) => { const R = dat[j * 3], x = pos[j * 3], y = pos[j * 3 + 1], z = pos[j * 3 + 2], r = R * 3.4 + 130, lo = [x, y, z].map((v) => Math.floor((v - r) / cell)), hi = [x, y, z].map((v) => Math.floor((v + r) / cell));
      for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) { const k = key(a, b, c); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(j); } };
    const free = (j) => { const R = dat[j * 3], x = pos[j * 3], y = pos[j * 3 + 1], z = pos[j * 3 + 2]; for (const o of grid.get(key(Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell))) ?? []) if (Math.hypot(pos[o * 3] - x, pos[o * 3 + 1] - y, pos[o * 3 + 2] - z) < 1.7 * (R + dat[o * 3]) + Math.min(130, g.R * 0.01)) return false; return true; };
    this.real.forEach((n, j) => { if (n.type !== 'sn') claim(j); });
    for (let i = 0; i < this.total; i++) { const t = this.typeAt(i), j = n0 + i; if (t === 'sn') { if (++novas > (sfr > 1.5 ? 2 : 1)) drop(j); } else if (t !== 'pn') list.push(j); }
    list.sort((a, b) => dat[b * 3] - dat[a * 3]);
    for (const j of list) {
      const t = this.typeOf(j), k = (types[t] = (types[t] ?? 0) + 1), a = noise3(seed, pos[j * 3] / wide, pos[j * 3 + 1] / wide, pos[j * 3 + 2] / wide) * 0.7 + noise3(seed + 1, pos[j * 3] / wide * 2.7, pos[j * 3 + 1] / wide * 2.7, pos[j * 3 + 2] / wide * 2.7) * 0.3, keep = Math.max(0.04, Math.min(1, (a - 0.36) * 4));
      if (k > 2 && ((hash(seed, j) % 1000) / 1000 > keep || !free(j))) drop(j); else claim(j); // as duas maiores de cada tipo ficam sempre
    }
    this.counts.seen = { ...seen, total: this.total - gone.reduce((s, x) => s + x, 0) };
  }

  put(j, s, v) { this.form[j] = v.mode ? (v.p[3] > 0.5 ? 2 : 1) : v.shape ? 0 : v.form[0]; const c = PALETTES[v.pal]; this.pos.set(s.rel, j * 3); const far = FAR[s.type], m = s.type === 'dark' ? [0, 0, 0] : c[1].map((x, k) => { const p = 0.7 * x + 0.2 * c[2][k] + 0.1 * c[0][k]; return far ? 0.6 * far[k] + 0.4 * p : p; }); this.col.set(m, j * 3); this.dat.set([s.R, s.lum || (s.type === 'pn' ? 400 : s.type === 'dark' ? 0 : 60 * s.R * s.R), s.type === 'sn' ? 2 : s.type === 'pn' ? 1 : 0], j * 3); }

  /** Prepara o catálogo em fatias de tempo. @returns verdadeiro quando pronto */
  prepare(ms = Infinity) {
    if (this.ready) return true; if (!this.census.prepare(ms)) return false;
    const t = performance.now(), n0 = this.real.length;
    if (!this.next) this.real.forEach((n, j) => this.put(j, n, lookOf(n)));
    while (this.next < this.total) { const s = this.seed(this.next); this.put(n0 + this.next, s, lookOf(s)); this.next++; if ((this.next & 31) === 0 && performance.now() - t > ms) return false; }
    this.thin(); return this.ready = true;
  }

  /** Nebulosa pelo lugar nas listas: primeiro as reais, depois as sorteadas. */
  at(j) {
    if (j < this.real.length) return this.real[j]; const i = j - this.real.length; if (!(i < this.total)) return null;
    let n = this.made.get(i); if (n) return n; this.census.prepare();
    const s = this.seed(i), r = makeRng(hash(s.seed, 0x0a11)), v = () => [r.gauss(), r.gauss(), r.gauss()], code = `${TYPES[s.type].code} ${coords(this.g, s.rel)}`;
    const nick = !['sn', 'dark'].includes(s.type) && r() < (s.type === 'pn' ? 0.1 : s.R > 40 ? 0.55 : 0.18); 
    n = { neb: true, ...s, id: `${this.g.id}~${i + 1}`, g: this.g, pos: offset(this.g.pos, s.rel), quat: frame(v(), v()), code, name: nick ? `Nebulosa ${r.pick(THING)}${r.pick(LOOK)}` : code };
    this.made.set(i, n); if (this.made.size > 1500) this.made.delete(this.made.keys().next().value); return n;
  }

  /** As k mais próximas de um ponto (em relação ao centro, eixos do universo). @returns [[posição na lista, distância]] */
  nearest(eye, k, ok = () => true) {
    const out = [], end = this.real.length + this.next;
    for (let j = 0; j < end; j++) { if (this.absent?.[j]) continue; const d = Math.hypot(this.pos[j * 3] - eye[0], this.pos[j * 3 + 1] - eye[1], this.pos[j * 3 + 2] - eye[2]) ; if (out.length === k && d >= out[k - 1][1]) continue; if (!ok(this.typeOf(j))) continue; let a = out.length; while (a && out[a - 1][1] > d) a--; out.splice(a, 0, [j, d]); if (out.length > k) out.pop(); }
    return out;
  }
  typeOf(j) { return j < this.real.length ? this.real[j].type : this.typeAt(j - this.real.length); }
  /** Busca por código ou apelido entre as sorteadas. */
  search(text) {
    const key = (s) => s.toUpperCase().replace(/−/g, '-').replace(/\./g, ',').replace(/\s/g, ''), q = key(text), m = /^(HII|RFN|DKN|WRB|PN|SNR|SN)?G?\d/.exec(q); if (!m || q.length < 5) return [];
    if (!this.prepare(60)) return []; const out = [], from = this.real.length;
    for (let i = 0; i < this.total && out.length < 12; i++) { if (this.absent[from + i]) continue; const j = (from + i) * 3, c = coords(this.g, [this.pos[j], this.pos[j + 1], this.pos[j + 2]]); if (key(TYPES[this.typeAt(i)].code + c).includes(q)) out.push(this.at(from + i)); }
    return out;
  }
}
const cats = new Map();
export function catalogOf(g) { let c = cats.get(g.id); if (c) cats.delete(g.id); else c = new Catalog(g); cats.set(g.id, c); if (cats.size > 3) cats.delete(cats.keys().next().value); return c; }
/** "galáxia~número" ou "galáxia~nome", para as reais. */
export function nebulaById(id, galaxyById) { const [gid, key] = String(id).split('~'), g = key && galaxyById(gid); if (!g) return null; return /^\d+$/.test(key) ? catalogOf(g).at(realNebulae(g).length + +key - 1) : realNebulae(g).find((n) => n.id === id) ?? null; }
export { CON };
