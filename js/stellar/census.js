// O censo de uma galáxia: cada uma das N estrelas da ficha técnica existe, com número, lugar e história próprios.
//
// Guardar 200 bilhões de estrelas é impossível, então elas são sorteadas de forma hierárquica. A galáxia é uma caixa com N
// estrelas. A caixa mostra as suas mais brilhantes e reparte as demais, sem perder nenhuma, entre oito caixas menores,
// na proporção da densidade de cada uma. Só abrimos as caixas que a nave consegue enxergar, e o sorteio é sempre o mesmo.
import { hash, makeRng } from '../core/rng.js';
import { describe } from '../universe/galaxy.js';
import { offset, relative, EARTH } from '../universe/position.js';
import { turn } from '../universe/sky.js';
import { evolve, lifeTotal, population, visible, starColor, YOUNG_AGE, metalDrift, within } from './evolution.js';
import { holeBirth, holeState, pairOf } from './binary.js';
import { DEPTH, HALO, HALO_SIZE, cloudBulge, coreShare, lift, paintDisc, round, spheroid } from './density.js';
import { SLOTS, nursery } from './nursery.js';
import { catalogOf as nebulaeOf, lookOf } from '../nebula/catalog.js';
import { realStars } from './famous.js';
import { catalogOf, Codes } from './names.js';

const SHOW = 24, LEAF = 34;          // estrelas mostradas por caixa; caixas com até LEAF mostram todas
const CLEAR = 25, NAKED = 3.3;       // perto do Sol só valem estrelas reais: raio (anos-luz) e magnitude em que o catálogo é completo
export const EMPTY = Object.freeze([]);
const EDGE = 0.9;                    // a partir daqui, em raios da galáxia, a estrela conta como de fora: aparece mesmo com a nave longe do disco

/** Estrelas do halo, somadas às da ficha: 1% nas espirais. Elípticas e anãs já são só esferoide. */
export { EDGE };
export function haloCount(g) { const d = describe(g), v = d.visual; return v.kind === 1 || v.plummer || d.starCount < 1e6 ? 0 : Math.round(d.starCount * (v.kind === 2 ? 0.015 : v.kind === 3 ? 0.004 : 0.01)); }
/** Buracos negros estelares: cerca de um para cada duas mil estrelas, ou 100 milhões na Via Láctea. Têm numeração própria. */
export const holeCount = (g) => Math.round(describe(g).starCount * 5e-4);
/** Até onde há estrelas, em raios da galáxia. */
export const reachOf = (g) => (haloCount(g) ? HALO_SIZE * 2 : describe(g).visual.kind === 1 ? 2.1 : 1.3);

/** Quantas de n caem em uma parte de peso p. Conta uma a uma quando são poucas, aproxima pela normal quando são muitas. */
function binomial(n, p, rng) {
  if (p >= 1) return n; if (p <= 0 || n <= 0) return 0;
  if (n <= 60) { let c = 0; for (let i = 0; i < n; i++) if (rng() < p) c++; return c; }
  const mean = n * p, v = mean * (1 - p);
  if (v < 30) { // Poisson pelo lado raro
    const m = p < 0.5 ? mean : n - mean, L = Math.exp(-m); let k = 0, t = rng(); while (t > L && k < n) { t *= rng(); k++; } return p < 0.5 ? k : n - k; }
  return Math.max(0, Math.min(n, Math.round(mean + rng.gauss() * Math.sqrt(v))));
}
/** Integral de exp(-x²/s²) entre a e b, sempre positiva mesmo longe do centro. */
function bell(a, b, s) {
  if (a > 5 * s || b < -5 * s) return 1e-14 * (b - a) / s;
  a = Math.max(a, -5 * s); b = Math.min(b, 5 * s);
  const n = Math.max(1, Math.ceil((b - a) / (0.6 * s))), h = (b - a) / n, e = (x) => Math.exp(-((x / s) ** 2)); let t = 0;
  for (let i = 0; i < n; i++) { const x = a + i * h; t += e(x) + 4 * e(x + h / 2) + e(x + h); }
  return t * h / 6 / s;
}
function bellPick(a, b, s, rng) {
  if (b - a > s) for (let i = 0; i < 60; i++) { const x = rng.gauss() * s * Math.SQRT1_2; if (x >= a && x <= b) return x; }
  const m = a > 0 ? a : b < 0 ? b : 0;
  for (let i = 0; i < 40; i++) { const x = a + (b - a) * rng(); if (rng() < Math.exp((m * m - x * x) / (s * s))) return x; }
  return a + (b - a) * rng();
}
/** Integral de exp(-|z|/h) em um lado do plano. */
const slab = (a, b, h) => { if (b <= 0) [a, b] = [-b, -a]; return Math.exp(-a / h) * -Math.expm1(-(b - a) / h); };

