// Estrelas duplas e buracos negros estelares.
//
// A companheira não entra na conta de estrelas da ficha da galáxia: ela pertence à estrela do censo que a acompanha (A), e o
// sorteio dela é à parte, para nenhuma outra estrela mudar de número, nome ou lugar. O identificador é o de A mais ":b".
// As duas giram em torno do baricentro. A fica no lugar dado pelo censo, e B e o baricentro são vetores a partir dela, em anos-luz.
import { hash, makeRng } from '../core/rng.js';
import { orbit, orbitPoint, kepler, basis } from '../planet/orbit.js';
import { evolve, lifeMS, lifeTotal, visible, M_MIN, M_MAX, M_NS, starColor } from './evolution.js';

const AU_LY = 1 / 63241.1, RSUN_AU = 0.00465047, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const RS_RSUN = 2.95325 / 695700; // raio de Schwarzschild de uma massa solar, em raios solares

/** Um sistema em cada quatro é enorme, e um em cada vinte é colossal. Tem sorteio próprio. Esses sistemas são sempre de estrela única. */
export function scale(seed, dead) { const r = makeRng(hash(seed, 0x6a4d)), u = r(); if (dead || u > 0.27) return null; const huge = u < 0.05; return { want: huge ? r.int(14, 20) : r.int(9, 14), voids: huge ? r.int(2, 3) : r.int(1, 2), outer: huge ? 2 : r.int(1, 2), at: [r.int(2, 4), r.int(6, 8), r.int(10, 12)] }; }

// ---- Limites de estabilidade (Holman e Wiegert, 1999), em unidades da separação ----
/** Até onde um planeta pode orbitar só uma das estrelas. mu: fração da massa que está na outra. */
export const innerLimit = (mu, e) => Math.max(0.02, 0.464 - 0.38 * mu - 0.631 * e + 0.586 * mu * e + 0.15 * e * e - 0.198 * mu * e * e);
/** A partir de onde um planeta pode orbitar as duas. mu: fração da massa que está na menor. */
export const outerLimit = (mu, e) => 1.6 + 5.1 * e - 2.22 * e * e + 4.12 * mu - 4.27 * e * mu - 5.09 * mu * mu + 4.61 * e * e * mu * mu;
/** Raio do lóbulo de Roche (Eggleton, 1983), em unidades da separação: maior que isso, a estrela derrama gás na outra. */
export const roche = (m, other) => { const q = Math.cbrt(m / other); return 0.49 * q * q / (0.6 * q * q + Math.log(1 + q)); };

/** Órbita estável mais interna, em raios de Schwarzschild, conforme o giro (0 a 1). */
export function isco(a) { const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a)), z2 = Math.sqrt(3 * a * a + z1 * z1); return (3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2))) / 2; }

const SHARE = { sub: 0.42, wd: 0.22, ns: 0.1, bh: 0.24, wr: 0.45, lbv: 0.4 }, giant = (k) => ['rgb', 'clump', 'hb', 'agb', 'carbon', 'cepheid', 'bright', 'bsg', 'ysg', 'rsg'].includes(k);
/**
 * Sorteia a companheira de uma estrela.
 * @returns {{M0, s, sep, e}|null} massa inicial, estado, separação (UA) e excentricidade
 */
