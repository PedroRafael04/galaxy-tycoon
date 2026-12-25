// Vida das estrelas: de massa inicial e idade para fase, luminosidade, raio e temperatura.
// Tabelas aproximadas de modelos estelares (sequência principal) e receitas simples para as fases finais.
import { hash } from '../core/rng.js';

const lg = Math.log10;
/** Interpolação log-log em uma tabela [[x, y], …]. */
const curve = (rows) => {
  const X = rows.map((r) => lg(r[0])), Y = rows.map((r) => lg(r[1]));
  return (x) => { const v = lg(x); let i = 0; while (i < X.length - 2 && v > X[i + 1]) i++; return 10 ** (Y[i] + (Y[i + 1] - Y[i]) * (v - X[i]) / (X[i + 1] - X[i])); };
};
/** Tempo na sequência principal, em bilhões de anos. */
export const lifeMS = curve([[0.08, 1.2e4], [0.2, 1.3e3], [0.5, 100], [0.8, 24], [1, 10], [1.5, 2.7], [2, 1.15], [3, 0.36], [5, 0.1], [8, 0.036], [10, 0.024], [15, 0.0128], [25, 0.0074], [40, 0.0049], [60, 0.0037], [120, 0.0027]]);
export const zamsL = curve([[0.08, 3e-4], [0.1, 8e-4], [0.12, 1.6e-3], [0.2, 5e-3], [0.3, 0.011], [0.5, 0.036], [0.7, 0.15], [0.8, 0.26], [1, 0.7], [1.2, 1.7], [1.5, 5], [2, 16], [3, 80], [5, 550], [8, 3000], [10, 5800], [15, 2e4], [25, 8e4], [40, 2.3e5], [60, 5.2e5], [120, 1.7e6]]);
export const zamsR = curve([[0.08, 0.1], [0.1, 0.12], [0.2, 0.22], [0.3, 0.3], [0.5, 0.46], [0.7, 0.64], [0.8, 0.74], [1, 0.89], [1.2, 1.1], [1.5, 1.45], [2, 1.7], [3, 2], [5, 2.7], [8, 3.6], [10, 4], [15, 5], [25, 6.6], [40, 8.7], [60, 11], [120, 17]]);
export const M_MIN = 0.08, M_MAX = 120, M_WD = 8, M_NS = 22; // acima de M_NS sobra um buraco negro, que tem censo próprio e não entra na conta de estrelas

export const teff = (L, R) => 5772 * (L / (R * R)) ** 0.25;
export const radiusOf = (L, T) => Math.sqrt(L) * (5772 / T) ** 2;
/** Fase pós-sequência principal, em bilhões de anos. */
export const lifePost = (M) => lifeMS(M) * (M < 2 ? 0.15 : 0.1);
export const lifeTotal = (M) => lifeMS(M) + lifePost(M);

/** Massa cuja vida (função decrescente) vale t. */
function massFor(life, t) {
  let a = lg(M_MIN), b = lg(M_MAX);
  if (life(M_MAX) >= t) return M_MAX;
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (life(10 ** m) > t) a = m; else b = m; }
  return 10 ** a;
}
/** Estrela de massa M e idade t trazida para dentro da idade `max` da galáxia, na mesma fase da vida. */
export const within = (M, t, max) => (t <= max ? [M, t] : [lifeMS(M) > t ? M : massFor(lifeMS, lifeMS(M) * max / t), max]);
/** Metais que faltavam no gás do disco quando nasceu uma estrela que hoje tem `age` bilhões de anos (dex): pouco nos últimos 8, muito antes disso. */
export const metalDrift = (age) => 0.02 * Math.min(age, 8) + 0.09 * Math.max(0, age - 8);
/** Tempo (bilhões de anos) que uma estrela leva para se contrair até a sequência principal. */
export const settling = (M) => 0.04 * M ** (M < 1 ? -1.3 : -2.5);
/** Massa de hidrogênio (sóis) que virou hélio na sequência principal: a energia emitida até a idade t dividida por 0,71% de mc². */
export const burnt = (M, t) => { const f = Math.min(1, t / lifeMS(M)); return 0.00952 * zamsL(M) * lifeMS(M) * (10 ** (0.34 * f) - 1) / (0.34 * Math.LN10); };
/** Subida pelo ramo gigante: quanto mais brilhante, mais depressa passa. x: fração do tempo; d: subida total em log L. */
const climb = (x, d) => -lg(1 - x * (1 - 10 ** (-0.8 * d))) / 0.8;
const hayashi = (L, M, feh) => 4850 * (L / 30) ** -0.075 * M ** 0.06 * 10 ** (-0.03 * feh);