class Node {
  constructor(tree, seed, n, base, qlo, depth, x, y, z) {
    this.tree = tree; this.seed = seed; this.n = n; this.base = base; this.qlo = qlo; this.depth = depth; this.x = x; this.y = y; this.z = z; // canto, em células de 2^-depth
    this.kids = null; this.stars = null; this.seen = 0; this.slip = null;
    this.k = n <= LEAF ? n : SHOW; this.qhi = n <= LEAF ? 1 : qlo + (1 - qlo) * SHOW / n;
    this.peak = tree.pop.brightest(qlo + (1 - qlo) / n * makeRng(seed)()); // o primeiro sorteio de `fill`: a mais brilhante da caixa, sem precisar abri-la
    const s = 2 / 2 ** depth; this.half = s / 2;
    this.cx = -1 + (x + 0.5) * s; this.cy = -1 + (y + 0.5) * s; this.cz = -1 + (z + 0.5) * s;
    this.hx = this.hy = this.hz = this.half;
    if (tree.round || tree.size !== 1) this.bend(depth);
    this.far = Math.hypot(Math.abs(this.cx) + this.hx, Math.abs(this.cy) + this.hy, Math.abs(this.cz) + this.hz);
    if (tree.disc) { const v = tree.census.visual; this.cz += lift(v, this.cx, this.cy); this.slack = (2 * Math.abs(v.warp) + 9 * v.puff) * this.half * 1.5; } else this.slack = 0;
  }
}

/** Limites de uma caixa depois de arredondada: os extremos de uma grade de pontos dela. */
Node.prototype.bend = function (depth) {
  const n = depth < 3 ? 2 : 1, lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9], h = this.half, t = this.tree, c = [this.cx, this.cy, this.cz];
  for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) for (let d = 0; d <= n; d++) { const p = [a, b, d].map((k, i) => c[i] + (k / n * 2 - 1) * h), q = t.round ? round(p, t.q) : p; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); } }
  const pad = (i) => (hi[i] - lo[i]) * 0.06, S = t.size;
  this.cx = (lo[0] + hi[0]) / 2 * S; this.cy = (lo[1] + hi[1]) / 2 * S; this.cz = (lo[2] + hi[2]) / 2 * S; this.hx = ((hi[0] - lo[0]) / 2 + pad(0)) * S; this.hy = ((hi[1] - lo[1]) / 2 + pad(1)) * S; this.hz = ((hi[2] - lo[2]) / 2 + pad(2)) * S;
};

