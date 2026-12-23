// O censo de uma galáxia: cada uma das N estrelas da ficha técnica existe, com número, lugar e história próprios.
//
// Guardar 200 bilhões de estrelas é impossível, então elas são sorteadas de forma hierárquica. A galáxia é uma caixa com N
// estrelas. A caixa mostra as suas mais brilhantes e reparte as demais, sem perder nenhuma, entre oito caixas menores,
// na proporção da densidade de cada uma. Só abrimos as caixas que a nave consegue enxergar, e o sorteio é sempre o mesmo.
import { hash, makeRng } from '../core/rng.js';
import { describe } from '../universe/galaxy.js';
import { offset, relative, EARTH } from '../universe/position.js';
import { turn } from '../universe/sky.js';
import { evolve, population, visible, starColor, YOUNG_AGE } from './evolution.js';
import { DEPTH, lift, paintDisc, spheroid } from './density.js';
import { realStars } from './famous.js';
import { catalogOf, Codes } from './names.js';

const SHOW = 24, LEAF = 34;          // estrelas mostradas por caixa; caixas com até LEAF mostram todas
const CLEAR = 25, NAKED = 3.3;       // perto do Sol só valem estrelas reais: raio (anos-luz) e magnitude em que o catálogo é completo
export const EMPTY = Object.freeze([]);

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
    this.kids = null; this.stars = null; this.seen = 0;
    this.k = n <= LEAF ? n : SHOW; this.qhi = n <= LEAF ? 1 : qlo + (1 - qlo) * SHOW / n;
    this.peak = tree.pop.brightest(qlo);
    const s = 2 / (1 << depth); this.half = s / 2;
    this.cx = -1 + (x + 0.5) * s; this.cy = -1 + (y + 0.5) * s; this.cz = -1 + (z + 0.5) * s;
    if (tree.disc) { const v = tree.census.visual; this.cz += lift(v, this.cx, this.cy); this.slack = (2 * Math.abs(v.warp) + 9 * v.puff) * this.half * 1.5; } else this.slack = 0;
  }
}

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
    const bulge = !disc ? 1 : v.kind === 5 ? 0.985 : Math.min(0.9, Math.max(0.02, v.bulge));
    const young = Math.min(disc ? 0.6 : 0.01, d.sfr * YOUNG_AGE * 1e9 / 0.4 / Math.max(1, d.starCount));
    const nY = disc ? binomial(left, young, rng) : 0, nD = disc ? binomial(left - nY, 1 - bulge, rng) : 0, feh = Math.log10(Math.max(0.003, d.z));
    this.feh = feh; this.trees = []; let base = this.fixed;
    const add = (key, n, disc, isYoung, h) => { if (n > 0) this.trees.push({ census: this, key, n, base, disc, young: isYoung, h, pop: population(isYoung, d.age, feh), seed: hash(g.seed, 0x7ee, base % 1e9, this.trees.length), root: null }); base += n; };
    add('young', nY, true, true, v.height * 0.8); add('old', nD, true, false, v.height * 1.5); add('bulge', left - nY - nD, false, false, 0);
    this.codes = new Codes(g.seed, this.fixed + 1, left);
    this.balls = spheroid(v); if (disc && !v.plummer) this.balls.push([0.012, 0.5]);
    this.job = disc ? paintDisc(g, v) : null;
  }

  /** Prepara o mapa de densidade em fatias. @returns verdadeiro quando pronto */
  prepare(ms = Infinity) {
    if (this.job) { const t = performance.now(); for (;;) { const r = this.job.next(); if (r.done) { this.maps = r.value; this.job = null; break; } if (performance.now() - t > ms) return false; } }
    for (const t of this.trees) t.root ??= new Node(t, t.seed, t.n, t.base, 0, 0, 0, 0, 0);
    return true;
  }

  weight(tree, k, x, y, z) {
    const s = 2 / (1 << k), X = -1 + x * s, Y = -1 + y * s, Z = -1 + z * s;
    if (!tree.disc) { let w = 0; const q = this.visual.bulgeQ; for (const [a, r] of this.balls) w += a * bell(X, X + s, r) * bell(Y, Y + s, r) * bell(Z / q, (Z + s) / q, r); return w; }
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
      for (let i = 0; i < 8; i++) sum += w[i] = this.weight(node.tree, k, node.x * 2 + (i & 1), node.y * 2 + (i >> 1 & 1), node.z * 2 + (i >> 2));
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
      const q = v.bulgeQ, w = this.balls.map(([a, r]) => a * bell(X, X + s, r) * bell(Y, Y + s, r) * bell(Z / q, (Z + s) / q, r)); let u = rng() * w.reduce((a, b) => a + b, 0), i = 0;
      while (i < w.length - 1 && u > w[i]) u -= w[i++];
      const r = this.balls[i][1]; return [bellPick(X, X + s, r, rng), bellPick(Y, Y + s, r, rng), bellPick(Z / q, (Z + s) / q, r, rng) * q];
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
    const { k, tree, qlo, qhi } = node, rng = makeRng(node.seed), pos = new Float64Array(k * 3), gen = new Float64Array(k * 4), look = new Float32Array(k * 5);
    for (let j = 0; j < k; j++) {
      const q = qlo + (qhi - qlo) * (j + rng()) / k, r1 = rng(), kk = rng(), feh = Math.max(-3.5, this.feh + rng.gauss() * 0.18 - (tree.young ? 0 : 0.1));
      let p = turn(this.quat, this.place(node, rng)).map((x) => x * this.R); let mass, age; [mass, age] = tree.pop.at(q, r1); let s = evolve(mass, age, this.feh, kk), V = visible(s.L, s.T);
      if (this.home) { // vizinhança do Sol: o catálogo real já conta as estrelas próximas e as que se veem a olho nu
        const h = this.home, r = [p[0] - h[0], p[1] - h[1], p[2] - h[2]]; let d = Math.hypot(...r) || 1e-6;
        if (d < 400) { const e = Math.cbrt(d ** 3 + CLEAR ** 3), f = e / d; p = r.map((x, i) => h[i] + x * f); d = e; }
        const limit = 10 ** (0.4 * (4.83 - NAKED)) * (d / 32.6156) ** 2;
        for (let i = 0; V > limit && i < 12; i++) { [mass, age] = tree.pop.at(q + (1 - q) * rng(), rng()); s = evolve(mass, age, this.feh, kk); V = visible(s.L, s.T); }
      }
      if (node.base + j + 1 > this.last) V = 0; // lugar cedido a uma estrela real
      pos.set(p, j * 3); gen.set([mass, age, feh, kk], j * 4); look.set([...starColor(s.T, s.kind), V, s.R], j * 5);
    }
    return node.stars = { pos, gen, look };
  }

  /** Objeto-estrela da posição i de uma caixa. */
  star(node, i) {
    const s = this.fill(node), number = node.base + i + 1; if (number > this.last) return this.byNumber(number);
    const id = `${this.g.id}*${number}`; let st = pool.get(id);
    if (!st) { const [M0, age, feh, k] = s.gen.subarray(i * 4, i * 4 + 4); st = { star: true, id, number, tag: this.codes.encode(number), g: this.g, seed: hash(node.seed, i, 0x57a2), pos: offset(this.g.pos, s.pos.subarray(i * 3, i * 3 + 3)), rel: [...s.pos.subarray(i * 3, i * 3 + 3)], M0, age, feh, tree: node.tree.key, s: evolve(M0, age, this.feh, k) }; remember(id, st); }
    return st;
  }

  /** A estrela de número n (de 1 ao total declarado na ficha da galáxia). */
  byNumber(n) {
    n = Math.round(n); if (!(n >= 1 && n <= this.total)) return null;
    if (n <= this.fixed) return this.real[n - 1]; if (n > this.last) return this.real[this.fixed + n - this.last - 1];
    this.prepare(); let node = this.trees.find((t) => n <= t.base + t.n).root; const i = n - 1;
    while (i >= node.base + node.k) node = this.split(node).find((c) => i < c.base + c.n);
    return this.star(node, i - node.base);
  }

  /** A estrela com esta designação, com ou sem a sigla: "HZS KQ4827-M7B3" ou "kq4827m7b3". */
  byCode(text) {
    const [, sigla, code] = /^\s*(?:([a-z]{2,3})\s+)?(\S.*?)\s*$/i.exec(text) ?? []; if (!code) return null;
    const n = this.codes.decode(code), s = n && this.byNumber(n);
    return s && (!sigla || catalogOf(s.s) === sigla.toUpperCase()) ? s : null;
  }

  /**
   * Escolhe o que desenhar: abre primeiro as caixas que podem conter as estrelas mais brilhantes vistas daqui.
   * @param eye posição da nave em relação ao centro, eixos do universo (anos-luz)
   * @returns {{nodes: Node[], faint: number, done: boolean, all: boolean}} faint: menor fluxo garantido (luminosidade/ano-luz²)
   */
  look(eye, maxStars, ms) {
    const t0 = performance.now(), R = this.R, e = turn(this.inv, eye).map((x) => x / R), heap = [], out = [], home = this.home ? CLEAR : 0; let stars = 0, faint = 0, done = true; this.tick++;
    const rate = (n) => { const h = n.half, gap = (a, b) => Math.max(0, Math.abs(a - b) - h), d = Math.max(h * 0.12, Math.hypot(gap(e[0], n.cx), gap(e[1], n.cy), Math.max(0, gap(e[2], n.cz) - n.slack))) * R; return n.peak / Math.max(d - home, d * 0.3, 1e-4) ** 2; };
    const push = (n) => { n.rate = rate(n); let i = heap.length; heap.push(n); while (i) { const p = (i - 1) >> 1; if (heap[p].rate >= n.rate) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
    const pop = () => { const top = heap[0], n = heap.pop(), L = heap.length; if (L) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= L) break; if (c + 1 < L && heap[c + 1].rate > heap[c].rate) c++; if (heap[c].rate <= n.rate) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
    for (const t of this.trees) push(t.root);
    while (heap.length) {
      const n = heap[0]; if (stars >= maxStars) { faint = n.rate; break; }
      if ((!n.stars || (!n.kids && n.n > n.k)) && performance.now() - t0 > ms) { faint = n.rate; done = false; break; }
      pop(); this.fill(n); n.seen = this.tick; out.push(n); stars += n.k; for (const c of this.split(n)) push(c);
    }
    if (this.nodes > 45000) this.prune();
    return { nodes: out, faint, done, all: !faint && done };
  }

  /** Esquece galhos que não foram vistos agora. Eles renascem idênticos quando a nave voltar. */
  prune() { const walk = (n) => { if (n.seen !== this.tick) { n.kids = null; n.stars = null; } else for (const c of n.kids ?? EMPTY) walk(c); }; for (const t of this.trees) walk(t.root); this.nodes = 0; const count = (n) => { this.nodes++; for (const c of n.kids ?? EMPTY) count(c); }; for (const t of this.trees) count(t.root); }
}

/** Estrela a partir do identificador: "galáxia*número" ou "galáxia*nome" para as reais. */
export function starById(id, galaxyById) {
  const [gid, key] = String(id).split('*'), g = key && galaxyById(gid); if (!g) return null;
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
