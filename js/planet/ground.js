// O chão dos mundos sólidos: a altura de cada ponto, em metros, calculada no processador.
//
// `base` repete, número por número, a função height() de glsl-planet.js, que pinta o planeta visto do espaço: por isso as montanhas e
// crateras ficam no mesmo lugar. A placa calcula o sorteio com 32 bits, e Math.fround imita o arredondamento dela. Sem isso, o relevo diverge.
// `detail` continua dali para baixo, até a escala de metros, com um sorteio de inteiros que não depende da placa.
// Sem Three.js nem DOM: roda nos processos paralelos (js/render/terrain-worker.js) e nos testes.
import { hash, makeRng } from '../core/rng.js';
import { lookOf } from './looks.js';
import { makeRock, rockSpec } from './rock.js';
import { stonesOf } from './stones.js';

const F = Math.fround, floor = Math.floor, abs = Math.abs, exp = Math.exp, RAD = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const LY_M = 9.4607e15;
const OCT = 7; // oitavas do mapa de 2.048 pontos

/** Todo mundo com superfície: sólido ou coberto de água, com ou sem ar, redondo ou irregular. */
export function landable(b) {
  if (!b?.body || b.gas) return false;
  return b.landable ??= lookOf(b).mode !== 'gas';
}

/** Tudo o que o cálculo do chão precisa saber de um corpo, em números simples, para ir a outro processo. */
export function groundSpec(b) {
  const o = lookOf(b), r = makeRng(hash(b.seed, 0x5eed)), S = [F(r() * 40), F(r() * 40), F(r() * 40)], R = b.R * LY_M;
  if (o.mode === 'rock') return { id: b.id, S, R, tall: R, flat: 0, seed: hash(b.seed, 0x6d0), map: null, bump: 1, rock: rockSpec(b, o), stones: stonesOf(b, o), green: 0, look: { crater: o.crater, crack: 0 }, marks: [] }; // a forma inteira é relevo
  // Montanhas mais altas onde a gravidade é fraca, até o limite de uma fração do raio
  const tall = o.relief * Math.min(0.012 * R, 4200 / Math.sqrt(Math.max(0.004, b.gravity)));
  return { id: b.id, S, R, tall, flat: b.flat ?? 0, seed: hash(b.seed, 0x6d0), map: o.extra ?? o.map ?? null, real: !!o.extra, bump: 0.02 * o.relief * R / tall, stones: stonesOf(b, o), green: o.extra ? 1 : b.bio === 2 ? o.veg : 0, // na Terra, quem diz onde é verde é a foto
   
    look: Object.fromEntries(['freq', 'relief', 'ridge', 'dune', 'crater', 'crack', 'lava', 'belt', 'sea', 'ice', 'eye'].map((k) => [k, o[k]])),
    marks: o.marks.slice(0, 8).map((m) => ({ type: m.type, r: m.r, k: m.k, d: [Math.cos(m.lat * RAD) * Math.cos(m.lon * RAD), Math.cos(m.lat * RAD) * Math.sin(m.lon * RAD), Math.sin(m.lat * RAD)] })) };
}