export class Census {
  constructor(g) {
    const d = describe(g), v = d.visual;
    this.g = g; this.total = d.starCount; this.visual = v; this.R = g.R; this.tick = 0; this.nodes = 0; this.maps = null;
    this.quat = g.quat; this.inv = [-g.quat[0], -g.quat[1], -g.quat[2], g.quat[3]];
    this.real = realStars(g).slice(0, this.total);
    this.fixed = Math.min(this.total, this.real[0]?.fixed ?? 0); // as acrescentadas depois ocupam os últimos números, no lugar de estrelas sorteadas
    this.last = this.total - (this.real.length - this.fixed);
    this.home = g.id === '0.0.0.0.0' ? relative(EARTH, g.pos) : null;
    const disc = v.kind !== 1, rng = makeRng(hash(g.seed, 0xce05)), left = this.total - this.fixed;
    const bulge = coreShare(v), wide = (list) => list.some((b) => b[1] > 0.3); // bojos pequenos nem chegam perto da borda da caixa
    const young = Math.min(disc ? 0.6 : 0.01, d.sfr * YOUNG_AGE * 1e9 / 0.4 / Math.max(1, d.starCount));
    const nY = disc ? binomial(left, young, rng) : 0, nD = disc ? binomial(left - nY, 1 - bulge, rng) : 0, feh = Math.log10(Math.max(0.003, d.z));
    const balls = spheroid(v, { n: Math.max(1, left - nY - nD), total: this.total, R: g.R, rs: d.bh.none ? 0 : d.bh.rs });
    this.feh = feh; this.trees = []; let base = this.fixed;
    const add = (key, n, disc, isYoung, h) => { if (n > 0) this.trees.push({ census: this, key, n, base, disc, young: isYoung, h, feh, size: 1, q: v.bulgeQ, round: false, pop: population(isYoung, d.age, feh), seed: hash(g.seed, 0x7ee, base % 1e9, this.trees.length), root: null }); base += n; };
    add('young', nY, true, true, v.height * 0.8); add('old', nD, true, false, v.height * 1.5); add('bulge', left - nY - nD, false, false, 0);
    this.codes = new Codes(g.seed, this.fixed + 1, left);
    const gas = cloudBulge(v); if (disc && !v.plummer) for (const list of [balls, gas]) list.push([0.012, 0.5]); // e um véu ralo em volta
    for (const t of this.trees) if (!t.disc) { t.balls = balls; t.round = wide(balls); }
    const b = this.trees.find((t) => t.key === 'bulge'); this.clouds = b ? { half: 1, depth: 0, x: 0, y: 0, z: 0, tree: { ...b, balls: gas, round: wide(gas) } } : null; // a caixa em que `Catalog` sorteia nebulosas
    // Depois do último número vêm o halo e os aglomerados das nebulosas: assim, nenhuma estrela que já existia muda de número, nome ou lugar
    const H = this.haloTotal = haloCount(g), old = Math.min(-0.9, feh - 0.9); this.haloFrom = this.total; this.nestFrom = this.total + H; this.nests = new Map(); this.reach = reachOf(g);
    this.halo = H ? { census: this, key: 'halo', extra: true, n: H, base: this.haloFrom, disc: false, young: false, h: 0, feh: old, size: HALO_SIZE, q: 0.82, round: true, balls: HALO, pop: population('halo', Math.max(3, Math.min(13, d.age)), old), seed: hash(g.seed, 0x4a10), root: null } : null;
    this.all = this.halo ? [...this.trees, this.halo] : this.trees; this.haloCodes = H && new Codes(hash(g.seed, 0x4a11), this.haloFrom + 1, H);
    const nH = holeCount(g), like = this.trees.find((t) => t.key === (disc ? 'old' : 'bulge')) ?? this.trees.at(-1), last = Math.max(1.5, d.age); // espalhados como as estrelas velhas; perto deles não há brilho para ordenar, só distância
    this.holes = nH && like ? { ...like, key: 'hole', extra: true, n: nH, base: 0, seed: hash(g.seed, 0xb1ac), root: null, pop: { brightest: () => 1, at: (q, r1) => { const M = holeBirth(q); return [M, lifeTotal(M) + 0.02 + (last - 0.1) * r1]; } } } : null;
    this.holeCodes = nH && new Codes(hash(g.seed, 0xb1ad), 1, nH);
    this.job = disc ? paintDisc(g, v) : null;
  }