/**
 * Estado de uma estrela. M: massa inicial (sóis), t: idade (bilhões de anos), feh: [Fe/H], k: sorteio 0..1 para variações.
 * @returns {{kind, m, L, R, T, period?, magnetar?}} kind: ms, sub, rgb, clump, hb, agb, carbon, cepheid, bsg, ysg, rsg, lbv, wr, wd, ns, bh
 */
export function evolve(M, t, feh = 0, k = 0.5) {
  const tms = lifeMS(M), f = t / tms, L0 = zamsL(M), R0 = zamsR(M), poor = 10 ** (-0.03 * Math.max(-2.5, feh)); // pobres em metal: menores e mais quentes
  const grow = M > 1.5 ? 2 : 1;
  if (f < 1) { const L = L0 * 10 ** (0.34 * f), R = R0 * 10 ** ((0.09 * f + 0.12 * f ** 3) * grow) / poor ** 2; return { kind: 'ms', m: M, L, R, T: teff(L, R) }; }
  const Le = L0 * 10 ** 0.34, Re = R0 * 10 ** (0.21 * grow), tp = lifePost(M), u = (t - tms) / tp;
  if (u < 1) {
    if (M < M_WD) {
      const lb = Math.max(lg(Le) + 0.2, 0.9), out = (kind, L, T, m = M) => ({ kind, m, L, T, R: radiusOf(L, T) });
      if (u < 0.45) { const x = u / 0.45, L = Le * (10 ** lb / Le) ** x, T0 = teff(Le, Re); return out('sub', L, T0 + (hayashi(L, M, feh) - T0) * x ** 1.3); }
      if (u < 0.8) { const L = 10 ** (lb + climb((u - 0.45) / 0.35, Math.max(0.5, 3.35 - lb))); return out('rgb', L, hayashi(L, M, feh), M * 0.98); }
      if (u < 0.96) {
        if (M < 2) return feh < -0.9 ? out('hb', 45, 5600 + 8000 * k * k, M * 0.8) : out('clump', 50 + 20 * k, 4650 + 250 * k, M * 0.9);
        const L = 60 * (M / 2) ** 3.1 * (0.8 + 0.5 * k), T = M > 3.5 && k > 0.45 ? 5100 + 1500 * (k - 0.45) : 4900 - 60 * M;
        return out(T > 5150 && M > 3.8 ? 'cepheid' : 'clump', L, T, M * 0.98);
      }
      const L = 10 ** (2.2 + Math.max(0, lg(M)) + climb((u - 0.96) / 0.04, 1.6)), T = hayashi(L, M, feh) * 0.92, late = L > 3000;
      return late && M > 1.4 && M < 4.2 && k < 0.6 ? out('carbon', L, 2500 + 700 * k, M * 0.8) : out('agb', L, T, M * 0.85);
    }
    const Lp = Le * (1.05 + 0.25 * u), T0 = teff(Le, Re), out = (kind, T, m, L = Lp) => ({ kind, m, L, T, R: radiusOf(L, T) });
    if (M < 30) {
      if (u < 0.12) { const x = u / 0.12; return out(x < 0.6 ? 'bsg' : 'ysg', T0 * (4300 / T0) ** (x * 0.95), M * 0.97); }
      if (M < 20 && u > 0.5 && u < 0.66) return out('bsg', 9500 + 7000 * k, M * 0.92);
      return out('rsg', 3950 - 550 * u * (0.6 + 0.4 * k), M * (0.95 - 0.2 * u));
    }
    if (u < (M > 55 ? 0.25 : 0.4)) return k < 0.35 ? out('lbv', 9000 + 17000 * k * 2, M * 0.75) : out('bsg', T0 * (0.75 - 0.3 * k), M * 0.8);
    const x = (u - 0.25) / 0.75, T = 45000 + 130000 * x * x * (0.6 + 0.5 * k); return out('wr', T, Math.max(8, M * (0.55 - 0.25 * x)), Lp * (0.8 - 0.35 * x));
  }
  const tc = Math.max(1e-5, t - tms - tp); // tempo desde a morte
  if (M < M_WD) {
    const m = Math.min(1.36, 0.109 * M + 0.394 + 0.02 * k), R = 0.0126 * (m / 0.6) ** (-1 / 3) * Math.sqrt(Math.max(0.12, 1 - (m / 1.44) ** (4 / 3))) * 1.2, L = 1.3e-3 * (m / 0.6) * tc ** -1.35;
    const Lc = Math.min(L, 300); return { kind: 'wd', m, L: Lc, R, T: teff(Lc, R) };
  }
  if (M >= M_NS) { // com poucos metais, o vento leva menos massa embora e o buraco negro nasce mais pesado
    const poor = Math.max(0, Math.min(1, -feh / 1.5)), m = Math.min(45, 5 + 3 * k + (M - M_NS) * (0.15 + 0.22 * poor) * (0.6 + 0.6 * k)); return { kind: 'bh', m, L: 1e-12, T: 2.73, R: m * 2.95325 / 695700, spin: 0.05 + 0.9 * (k * 7.31 % 1), acc: 0 };
  }
  const magnetar = k < 0.1 && tc < 1e-4, m = 1.17 + 0.75 * k * k + (M > 17 ? 0.2 : 0), R = (12.6 - 1.2 * k) / 695700, T = Math.max(4e4, 1.1e6 * (tc / 1e-5) ** -0.12 * (tc > 1e-3 ? (tc / 1e-3) ** -0.35 : 1));
  return { kind: 'ns', m, R, T, L: R * R * (T / 5772) ** 4, period: magnetar ? 2 + 9 * k * 10 : Math.sqrt(0.0004 + 0.35 * (0.3 + k) * (tc / 0.005)), magnetar };
}

