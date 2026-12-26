// Pedras soltas, cascalho e grama: onde ficam, de que tamanho são e que forma têm.
//
// O sorteio é próprio, semeado pelo corpo e pelo bloco do terreno: não toca no gerador do universo, e o mesmo lugar tem sempre as mesmas
// pedras. Cada bloco do último nível leva as pedras de até 1,2 m; blocos maiores levam as grandes, que aparecem de mais longe.
// O cascalho e a grama são sorteados pela placa, sobre uma cópia da malha do bloco (`field`). Sem Three.js nem DOM.
import { hash, makeRng } from '../core/rng.js';
import { deepest, faceDir, GRID, sideOf } from './chunk.js';

const V = GRID + 1, POWER = 2.3, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, fract = (x) => x - Math.floor(x);
/** Faixas de tamanho, em metros. `up`: quantos níveis acima do último bloco elas moram. */
export const TIERS = [{ up: 0, from: 0.25, to: 1.2 }, { up: 3, from: 1.2, to: 6 }, { up: 5, from: 6, to: 16 }];
export const STRIDE = 12; // números por pedra: posição 3, giro 4, meias medidas 3, semente, tamanho
export const PEBBLES = 4; // pedrinhas de 5 cm ou mais por metro quadrado, onde a densidade é 1
/** Pedras com `d` metros ou mais em cada metro quadrado. As pequenas são muito mais comuns, como nas fotos das sondas em Marte. */
export const perMeter = (d) => 0.1 * (d / 0.25) ** -POWER;

/** Quantas pedras um mundo tem e como elas são. sharp: quinas vivas (alto) ou gastas pela água e pelo vento (baixo); flat: espessura mínima; own: quanto a cor é da rocha, e não do chão em volta. */
export function stonesOf(b, o) {
  if (o.mode === 'rock') return { dens: 2.2, sharp: 16, flat: 0.6, own: 0 };
  const k = { mars: [1.3, 12, 0.5, 0.3], desert: [0.7, 9, 0.5, 0.3], venus: [1.5, 18, 0.28, 0.2], titan: [0.9, 5, 0.55, 0.3], terra: [0.4, 8, 0.5, 0.85], ocean: [0.4, 8, 0.5, 0.85], snowball: [0.5, 14, 0.5, 0.2], lava: [1, 22, 0.45, 0.3], molten: [0.5, 22, 0.45, 0.3], volcanic: [0.7, 14, 0.45, 0.3], cracked: [0.4, 20, 0.5, 0.1] }[b.cls] ?? [0.45 + 0.9 * clamp(o.crater), 18, 0.55, 0.15];
  return { dens: k[0], sharp: k[1], flat: k[2], own: k[3] };
}

// ---- Forma ----
// Uma pedra é uma esfera cortada por doze planos, esticada em três medidas. As quinas se arredondam conforme `sharp`. A placa usa as mesmas contas
const g = (1 + Math.sqrt(5)) / 2;
export const PLANES = [[0, 1, g], [0, -1, g], [0, 1, -g], [0, -1, -g], [1, g, 0], [-1, g, 0], [1, -g, 0], [-1, -g, 0], [g, 0, 1], [g, 0, -1], [-g, 0, 1], [-g, 0, -1]].map((p, i) => { const q = p.map((x, k) => x + 0.55 * (fract((i * 3 + k + 1) * 0.754877) - 0.5)), l = Math.hypot(...q); return q.map((x) => +(x / l).toFixed(4)); });
export const CUTS = PLANES.map((_, i) => +(3.1 + 1.618 * i).toFixed(3)), NEAREST = 0.56;
const cut = (i, seed) => NEAREST + (1 - NEAREST) * fract(seed * CUTS[i]);
/** 1 na superfície, menos dentro e mais fora. x, y, z: em meias medidas da pedra. */
export function stoneAt(x, y, z, seed, sharp) { let s = Math.hypot(x, y, z) ** sharp; for (let i = 0; i < 12; i++) { const n = PLANES[i], d = (x * n[0] + y * n[1] + z * n[2]) / cut(i, seed); if (d > 0) s += d ** sharp; } return s ** (1 / sharp); }
const turn = ([x, y, z, w], [a, b, c], k = 1) => { x *= k; y *= k; z *= k; const u = 2 * (y * c - z * b), v = 2 * (z * a - x * c), t = 2 * (x * b - y * a); return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u]; };
/** Quanto subir de `p`, na direção `up`, até o topo da pedra, ou null se a vertical não passa por ela. A: pedras de um bloco; i: qual delas. */
export function stoneTop(A, i, p, up, sharp) {
  const o = i * STRIDE, q = [A[o + 3], A[o + 4], A[o + 5], A[o + 6]], S = [A[o + 7], A[o + 8], A[o + 9]], r = [p[0] - A[o], p[1] - A[o + 1], p[2] - A[o + 2]], a = turn(q, r, -1).map((x, k) => x / S[k]), u = turn(q, up, -1).map((x, k) => x / S[k]), uu = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, au = a[0] * u[0] + a[1] * u[1] + a[2] * u[2], in2 = au * au - uu * (a[0] ** 2 + a[1] ** 2 + a[2] ** 2 - 1); if (in2 <= 0) return null;
  const e = Math.sqrt(in2), f = (t) => stoneAt(a[0] + u[0] * t, a[1] + u[1] * t, a[2] + u[2] * t, A[o + 10], sharp); let lo = (-au - e) / uu, hi = (-au + e) / uu; const end = hi;
  for (let k = 0; k < 14; k++) { const m = lo + (hi - lo) * 0.382, n = lo + (hi - lo) * 0.618; if (f(m) < f(n)) hi = n; else lo = m; } lo = (lo + hi) / 2; if (f(lo) > 1) return null; hi = end;
  for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (f(m) > 1) hi = m; else lo = m; } return (lo + hi) / 2;
}