  /** Prepara o mapa de densidade em fatias. @returns verdadeiro quando pronto */
  prepare(ms = Infinity) {
    if (this.job) { const t = performance.now(); for (;;) { const r = this.job.next(); if (r.done) { this.maps = r.value; this.job = null; break; } if (performance.now() - t > ms) return false; } }
    for (const t of this.holes ? [...this.all, this.holes] : this.all) t.root ??= new Node(t, t.seed, t.n, t.base, 0, 0, 0, 0, 0);
    return true;
  }

  /** Pesos das oito metades de uma caixa do esferoide: cada eixo é integrado uma vez só. */
  shares(tree, k, x, y, z) {
    const s = 2 / 2 ** k, q = tree.q, w = new Array(8).fill(0), two = (i, r, f) => { const a = -1 + i * s; return [bell(a / f, (a + s) / f, r), bell((a + s) / f, (a + 2 * s) / f, r)]; };
    for (const [a, r] of tree.balls) { const X = two(x, r, 1), Y = two(y, r, 1), Z = two(z, r, q); for (let i = 0; i < 8; i++) w[i] += a * X[i & 1] * Y[i >> 1 & 1] * Z[i >> 2]; }
    return w;
  }

  /** Peso de uma caixa do disco. */
  weight(tree, k, x, y, z) {
    const s = 2 / 2 ** k, X = -1 + x * s, Y = -1 + y * s, Z = -1 + z * s;
    const cx = X + s / 2, cy = Y + s / 2, m = tree.young ? this.maps.young : this.maps.old; let w;
    if (k <= DEPTH) w = m[k][y * (1 << k) + x];
    else { // mais fino que o mapa: interpolação bilinear
      const S = 1 << DEPTH, u = (cx + 1) / 2 * S - 0.5, t = (cy + 1) / 2 * S - 0.5, i = Math.floor(u), j = Math.floor(t), at = (a, b) => m[DEPTH][Math.max(0, Math.min(S - 1, b)) * S + Math.max(0, Math.min(S - 1, a))];
      w = (at(i, j) * (1 - u + i) + at(i + 1, j) * (u - i)) * (1 - t + j) + (at(i, j + 1) * (1 - u + i) + at(i + 1, j + 1) * (u - i)) * (t - j) + 1e-12;
    }
    return w * slab(Z, Z + s, tree.h * (0.75 + 0.7 * (cx * cx + cy * cy)));
  }

  split(node) {
    if (node.kids) return node.kids;
    const kids = []; let left = node.n - node.k;
    if (left > 0) {
      const rng = makeRng(hash(node.seed, 0x5b17)), k = node.depth + 1, w = []; let sum = 0;
      if (node.tree.disc) for (let i = 0; i < 8; i++) sum += w[i] = this.weight(node.tree, k, node.x * 2 + (i & 1), node.y * 2 + (i >> 1 & 1), node.z * 2 + (i >> 2));
      else for (const x of this.shares(node.tree, k, node.x * 2, node.y * 2, node.z * 2)) sum += w[w.length] = x;
      if (!(sum > 0)) { w.fill(1); sum = 8; }
      let last = 7; while (last > 0 && !w[last]) last--;
      let base = node.base + node.k;
      for (let i = 0; i <= last && left > 0; i++) {
        const c = i === last ? left : binomial(left, w[i] / sum, rng); sum -= w[i]; left -= c;
        if (c > 0) { kids.push(new Node(node.tree, hash(node.seed, i + 1), c, base, node.qhi, k, node.x * 2 + (i & 1), node.y * 2 + (i >> 1 & 1), node.z * 2 + (i >> 2))); base += c; }
      }
    }
    this.nodes += kids.length;
    return node.kids = kids;
  }