/** Ruído da placa. Os oito cantos de cada célula ficam guardados: pontos vizinhos quase sempre caem na mesma. */
export function gpuNoise() {
  const N = 8192, keys = new Float64Array(N * 3).fill(NaN), vals = new Float64Array(N * 8), c1 = F(0.1031), k1 = F(31.32);
  const h31 = (x, y, z) => { x = F(F(x) * c1); y = F(F(y) * c1); z = F(F(z) * c1); x = F(x - floor(x)); y = F(y - floor(y)); z = F(z - floor(z)); const d = F(F(F(x * F(z + k1)) + F(y * F(y + k1))) + F(z * F(x + k1))); x = F(x + d); y = F(y + d); z = F(z + d); const r = F(F(x + y) * z); return r - floor(r); };
  return (x, y, z) => {
    const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const s = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & (N - 1), a = s * 3, b = s * 8;
    if (keys[a] !== i || keys[a + 1] !== j || keys[a + 2] !== k) { keys[a] = i; keys[a + 1] = j; keys[a + 2] = k; for (let q = 0; q < 8; q++) vals[b + q] = h31(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)); }
    const p = vals[b] + (vals[b + 1] - vals[b]) * u, q = vals[b + 2] + (vals[b + 3] - vals[b + 2]) * u, r = vals[b + 4] + (vals[b + 5] - vals[b + 4]) * u, t = vals[b + 6] + (vals[b + 7] - vals[b + 6]) * u, m = p + (q - p) * v;
    return m + (r + (t - r) * v - m) * w;
  };
}
/** Crateras da placa: raio e centro da que existe em cada célula. */
export function gpuCraters() {
  const N = 4096, keys = new Float64Array(N * 3).fill(NaN), vals = new Float64Array(N * 6), c = [F(0.1031), F(0.1030), F(0.0973)], k2 = F(33.33), o = [0, 0, 0];
  const h33 = (x, y, z) => { x = F(F(x) * c[0]); y = F(F(y) * c[1]); z = F(F(z) * c[2]); x = F(x - floor(x)); y = F(y - floor(y)); z = F(z - floor(z)); const d = F(F(F(x * F(y + k2)) + F(y * F(x + k2))) + F(z * F(z + k2))); x = F(x + d); y = F(y + d); z = F(z + d); const p = F(F(x + y) * z), q = F(F(x + x) * y), r = F(F(y + x) * x); o[0] = p - floor(p); o[1] = q - floor(q); o[2] = r - floor(r); };
  const cell = (i, j, k) => { const s = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & (N - 1), a = s * 3, b = s * 6; if (keys[a] !== i || keys[a + 1] !== j || keys[a + 2] !== k) { keys[a] = i; keys[a + 1] = j; keys[a + 2] = k; h33(i + 3.7, j + 3.7, k + 3.7); vals[b] = 0.09 + 0.27 * o[0] * o[0]; vals[b + 1] = o[1]; vals[b + 2] = o[2]; h33(i + 11.1, j + 11.1, k + 11.1); for (let q = 0; q < 3; q++) vals[b + 3 + q] = 0.27 + 0.46 * o[q]; } return b; };
  return (x, y, z, dens) => {
    const i = floor(x), j = floor(y), k = floor(z), sx = x - i >= 0.5 ? 1 : -1, sy = y - j >= 0.5 ? 1 : -1, sz = z - k >= 0.5 ? 1 : -1; let h = 0;
    for (let q = 0; q < 8; q++) {
      const gx = i + (q & 1) * sx, gy = j + ((q >> 1) & 1) * sy, gz = k + (q >> 2) * sz, b = cell(gx, gy, gz); if (vals[b + 2] > dens) continue;
      const R = vals[b], dx = x - gx - vals[b + 3], dy = y - gy - vals[b + 4], dz = z - gz - vals[b + 5], d = Math.sqrt(dx * dx + dy * dy + dz * dz) / R; if (d > 2.6) continue;
      let bowl = d < 1 ? (d * d - 1) * Math.min(1, 0.6 + 0.4 * vals[b + 1]) : 0; if (R > 0.2) bowl = Math.max(bowl, -0.62 + 0.35 * exp(-d * d * 40));
      const e = (d - 1) * (d < 1 ? 6 : 3.2); h += (bowl + exp(-e * e) * 0.42) * R;
    } return h;
  };
}

/** Sorteio do detalhe: ruído e crateras em grades de 2^k metros. */
function fineNoise(seed) {
  const N = 16384, keys = new Int32Array(N * 4).fill(0x7fffffff), vals = new Float32Array(N * 8);
  const h = (x, y, z, k) => { let a = Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841) ^ Math.imul(z, 0xcb1ab31f) ^ Math.imul(k + 77, 0x9e3779b1) ^ seed; a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d); a = Math.imul(a ^ (a >>> 12), 0x297a2d39); return ((a ^ (a >>> 15)) >>> 0) / 4294967296; };
  const slot = (i, j, k, o) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791) ^ Math.imul(o, 40503)) & (N - 1);
  const noise = (x, y, z, o) => {
    const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); w = w * w * w * (w * (w * 6 - 15) + 10);
    const s = slot(i, j, k, o), a = s * 4, b = s * 8; if (keys[a] !== i || keys[a + 1] !== j || keys[a + 2] !== k || keys[a + 3] !== o) { keys[a] = i; keys[a + 1] = j; keys[a + 2] = k; keys[a + 3] = o; for (let q = 0; q < 8; q++) vals[b + q] = h(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2), o); }
    const p = vals[b] + (vals[b + 1] - vals[b]) * u, q = vals[b + 2] + (vals[b + 3] - vals[b + 2]) * u, r = vals[b + 4] + (vals[b + 5] - vals[b + 4]) * u, t = vals[b + 6] + (vals[b + 7] - vals[b + 6]) * u, m = p + (q - p) * v;
    return m + (r + (t - r) * v - m) * w;
  };
  return { noise, h };
}