// ---- Lugar ----
/** Nível dos blocos que levam cada faixa, ou -1 se o corpo é pequeno demais para ela. */
export const tierLevel = (R, t) => { const l = deepest(R) - TIERS[t].up; return l >= 0 ? l : -1; };
/** Trechos com mais e com menos pedras, de 0,1 a 2. */
const patch = ({ noise: n, R }, x, y, z) => { const s = Math.min(260, R / 3), t = Math.min(45, R / 12); return 0.1 + 1.9 * smooth(0.3, 0.72, 0.6 * n(x / s, y / s, z / s, 71) + 0.4 * n(x / t, y / t, z / t, 72)); };
/** Ponto da malha em (x, y), em quadrados do bloco: o triângulo que está na tela. */
export function onGrid(c, x, y) { const i = Math.min(GRID - 1, Math.floor(x)), j = Math.min(GRID - 1, Math.floor(y)), s = x - i, t = y - j, m = Math.max(s, t), n = Math.min(s, t), a = (j * V + i) * 3, b = a + (s >= t ? 3 : V * 3), d = a + V * 3 + 3, P = c.pos; return [0, 1, 2].map((q) => P[a + q] * (1 - m) + P[b + q] * (m - n) + P[d + q] * n); }

/** Pedras de um bloco. @param m Mason do corpo @param c bloco já construído @param deep último nível deste corpo @returns Float32Array com STRIDE números por pedra, das maiores para as menores, ou null */
export function scatter(m, c, f, level, ix, iy, deep) {
  const { g } = m, { R, tall, spec, sea } = g, k = spec.stones, t = k ? TIERS.findIndex((_, i) => tierLevel(R, i) === level) : -1; if (t < 0) return null;
  const { from, to } = TIERS[t], n = 2 ** level, mean = Math.hypot(...c.origin) / R, area = (sideOf(R, level) * (spec.rock ? mean : 1)) ** 2 * 0.8, rng = makeRng(hash(spec.seed, 0x57 + t, f, ix, iy)), tries = Math.min(1400, Math.round(area * k.dens * 2 * (perMeter(from) - perMeter(to)))), squash = 1 - spec.flat, flat = level === deep, last = Math.max(1, Math.round(Math.log2(sideOf(R, deep) / GRID * 3))), out = [];
  const near = (x, y) => onGrid(c, x * GRID, y * GRID); // na malha do bloco: basta para decidir se a pedra fica, e custa pouco
  /** Ponto do chão, em metros, a partir do centro do bloco. Longe do último nível, pela conta exata, que é cara: só para as que ficam. */
  const spot = (x, y) => { const u = -1 + 2 * (ix + x) / n, v = -1 + 2 * (iy + y) / n, d = faceDir(f, u, v), l = Math.hypot(...d); d[0] /= l; d[1] /= l; d[2] /= l; const h = m.base(f, u, v, deep, d), q = spec.rock ? R + h : R, r = R + Math.max(sea, h + g.detail(d[0] * q, d[1] * q, d[2] * q, last).h * g.calm(h)); return [d[0] * r - c.origin[0], d[1] * r - c.origin[1], d[2] * r * squash - c.origin[2]]; };
  const e = clamp(1 / sideOf(R, level), 1e-3, 0.02);
  for (let i = 0; i < tries; i++) {
    const x = rng() * (1 - e), y = rng() * (1 - e), keep = rng() * 2, size = from * (1 - rng() * (1 - (from / to) ** POWER)) ** (-1 / POWER), a = rng(), b = rng(), s = rng(), yaw = rng() * Math.PI * 2, lean = rng() * rng() * 0.7, way = rng() * Math.PI * 2, bury = rng(), seed = rng(); // todos os sorteios antes de qualquer recusa: uma pedra a menos não muda as outras
    let p = near(x, y); const w = p.map((v, q) => v + c.origin[q]), r = Math.hypot(w[0], w[1], w[2] / squash); if (r - R < sea + 0.3 || keep > patch(g, ...w)) continue; if (spec.green && keep > patch(g, ...w) * (1 - 0.65 * g.green(w[0] / r, w[1] / r, w[2] / squash / r, (r - R - sea) / tall))) continue; // onde há solo vivo, menos pedras à mostra
    const A = near(x + e, y), B = near(x, y + e), u = A.map((v, q) => v - p[q]), v = B.map((z, q) => z - p[q]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...N) || 1, up = N.map((z) => z / l); if (!spec.rock && (up[0] * w[0] + up[1] * w[1] + up[2] * w[2]) / Math.hypot(...w) < 0.76) continue; // em ladeiras íngremes elas rolam
    if (!flat) { p = spot(x, y); if (g.sea > -Infinity && Math.hypot(...p.map((v, q) => (v + c.origin[q]) / (q === 2 ? squash : 1))) - R < sea + 0.3) continue; }
    const S = [size / 2 * (1 + 0.25 * a), size / 2 * (0.62 + 0.38 * b), size / 2 * (k.flat + (1 - k.flat) * s)], q = pose(up, yaw, lean, way), sink = S[2] * (0.45 * bury - 0.12); out.push([size, p[0] + up[0] * sink, p[1] + up[1] * sink, p[2] + up[2] * sink, ...q, ...S, seed]);
  }
  if (!out.length) return null; out.sort((p, q) => q[0] - p[0]); const A = new Float32Array(out.length * STRIDE); out.forEach((s, i) => { A.set(s.slice(1), i * STRIDE); A[i * STRIDE + 11] = s[0]; }); return A;
}
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
/** Giro que põe a pedra de pé sobre o chão `up`, virada em `yaw` e tombada em `lean`. */
function pose(up, yaw, lean, way) { const q = up[2] > -0.9999 ? [-up[1], up[0], 0, 1 + up[2]] : [1, 0, 0, 0], l = Math.hypot(...q), s = Math.sin(lean / 2); return mul(mul(q.map((x) => x / l), [Math.cos(way) * s, Math.sin(way) * s, 0, Math.cos(lean / 2)]), [0, 0, Math.sin(yaw / 2), Math.cos(yaw / 2)]); }