  /** Sorteia o lugar de uma estrela dentro da caixa, no sistema da galáxia (raios da galáxia). */
  place(node, rng) {
    const s = node.half * 2, X = -1 + node.x * s, Y = -1 + node.y * s, Z = -1 + node.z * s, t = node.tree, v = this.visual;
    if (!t.disc) {
      const q = t.q, w = t.balls.map(([a, r]) => a * bell(X, X + s, r) * bell(Y, Y + s, r) * bell(Z / q, (Z + s) / q, r)); let u = rng() * w.reduce((a, b) => a + b, 0), i = 0;
      while (i < w.length - 1 && u > w[i]) u -= w[i++];
      const r = t.balls[i][1], p = [bellPick(X, X + s, r, rng), bellPick(Y, Y + s, r, rng), bellPick(Z / q, (Z + s) / q, r, rng) * q]; return t.round || t.size !== 1 ? round(p, q).map((x) => x * t.size) : p;
    }
    let { x, y } = node, px, py; const m = t.young ? this.maps.young : this.maps.old;
    if (node.depth < DEPTH) {
      for (let k = node.depth + 1; k <= DEPTH; k++) { const S = 1 << k, L = m[k]; x *= 2; y *= 2; const a = L[y * S + x], b = L[y * S + x + 1], c = L[(y + 1) * S + x], d = L[(y + 1) * S + x + 1]; let u = rng() * (a + b + c + d); if (u > a) { u -= a; if (u <= b) x++; else { u -= b; y++; if (u > c) x++; } } }
      const w = 2 / (1 << DEPTH), tri = () => rng() + rng() - 0.5; px = -1 + (x + tri()) * w; py = -1 + (y + tri()) * w; // borda macia entre células do mapa
    } else { px = X + s * rng(); py = Y + s * rng(); }
    const h = t.h * (0.75 + 0.7 * (px * px + py * py)), below = Z + s <= 0, a = Math.max(0, below ? -(Z + s) : Z), full = node.depth === 0, u = rng();
    let z = a - h * Math.log1p(u * Math.expm1(-(full ? 1 : s) / h)); if (full ? rng() < 0.5 : below) z = -z;
    return [px, py, z + lift(v, px, py)];
  }

  /** As estrelas que esta caixa mostra. Posições em anos-luz a partir do centro da galáxia, nos eixos do universo. */
  fill(node) {
    if (node.stars) return node.stars;
    const { k, tree, qlo, qhi } = node, rng = makeRng(node.seed), oldest = describe(this.g).age, pos = new Float64Array(k * 3), gen = new Float64Array(k * 4), look = new Float32Array(k * 5);
    for (let j = 0; j < k; j++) {
      const q = qlo + (qhi - qlo) * (j + rng()) / k, r1 = rng(), kk = rng(); let feh = Math.max(-3.5, tree.feh + rng.gauss() * (tree.extra ? 0.4 : 0.18) - (tree.young ? 0 : 0.1));
      let p = turn(this.quat, this.place(node, rng)).map((x) => x * this.R); let mass, age; [mass, age] = tree.pop.at(q, r1); if (!tree.extra || tree.key === 'halo') [mass, age] = within(mass, age, oldest); const hole = tree.key === 'hole' && holeState(hash(node.seed, j, 0x57a2), mass, age, feh, kk); let s = hole ? hole.s : evolve(mass, age, tree.feh, kk), V = hole ? 0 : visible(s.L, s.T);
      if (this.home) { // vizinhança do Sol: o catálogo real já conta as estrelas próximas e as que se veem a olho nu
        const h = this.home, r = [p[0] - h[0], p[1] - h[1], p[2] - h[2]]; let d = Math.hypot(...r) || 1e-6;
        if (d < 400) { const e = Math.cbrt(d ** 3 + CLEAR ** 3), f = e / d; p = r.map((x, i) => h[i] + x * f); d = e; }
        const limit = 10 ** (0.4 * (4.83 - NAKED)) * (d / 32.6156) ** 2;
        for (let i = 0; V > limit && i < 12; i++) { [mass, age] = within(...tree.pop.at(q + (1 - q) * rng(), rng()), oldest); s = evolve(mass, age, tree.feh, kk); V = visible(s.L, s.T); }
      }
      if (tree.key === 'old') feh = Math.max(-3.5, feh + 0.1 - metalDrift(age)); // no disco, quanto mais velha a estrela, menos metais havia no gás de que ela nasceu
      if (!tree.extra && node.base + j + 1 > this.last) V = 0; // lugar cedido a uma estrela real
      pos.set(p, j * 3); gen.set([mass, age, feh, kk], j * 4); look.set(hole ? hole.look : [...starColor(s.T, s.kind), V, s.R], j * 5);
    }
    return node.stars = { pos, gen, look };
  }