// ---- Cor e luz visível ----
const BC = [[2000, -5.5], [2500, -4], [3000, -2.7], [3500, -1.75], [4000, -1.05], [4500, -0.6], [5000, -0.32], [5772, -0.09], [7000, 0], [8500, -0.02], [10000, -0.3], [15000, -1.2], [20000, -1.95], [30000, -3], [45000, -4.1], [1e5, -6.4], [2e5, -8.5], [1e6, -13.5], [1e7, -21]];
/** Correção bolométrica: quanto da luz foge do visível. */
export function bolometric(T) { let i = 0; while (i < BC.length - 2 && T > BC[i + 1][0]) i++; const [a, b] = [BC[i], BC[i + 1]]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, Math.log(T / a[0]) / Math.log(b[0] / a[0]))); }
/** Luminosidade no visível, em sóis. */
export const visible = (L, T) => L * 10 ** (0.4 * (bolometric(T) + 0.09));

const RAMP = [[2000, 1, 0.13, 0.02], [2700, 1, 0.24, 0.06], [3300, 1, 0.36, 0.13], [3900, 1, 0.5, 0.24], [4700, 1, 0.66, 0.4], [5400, 1, 0.82, 0.6], [6000, 1, 0.93, 0.8], [7000, 0.93, 0.95, 1], [8500, 0.74, 0.84, 1], [11000, 0.56, 0.71, 1], [18000, 0.42, 0.58, 1], [32000, 0.33, 0.47, 1], [6e4, 0.36, 0.4, 1], [2e5, 0.5, 0.42, 1]];
/** Cor em luz linear. As diferenças são um pouco exageradas em relação ao olho humano, para que a variedade apareça. */
export function starColor(T, kind) {
  if (kind === 'carbon') return [1, 0.12, 0.03];
  let i = 0; while (i < RAMP.length - 2 && T > RAMP[i + 1][0]) i++;
  const a = RAMP[i], b = RAMP[i + 1], x = Math.max(0, Math.min(1, Math.log(T / a[0]) / Math.log(b[0] / a[0])));
  return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * x);
}