/** Cópia da malha para a placa: posição e, no quarto número, grama (parte inteira, de 0 a 255) e cascalho (fração). Só no último nível. */
export function field(m, c, f, level, ix, iy, deep) {
  const { g } = m, { spec, R, tall } = g; if (level !== deep || !spec.stones) return null; const out = new Float32Array(V * V * 4), n = 2 ** level, squash = 1 - spec.flat;
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const o = j * V + i, p = [0, 1, 2].map((q) => c.pos[o * 3 + q]), w = p.map((x, q) => x + c.origin[q]), over = -c.wet[o] * tall, wet = g.sea > -Infinity && over < 0.3, d = faceDir(f, -1 + 2 * (ix + i / GRID) / n, -1 + 2 * (iy + j / GRID) / n), l = Math.hypot(...d), N = c.nrm, steep = 1 - (d[0] * N[o * 4] + d[1] * N[o * 4 + 1] + d[2] * N[o * 4 + 2]) / l / 32767; let green = 0;
    if (spec.green && !wet) { green = g.green(d[0] / l, d[1] / l, d[2] / l, -c.wet[o]) * smooth(1.2, 5, over) * smooth(0.28, 0.14, steep); if (green > 0) green *= smooth(0.14, 0.46, 0.62 * g.noise(w[0] / 19, w[1] / 19, w[2] / 19, 81) + 0.38 * g.noise(w[0] / 5, w[1] / 5, w[2] / 5, 82)); }
    const stony = wet ? 0 : clamp(spec.stones.dens * patch(g, ...w) / 3) * (1 - 0.8 * green); out.set(p, o * 4); out[o * 4 + 3] = Math.round(green * 255) + Math.min(0.998, stony);
  } return out;
}