  /** Objeto-estrela da posição i de uma caixa. */
  star(node, i) {
    const s = this.fill(node), number = node.base + i + 1, hole = node.tree.key === 'hole'; if (!hole && number > this.last && number <= this.total) return this.byNumber(number);
    const id = `${this.g.id}*${hole ? 'x' : ''}${number}`; let st = pool.get(id);
    if (!st) { const [M0, age, feh, k] = s.gen.subarray(i * 4, i * 4 + 4); st = { star: true, id, number, tag: hole ? `X/${this.holeCodes.encode(number)}` : this.tagOf(number), region: node.tree.key, nest: node.neb, g: this.g, seed: hash(node.seed, i, 0x57a2), pos: offset(this.g.pos, s.pos.subarray(i * 3, i * 3 + 3)), rel: [...s.pos.subarray(i * 3, i * 3 + 3)], M0, age, feh, tree: node.tree.key, s: hole ? holeState(hash(node.seed, i, 0x57a2), M0, age, feh, k).s : evolve(M0, age, node.tree.feh, k) }; remember(id, st); }
    return st;
  }

  /** Aglomerado da nebulosa de posição j no catálogo, no formato de uma caixa do censo, ou null se ela não tem estrelas próprias. */
  nest(j) {
    let e = this.nests.get(j); if (e !== undefined) return e; const cat = nebulaeOf(this.g), n = cat.at(j); if (!n) return null;
    const real = cat.real.length, slot = j < real ? cat.total + j : j - real; let limit = Infinity;
    if (this.home) limit = 10 ** (0.4 * (4.83 - NAKED)) * (Math.hypot(...n.rel.map((x, i) => x - this.home[i])) / 32.6156) ** 2;
    const s = nursery(n, lookOf(n), this.feh, limit); e = s.k ? { neb: n, stars: s, k: s.k, n: s.k, base: this.nestFrom + slot * SLOTS, seed: hash(n.seed, 0x9e58), tree: { key: 'nest', extra: true, young: true, feh: this.feh } } : null;
    this.nests.set(j, e); if (this.nests.size > 80) this.nests.delete(this.nests.keys().next().value); return e;
  }
  nestOf(n) { const cat = nebulaeOf(this.g), j = n.real ? cat.real.indexOf(n) : cat.real.length + n.i; return j < 0 ? null : this.nest(j); }

  /** Designação: as do halo começam com H/ e as dos aglomerados com N/, porque têm numeração própria. */
  tagOf(number) {
    if (number <= this.total) return this.codes.encode(number); if (number <= this.nestFrom) return `H/${this.haloCodes.encode(number)}`;
    const i = number - this.nestFrom - 1; return `N/${Math.floor(i / SLOTS) + 1}-${i % SLOTS + 1}`;
  }

  /** A estrela de número n: de 1 ao total declarado na ficha da galáxia e, depois dele, as do halo e as das nebulosas. */
  byNumber(n) {
    n = Math.round(n); if (!(n >= 1)) return null;
    if (n > this.nestFrom) { const i = n - this.nestFrom - 1, slot = Math.floor(i / SLOTS), cat = nebulaeOf(this.g), e = slot < cat.size ? this.nest(slot < cat.total ? cat.real.length + slot : slot - cat.total) : null; return e && i % SLOTS < e.k ? this.star(e, i % SLOTS) : null; }
    if (n > this.total) { this.prepare(); return this.descend(this.halo.root, n - 1); }
    if (n <= this.fixed) return this.real[n - 1]; if (n > this.last) return this.real[this.fixed + n - this.last - 1];
    this.prepare(); return this.descend(this.trees.find((t) => n <= t.base + t.n).root, n - 1);
  }
  /** O buraco negro de número n. */
  hole(n) { if (!this.holes || !(n >= 1 && n <= this.holes.n)) return null; this.prepare(); return this.descend(this.holes.root, Math.round(n) - 1); }
  descend(node, i) {
    while (i >= node.base + node.k) node = this.split(node).find((c) => i < c.base + c.n);
    return this.star(node, i - node.base);
  }