export const START = 0.0075; // radianos: onde o relevo do mapa termina e o detalhe começa
/** @param image mapa real { W, H, data: brilho de 0 a 1 }, para os corpos que têm um */
export function makeGround(spec, image = null) {
  const { S, R, tall, look: L, marks } = spec, n3 = gpuNoise(), pits = gpuCraters(), { noise, h: dice } = fineNoise(spec.seed | 0);
  const fbm = (x, y, z, n) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * n3(x, y, z); t += a; const X = y * 2.03 + 1.7, Y = z * 2.03 + 9.2; z = x * 2.03 + 3.1; x = X; y = Y; a *= 0.5; } return s / t; };
  const rock = spec.rock && makeRock(spec.rock, { n3, fbm, pits });
  const ridge = (x, y, z, n) => { let s = 0, a = 0.5, t = 0, w = 1; for (let i = 0; i < n; i++) { let r = 1 - abs(n3(x, y, z) * 2 - 1); r *= r; s += a * r * w; w = clamp(r * 1.6, 0, 1); t += a; const X = y * 2.07 + 5.1, Y = z * 2.07 + 2.7; z = x * 2.07 + 8.3; x = X; y = Y; a *= 0.5; } return s / t; };
  const cracks = (x, y, z) => { let c = 0; const a = x * 2.3, b = y * 2.3, e = z * 2.3; let X = x * 1.7 + (n3(a, b, e) - 0.5) * 0.9, Y = y * 1.7 + (n3(a + 17.3, b + 17.3, e + 17.3) - 0.5) * 0.9, Z = z * 1.7 + (n3(a + 41.7, b + 41.7, e + 41.7) - 0.5) * 0.9; for (let i = 0; i < 4; i++) { const w = 0.012 + 0.012 * (i & 1), v = abs(fbm(X, Y, Z, 3) - 0.5); c = Math.max(c, smooth(w * 1.7, w * 0.2, v) * (0.55 + 0.45 * n3(x * 4 + i * 9, y * 4 + i * 9, z * 4 + i * 9))); const x1 = Z * 1.55 + 3.3, y1 = X * 1.55 + 3.3; Z = Y * 1.55 + 3.3; X = x1; Y = y1; } return c; };
  const marksH = (x, y, z) => { let h = 0; marks.forEach((m, i) => { const t = m.type; if (!t) return; const d = Math.acos(clamp(x * m.d[0] + y * m.d[1] + z * m.d[2], -1, 1)) / m.r; if (d > 3) return; const a = d + (n3(x * 9 + i * 7, y * 9 + i * 7, z * 9 + i * 7) - 0.5) * 0.12;
    if (t === 1 || t === 4) h += ((a < 1 ? Math.max(a * a - 1, -0.55) * 0.8 : 0) + 0.45 * exp(-(((a - 1) * 5) ** 2)) + 0.3 * exp(-a * a * 60)) * m.r * 9 * (t === 4 ? 0.5 : 1); else if (t === 3) h += Math.sin(a * 26) * 0.35 * smooth(1, 0.75, a) * m.k;
    else { const f = x * 7 + n3(x * 6, y * 6, z * 6) * 0.5; h -= 0.3 * smooth(1, 0.5, a) * smooth(0.35, 0, abs(f - floor(f) - 0.5)); } }); return h; };
  const light = (x, y, z) => { // brilho do mapa, suavizado por uma B-spline cúbica: entre os pontos dele não pode haver quinas
    const { W, H, data } = image, u = (Math.atan2(y, x) / (2 * Math.PI) + 0.5) * W - 0.5, v = (0.5 - Math.asin(clamp(z, -1, 1)) / Math.PI) * H - 0.5, i = floor(u), j = floor(v), w = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], a = w(u - i), b = w(v - j); let s = 0;
    for (let q = 0; q < 4; q++) { const row = clamp(j + q - 1, 0, H - 1) * W; for (let p = 0; p < 4; p++) s += a[p] * b[q] * data[row + ((i + p - 1) % W + W) % W]; } return s; };

  /** Relevo visto do espaço, sem unidade, de cerca de -1,5 a 1,5. (x, y, z): direção a partir do centro. */
  function height(x, y, z) {
    if (rock) return rock.reach(x, y, z) - 1;
    const f = L.freq, qx = x * f + S[0], qy = y * f + S[1], qz = z * f + S[2]; let h;
    if (spec.real) { // Terra: a altitude vem do mapa, que guarda a raiz quadrada dela: 0,15 é o nível do mar, e 0,95, o topo do Everest
      const e = light(x, y, z); const up = Math.max(0, e - 0.15) / 0.8; return e < 0.1 ? (e - 0.1) * 3 : 0.008 * smooth(0.1, 0.17, e) + up * up * 8848 / tall + (fbm(qx * 24, qy * 24, qz * 24, 4) - 0.5) * 0.6 * up;
    }
    if (image) h = light(x, y, z) * 1.1 + (fbm(qx * 9, qy * 9, qz * 9, OCT) - 0.5) * 0.7 * L.relief;
    else {
      const a = qx * 1.4, b = qy * 1.4, c = qz * 1.4; h = (fbm(qx + (n3(a, b, c) - 0.5) * 0.8, qy + (n3(a + 17.3, b + 17.3, c + 17.3) - 0.5) * 0.8, qz + (n3(a + 41.7, b + 41.7, c + 41.7) - 0.5) * 0.8, OCT) - 0.5) * 3;
      if (L.ridge > 0) { const m = smooth(-0.1, 0.6, h + (n3(qx * 2.1 + 5, qy * 2.1 + 5, qz * 2.1 + 5) - 0.5) * 1.2); if (m > 0) h += (ridge(qx * 3.1, qy * 3.1, qz * 3.1, OCT) - 0.25) * L.ridge * m * 0.9; }
      if (L.dune > 0) h += Math.sin((x * 23 + y * 9 + z * 61) * 2.4 + fbm(qx * 5, qy * 5, qz * 5, 3) * 22) * 0.05 * L.dune * smooth(0.45, 0.65, n3(qx * 2 + 9, qy * 2 + 9, qz * 2 + 9));
    }
    if (L.crater > 0) { let g = 2.6, A = L.sea > -1.5 ? smooth(L.sea - 0.05, L.sea + 0.1, h) : 1; if (A > 0) for (let k = 0; k < OCT; k++) { h += pits(x * g + S[0] * 1.3 + k * 5, y * g + S[1] * 1.3 + k * 5, z * g + S[2] * 1.3 + k * 5, Math.min(0.8, 0.42 * L.crater + 0.05 * k)) / g * 13 * Math.min(1, L.crater) * A; g *= 1.95; A *= 0.95; } }
    if (L.crack > 0) h -= cracks(x + S[0] * 0.1, y + S[1] * 0.1, z + S[2] * 0.1) * 0.25 * L.crack;
    if (L.lava > 0) h -= 0.35 * L.lava * smooth(0.12, 0, abs(fbm(qx * 2.6, qy * 2.6, qz * 2.6, 4) - 0.5));
    if (L.belt > 0) h += 1.1 * L.belt * exp(-((z * 28) ** 2)) * (0.6 + 0.8 * n3(x * 30, y * 30, z * 30));
    return h + marksH(x, y, z);
  }

  /** Quanta vegetação há em um ponto, de 0 a 1: a mancha que solidFrag pinta com a cor das plantas. Na Terra, quem decide é a cor da foto, na placa. @param over altura sobre o mar, sem unidade */
  function green(x, y, z, over) {
    if (!spec.green) return 0; if (spec.real) return 1; const f = L.freq, qx = x * f + S[0], qy = y * f + S[1], qz = z * f + S[2], cold = abs(z) + (fbm(qx * 4, qy * 4, qz * 4, 4) - 0.5) * 0.16;
    const wet = smooth(0.36, 0.6, fbm(qx * 1.7 + 71, qy * 1.7 + 71, qz * 1.7 + 71, 4) + 0.12 * Math.cos(Math.asin(clamp(z, -1, 1)) * 6)), warm = smooth(L.ice + 0.02, L.ice - 0.25, cold) * smooth(0.95, 0.35, over), m = -0.25 + 0.5 * (L.eye - 0.5);
    return smooth(0.12, 0.6, wet * warm * spec.green) * (L.eye > 0 ? smooth(m - 0.1, m + 0.2, x) : 1);
  }

  const top = Math.max(rock ? 1 : 3, Math.min(13, Math.round(Math.log2(R * START)))), pock = clamp(L.crater, 0, 1), out = { h: 0, coarse: 0, tone: 0 }; // top: a maior grade do detalhe tem 2^top metros
  /**
   * Detalhe em metros no ponto (x, y, z), também em metros. Soma grades de 2^top até 2^last metros.
   * `coarse` para uma grade antes: é a altura que o bloco maior, de onde este nasceu, tem no mesmo ponto.
   */
  function detail(x, y, z, last) {
    let h = 0, tone = 0, coarse = 0; fresh = 0; const g0 = 2 ** -top, wild = 0.35 + 1.3 * noise(x * g0 * 0.6 + 40, y * g0 * 0.6, z * g0 * 0.6, 60);
    for (let o = top; o >= last; o--) {
      if (o === last) coarse = h; const s = 2 ** o, g = 1 / s, n = noise(x * g, y * g, z * g, o) - 0.5; h += n * s * 0.085 * wild * (0.55 + 0.45 * (o - 1) / top); tone += n * 0.34;
      if (L.crack > 0.05 && o > 4 && o < 12) { const r = 1 - abs(noise(x * g * 0.7 + 9, y * g * 0.7, z * g * 0.7, o + 100) * 2 - 1) * 9; if (r > 0) h += r * r * s * 0.03 * L.crack; }
      const c = o + 1; if (pock > 0.02 && c <= top) h += holes(x, y, z, c, wild); // crateras: grade com o dobro do tamanho, para a borda caber na malha
    }
    out.h = h; out.coarse = coarse; out.tone = clamp(tone + fresh, -1, 1); return out;
  }
  let fresh = 0; const pit = new Float64Array(4096 * 5), pitKey = new Int32Array(4096 * 4).fill(0x7fffffff);
  function holes(x, y, z, o, wild) {
    const s = 2 ** o, X = x / s, Y = y / s, Z = z / s, i = floor(X), j = floor(Y), k = floor(Z), sx = X - i >= 0.5 ? 1 : -1, sy = Y - j >= 0.5 ? 1 : -1, sz = Z - k >= 0.5 ? 1 : -1, dens = Math.min(0.72, pock * 1.1); let h = 0;
    for (let q = 0; q < 8; q++) {
      const a = i + (q & 1) * sx, b = j + ((q >> 1) & 1) * sy, c = k + (q >> 2) * sz, e = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791) ^ Math.imul(o, 40503)) & 4095, K = e * 4, V = e * 5;
      if (pitKey[K] !== a || pitKey[K + 1] !== b || pitKey[K + 2] !== c || pitKey[K + 3] !== o) { pitKey[K] = a; pitKey[K + 1] = b; pitKey[K + 2] = c; pitKey[K + 3] = o; if (dice(a, b, c, o + 200) > dens) pit[V] = 0; else { const r = dice(a, b, c, o + 300); pit[V] = 0.1 + 0.25 * r * r; for (let m = 0; m < 3; m++) pit[V + 1 + m] = 0.3 + 0.4 * dice(a, b, c, o + 400 + m * 50); pit[V + 4] = dice(a, b, c, o + 600); } }
      const r = pit[V]; if (!r) continue; const dx = X - a - pit[V + 1], dy = Y - b - pit[V + 2], dz = Z - c - pit[V + 3], d2 = (dx * dx + dy * dy + dz * dz) / (r * r); if (d2 > 5.3) continue;
      const d = Math.sqrt(d2), u = pit[V + 4], age = 0.18 + 0.82 * u * u, t = d - 1, rim = t * (t < 0 ? 5 : 2.6); // a maioria é antiga e rasa; poucas são novas e fundas
      h += ((d < 1 ? (d2 - 1) * 0.42 : 0) + 0.11 * exp(-rim * rim)) * r * s * age; if (u > 0.86) fresh += (u - 0.86) * 4 * smooth(2.3, 0.7, d);
    } return h * (0.7 + 0.3 * wild);
  }
  // Mar: uma superfície lisa, na altura em que solidFrag o pinta. O detalhe diminui perto dela, para o litoral não virar mil ilhas
  const sea = L.sea > -1.5 ? L.sea * tall : -Infinity, calm = (h) => (sea === -Infinity ? 1 : h - sea < -80 ? 0 : 0.05 + 0.95 * smooth(0, 900, h - sea));
  return { spec, height, detail, green, noise, top, R, tall, rock, sea, calm };
}