// ---- População: quantas estrelas de cada tipo ----
/** Integral da função de massa inicial de Kroupa entre a e b. */
function imf(a, b) {
  const part = (lo, hi, p, k) => (hi > lo ? k * (hi ** (1 - p) - lo ** (1 - p)) / (1 - p) : 0);
  return part(Math.min(a, 0.5), Math.min(b, 0.5), 1.3, 1) + part(Math.max(a, 0.5), Math.max(b, 0.5), 2.3, 0.5);
}
const YOUNG = [0, 0.001, 0.002, 0.003, 0.004, 0.006, 0.008, 0.012, 0.018, 0.027, 0.04, 0.06, 0.1, 0.17, 0.3, 0.6];
export const YOUNG_AGE = YOUNG.at(-1);
const cache = new Map();

/**
 * Tabela de uma população, da estrela mais brilhante à mais apagada.
 * `at(q, r1, r2)` devolve [massa inicial, idade] do quantil q (0 = a mais brilhante).
 */
export function population(young, age, feh) {
  const halo = young === 'halo'; if (halo) young = false; // halo: só estrelas nascidas no começo da galáxia
  age = Math.max(1.5, Math.round(age * 2) / 2); feh = Math.round(feh * 2) / 2;
  const key = young ? `y${feh}` : `${halo ? 'h' : 'o'}${age},${feh}`; if (cache.has(key)) return cache.get(key);
  const edges = young ? YOUNG : halo ? Array.from({ length: 9 }, (_, i) => age - 2.5 + 2.5 * i / 8) : Array.from({ length: 25 }, (_, i) => YOUNG_AGE + (age - YOUNG_AGE) * i / 24), cells = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const t0 = edges[i], t1 = edges[i + 1], t = (t0 + t1) / 2, off = massFor(lifeMS, t), dead = massFor(lifeTotal, t), end = Math.min(M_MAX, t > lifeTotal(M_NS) ? M_NS : dead);
    const bins = (a, b, n, log) => { for (let j = 0; j < n && b > a * 1.000001; j++) { const e = (x) => (log ? a * (b / a) ** x : a + (b - a) * x), m0 = e(j / n), m1 = e((j + 1) / n), s = evolve((m0 + m1) / 2, t, feh, 0.5), w = imf(m0, m1) * (t1 - t0); if (w > 0) cells.push({ m0, m1, t0, t1, t, w, V: visible(s.L, s.T) }); } };
    bins(M_MIN, off, 56, true); bins(off, dead, 28, false); bins(dead, end, 16, true);
  }
  cells.sort((a, b) => b.V - a.V);
  const n = cells.length, sum = cells.reduce((s, c) => s + c.w, 0), cum = new Float64Array(n + 1), top = new Float64Array(n);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + cells[i].w / sum;
  for (let i = 0; i < n; i++) top[i] = cells[i].V;
  const find = (q) => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m + 1] < q) lo = m + 1; else hi = m; } return lo; };
  const pop = { cells, brightest: (q) => top[find(q)] * 1.6,
    at(q, r1) { const c = cells[find(q)], m = c.m0 + (c.m1 - c.m0) * r1; return [m, lifeMS(m) > c.t1 ? c.t0 + (c.t1 - c.t0) * Math.max(0.01, r1 * 977 % 1) : c.t]; } }; // perto do fim da vida a idade fica no centro da faixa, para não sair da fase sorteada
  cache.set(key, pop); return pop;
}
export const starSeed = (seed, i) => hash(seed, i, 0x57a2);