  /** A estrela com esta designação, com ou sem a sigla: "HZS KQ4827-M7B3" ou "kq4827m7b3". Nos pares, " A" e " B" no fim escolhem a estrela. */
  byCode(text) {
    const two = /^(.*\S)\s+([ab])$/i.exec(text.trim()); if (two) { const s = this.byCode(two[1]), p = s && pairOf(s); return !p ? null : /b/i.test(two[2]) ? p.b : p.a; }
    const [, sigla, code] = /^\s*(?:([a-z]{2,3})\s+)?(\S.*?)\s*$/i.exec(text) ?? []; if (!code) return null;
    const [, zone, rest] = /^([hnx])\/(.+)$/i.exec(code) ?? [], nest = /^n$/i.test(zone) && /^(\d+)-(\d+)$/.exec(rest);
    if (/^x$/i.test(zone)) { const n = this.holeCodes && this.holeCodes.decode(rest); return n ? this.hole(n) : null; }
    const n = !zone ? this.codes.decode(code) : /^h$/i.test(zone) ? this.haloCodes && this.haloCodes.decode(rest) : nest && +nest[2] <= SLOTS && +nest[1] > 0 && +nest[2] > 0 ? this.nestFrom + (+nest[1] - 1) * SLOTS + +nest[2] : null, s = n && this.byNumber(n);
    return s && (!sigla || catalogOf(s.s) === sigla.toUpperCase()) ? s : null;
  }

  /** Quanto uma estrela desta caixa pode estar fora dela: perto do Sol, as sorteadas são empurradas para dar lugar às reais. No resto da galáxia, nada. */
  slip(n) {
    if (!this.home) return 0; const s = this.sun ??= turn(this.inv, this.home).map((x) => x / this.R);
    return n.slip ??= Math.hypot(Math.max(0, Math.abs(s[0] - n.cx) - n.hx), Math.max(0, Math.abs(s[1] - n.cy) - n.hy), Math.max(0, Math.abs(s[2] - n.cz) - n.hz - n.slack)) * this.R < 400 ? CLEAR : 0;
  }

  /**
   * Escolhe o que desenhar: abre primeiro as caixas que podem conter as estrelas mais brilhantes vistas daqui.
   * @param eye posição da nave em relação ao centro, eixos do universo (anos-luz)
   * @param trees populações a examinar
   * @param outside verdadeiro quando a nave já saiu da galáxia: as caixas do miolo ficam de fora, porque o disco inteiro já a representa
   * @param close verdadeiro para abrir as caixas pela distância, e não pelo brilho
   * @returns {{nodes: Node[], faint: number, done: boolean, all: boolean}} faint: menor fluxo garantido (luminosidade/ano-luz²)
   */
  look(eye, maxStars, ms, outside = false, trees = this.all, close = false) { const h = this.hunt(eye, maxStars, outside, trees, close); h.run(ms); return { nodes: h.nodes, faint: h.faint, done: h.done, all: !h.faint && h.done }; }