export function mate(seed, M0, age, feh, s) {
  const r = makeRng(hash(seed, 0xb17a)), hole = s.kind === 'bh', share = s.kind === 'ms' ? (M0 < 0.5 ? 0.28 : M0 < 1.3 ? 0.42 : M0 < 2.5 ? 0.5 : 0.6) : SHARE[s.kind] ?? (giant(s.kind) ? 0.4 : 0);
  if (r() > share || scale(seed, s.kind === 'wd' || s.kind === 'ns' || hole)) return null;
  const V = visible(s.L, s.T); let m, b = null;
  for (let i = 0; i < 6 && !b; i++) { // a do censo é sempre a mais brilhante das duas: é o brilho dela que se vê de longe
    if (hole) { m = clamp(0.25 * (1 - r()) ** -0.62, 0.15, 40); if (lifeTotal(m) < age) m = clamp(lifeMS(1) / age, 0.2, 0.9); }
    else m = i === 0 && r() < 0.2 ? Math.min(M_MAX * 0.9, M0 * r.range(1.05, 3)) : Math.max(M_MIN, M0 * r.range(0.12, 1) ** 0.8);
    const t = evolve(m, age, feh, r()), gone = t.kind === 'wd' || t.kind === 'ns' || t.kind === 'bh'; if (hole ? !gone : m > M0 ? gone && visible(t.L, t.T) <= V : visible(t.L, t.T) <= V) b = t;
  }
  if (!b) return null;
  const R = s.R + b.R, least = 3.4 * R * RSUN_AU, u = r(); let sep = u < 0.42 ? 10 ** r.range(-1.1, 0.05) * clamp(M0, 0.3, 4) ** 0.33 : u < 0.6 ? 10 ** r.range(0.1, 1.2) : 10 ** r.range(1.3, 3), e = sep < 0.12 ? 0.02 * r() : clamp(0.32 + r.gauss() * 0.2, 0, 0.8);
  if (sep < least) sep = least * r.range(1, 2.2);
  if (hole && r() < 0.35) { sep = b.R * RSUN_AU / roche(b.m, s.m) * r.range(1, 1.25); e = 0.01 * r(); } // binária de raios X: a estrela quase toca o próprio lóbulo
  if (sep * (1 - e) < least * 0.8) e *= 0.2;
  return { M0: m, s: b, sep, e };
}

/** Quanto gás o buraco negro recebe da companheira: 0 (adormecido) a 1. */
export function feeding(hole, s, sep, e = 0) { const fill = s.R * RSUN_AU / (sep * (1 - e) * roche(s.m, hole.m)), windy = s.L > 3e4; return fill > 0.8 ? 1 : fill > 0.35 && windy ? 0.6 : 0; }
/** Estado de um buraco negro que recebe gás: o disco brilha, sobretudo em raios X. */
export const fed = (s, acc) => (acc ? { ...s, acc, L: 220 * acc * s.m, T: 6e6 } : { ...s, acc: 0 });
/** Buraco negro sorteado, já com o disco que a companheira alimenta. `lit`: a luz que se vê dele de longe, que é a da companheira. */
export function holeState(seed, M0, age, feh, k) {
  const s = evolve(M0, age, feh, k), b = mate(seed, M0, age, feh, s); if (!b) return { s: fed(s, 0), look: [0, 0, 0, 0, s.R] };
  return { s: fed(s, feeding(s, b.s, b.sep, b.e)), look: [...starColor(b.s.T, b.s.kind), visible(b.s.L, b.s.T), s.R] };
}

/** Une duas estrelas: põe B e o baricentro nos seus lugares e guarda a órbita. */
export function join(a, b, { sep, e = 0, days = null, real = false }) {
  const r = makeRng(hash(a.seed, 0x0b17)), m = a.s.m + b.s.m, v = () => [r.gauss(), r.gauss(), r.gauss()], frame = basis(v(), v()), o = { ...orbit(r, sep, e, 0), frame }; o.E = kepler(o.M, o.e); o.days = days ?? 365.25 * Math.sqrt(sep ** 3 / m);
  const d = orbitPoint(o, o.E).map((x) => x * sep * AU_LY), pair = { a, b, sep, e: o.e, orbit: o, days: o.days, d, bary: d.map((x) => x * b.s.m / m), real, frame };
  b.pos = { c: a.pos.c, l: a.pos.l, d }; b.rel = a.rel.map((x, i) => x + d[i]); a.pair = b.pair = pair; b.lead = a;
  return pair;
}

/** Par de uma estrela, ou null se ela é solitária. */
export function pairOf(star) {
  if (star.pair !== undefined) return star.pair;
  const m = mate(star.seed, star.M0, star.age, star.feh, star.s); if (!m) return star.pair = null;
  return join(star, { star: true, id: `${star.id}:b`, number: star.number, tag: star.tag, region: star.region, nest: star.nest, g: star.g, tree: star.tree, seed: hash(star.seed, 0xb), M0: m.M0, age: star.age, feh: star.feh, s: m.s }, m);
}
/** A estrela que dá nome ao sistema: a própria, ou A quando ela é a companheira. */
export const leadOf = (s) => { pairOf(s); return s.lead ?? s; };
/** Massa inicial de uma estrela que virou buraco negro: função de Kroupa acima de 22 sóis. */
export const holeBirth = (u) => (M_NS ** -1.3 + u * (M_MAX ** -1.3 - M_NS ** -1.3)) ** (-1 / 1.3);