  /** O mesmo, em fatias: `run(ms)` avança a busca, e `nodes` e `faint` valem a qualquer momento para o que já foi aberto. */
  hunt(eye, maxStars, outside = false, trees = this.all, close = false) {
    const R = this.R, e = turn(this.inv, eye).map((x) => x / R), heap = [], tick = ++this.tick, job = { nodes: [], faint: 0, done: false, run: null }; let stars = 0;
    const rate = (n) => { const h = n.half * n.tree.size, gap = Math.hypot(Math.max(0, Math.abs(e[0] - n.cx) - n.hx), Math.max(0, Math.abs(e[1] - n.cy) - n.hy), Math.max(0, Math.abs(e[2] - n.cz) - n.hz - n.slack)), d = Math.max(h * 0.12, gap) * R;
      if (close) return n.flux = 1 / Math.max(gap, h * 1e-6) ** 2;
      n.flux = n.peak / Math.max(d - this.slip(n), d * 0.3, 1e-4) ** 2;
      return gap < h * 0.3 ? n.flux + 1e12 : n.flux; }; // as caixas em volta da nave abrem sempre, até a última: sem isso, uma anã vermelha sumiria com o sistema dela
    const push = (n) => { if (outside && (n.tree.disc || n.far < EDGE)) return; n.rate = rate(n); let i = heap.length; heap.push(n); while (i) { const p = (i - 1) >> 1; if (heap[p].rate >= n.rate) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
    const pop = () => { const top = heap[0], n = heap.pop(), L = heap.length; if (L) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= L) break; if (c + 1 < L && heap[c + 1].rate > heap[c].rate) c++; if (heap[c].rate <= n.rate) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
    for (const t of trees) push(t.root);
    job.run = (ms) => {
      if (job.done) return true; const t0 = performance.now();
      while (heap.length && stars < maxStars) {
        if (performance.now() - t0 > ms) { job.faint = heap[0].flux; return false; }
        const n = pop(); this.fill(n); n.seen = tick; job.nodes.push(n); stars += n.k; for (const c of this.split(n)) push(c);
      }
      job.faint = heap.length ? heap[0].flux : 0; job.done = true; if (this.nodes > 120000) this.prune(); return true;
    };
    return job;
  }

  /** Esquece galhos que não foram vistos agora. Eles renascem idênticos quando a nave voltar. */
  prune() { const walk = (n) => { if (n.seen < this.tick - 6) { n.kids = null; n.stars = null; } else for (const c of n.kids ?? EMPTY) walk(c); }; const all = this.holes ? [...this.all, this.holes] : this.all; for (const t of all) walk(t.root); this.nodes = 0; const count = (n) => { this.nodes++; for (const c of n.kids ?? EMPTY) count(c); }; for (const t of all) count(t.root); }

  /** As n estrelas (ou os n buracos negros) mais próximas de um ponto, da mais perto à mais longe. */
  nearest(eye, n, holes = false) {
    this.prepare(); const trees = holes ? (this.holes ? [this.holes] : []) : this.trees, out = []; for (const b of this.look(eye, n * 6 + 3000, 400, false, trees, true).nodes) { const p = b.stars.pos; for (let i = 0; i < b.k; i++) out.push([Math.hypot(p[i * 3] - eye[0], p[i * 3 + 1] - eye[1], p[i * 3 + 2] - eye[2]), b, i]); }
    return out.sort((x, y) => x[0] - y[0]).slice(0, n).map(([, b, i]) => this.star(b, i));
  }
}

/** Estrela a partir do identificador: "galáxia*número" ou "galáxia*nome" para as reais. */
export function starById(id, galaxyById) {
  const [gid, key] = String(id).split('*'), g = key && galaxyById(gid); if (!g) return null;
  if (key.endsWith(':b')) { const a = starById(id.slice(0, -2), galaxyById); return (a && pairOf(a)?.b) ?? null; }
  if (/^x\d+$/.test(key)) return censusOf(g).hole(+key.slice(1));
  return /^\d+$/.test(key) ? censusOf(g).byNumber(+key) : realStars(g).find((s) => s.id === id) ?? null;
}

const pool = new Map(), censuses = new Map();
const remember = (id, s) => { pool.set(id, s); if (pool.size > 4000) pool.delete(pool.keys().next().value); };
export function censusOf(g) {
  let c = censuses.get(g.id);
  if (c) censuses.delete(g.id); else c = new Census(g);
  censuses.set(g.id, c); if (censuses.size > 3) censuses.delete(censuses.keys().next().value); // as três últimas visitadas
  return c;
}
