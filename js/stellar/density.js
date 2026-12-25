// Onde ficam as estrelas: o mesmo desenho de braços, barras e anéis que o shader pinta (glsl.js, bakeFrag),
// recalculado na CPU para que cada estrela nasça no lugar certo em qualquer computador.
const f = Math.fround;
const hash21 = (x, y) => { // idêntico ao h21 do shader, em precisão simples
  let a = f(x * f(123.34)); a = f(a - Math.floor(a)); let b = f(y * f(456.21)); b = f(b - Math.floor(b));
  const d = f(f(a * f(a + f(45.32))) + f(b * f(b + f(45.32)))); a = f(a + d); b = f(b + d); const m = f(a * b); return m - Math.floor(m);
};
function n2(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = hash21(i, j), b = hash21(i + 1, j), c = hash21(i, j + 1), d = hash21(i + 1, j + 1);
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}
function fbm(x, y, oct = 5) { let s = 0, a = 0.5; for (let i = 0; i < oct; i++) { s += a * n2(x, y); const t = 1.6 * x - 1.2 * y + 7.3; y = 1.2 * x + 1.6 * y + 7.3; x = t; a *= 0.5; } return s; }
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lum = (c) => 0.3 * c[0] + 0.5 * c[1] + 0.2 * c[2];

export const DEPTH = 8, SIDE = 1 << DEPTH; // mapa de 256 x 256

/** Soma o mapa em níveis cada vez mais grossos: pyramid[k] tem 2^k x 2^k células. */
function pyramid(map) {
  const out = []; out[DEPTH] = map;
  for (let k = DEPTH - 1; k >= 0; k--) { const S = 1 << k, up = out[k + 1], m = out[k] = new Float64Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * 2 * S * 2 + x * 2; m[y * S + x] = up[i] + up[i + 1] + up[i + 2 * S] + up[i + 2 * S + 1]; } }
  return out;
}

/** Densidade do disco vista de cima, em duas populações: estrelas jovens (braços, anéis) e velhas (disco liso, barra). */
export function* paintDisc(g, v) {
  const young = new Float64Array(SIDE * SIDE), old = new Float64Array(SIDE * SIDE), sx = (g.seed % 977) * 0.37 + 3, sy = sx * 1.7, { kind, floc } = v, ring = v.ring;
  const cx = fbm(sx, sy), cy = fbm(sx + 31, sy + 31), D = lum(g.colors.disk), A = lum(g.colors.arm);
  for (let j = 0; j < SIDE; j++) {
    for (let i = 0; i < SIDE; i++) {
      const X = (i + 0.5) / SIDE * 2 - 1, Y = (j + 0.5) / SIDE * 2 - 1; let x = X, y = Y * v.wind;
      const out = Math.hypot(X, Y); if (out > 1.25) continue;
      const wx = fbm(x * 2.3 + sx, y * 2.3 + sy) - cx, wy = fbm(x * 2.3 + sx + 31, y * 2.3 + sy + 31) - cy; x += wx * 0.09 * floc; y += wy * 0.09 * floc;
      const r = Math.hypot(x, y), rr = Math.max(r, 0.004), rim = 1 - step(0.62, 1, r + (out - r) * 0.65); if (rim <= 0) continue;
      const a = Math.atan2(y, x), n1 = fbm(x * 7 + sx, y * 7 + sy), nf = fbm(x * 21 + sx * 2, y * 21 + sy * 2, 3); let o = 0, w = 0;
      if (kind === 0) {
        const ph = v.arms * (a - Math.log(rr / v.bar) / Math.tan(v.pitch)) + (fbm(x * 3.6 + sx, y * 3.6 + sy) - 0.5) * 4.6 * floc;
        const fe = fbm(Math.cos(ph) * 1.7 + Math.log(rr) * 8, Math.sin(ph) * 1.7 + sx), c = 0.5 + 0.5 * Math.cos(ph + (fe - 0.5) * 2.2), inner = step(v.bar * 0.55, v.bar * 1.15, r);
        const bar = v.bar < 0.1 ? 0 : Math.exp(-((y / (v.bar * 0.17)) ** 2)) * (1 - step(v.bar * 0.7, v.bar * 1.08, Math.abs(x)));
        o = D * Math.exp(-r * 3.1) * (0.3 + 0.8 * n1 * n1) * v.disc + bar * 0.6 + D * c ** 0.8 * inner * 0.22 * n1 * Math.exp(-r * 1.7);
        w = A * c ** (v.sharp + 0.8) * inner * (0.12 + 2.1 * step(0.25, 0.8, nf) * (0.35 + 1.3 * fe)) * Math.exp(-r * 1.7);
      } else if (kind === 2) { o = Math.exp(-r * 3.4) * (1.05 + 0.15 * n1) * 1.3 * v.disc + Math.exp(-(((r - 0.52) / 0.07) ** 2)) * 0.09; w = o * 0.2; }
      else if (kind === 3) { const b = step(0.95, 0.05, Math.hypot(x + 0.12, y * 1.35 - 0.08) + (fbm(x * 2.6 + sx, y * 2.6 + sy) - 0.5) * 1.1); o = D * b * b * (0.25 + 0.5 * n1) * v.disc; w = A * step(0.42, 0.85, n1) * b * (0.4 + 2.2 * nf * nf) + 0.02 * o; }
      else if (kind === 5) { w = step(0.98, 0.55, r) * step(0.04, 0.16, r) * (0.05 + step(0.5, 0.75, nf)); o = w; }
      else { const q = (fbm(x * 3 + sx, y * 3 + sy) - 0.5) * Math.min(0.1, ring[1] * 1.3), e = Math.exp(-(((r - ring[0] + q) / ring[1]) ** 2)) * ring[2], e2 = v.inner > 0.01 ? Math.exp(-(((r - v.inner + q) / 0.05) ** 2)) : 0;
        const sp = (0.5 + 0.5 * Math.cos(a * (v.spokes > 0.3 ? 14 : 9) + fbm(x * 5 + sx, y * 5 + sy) * 9 + r * 8)) ** 4 * step(v.inner - 0.05, v.inner + 0.1, r) * step(ring[0] + 0.02, ring[0] - 0.16, r) * v.spokes * n1;
        o = D * (Math.exp(-r * 4) * (0.5 + 0.4 * n1) * v.disc + e2 * v.innerLight * 0.5 + e * 0.3); w = A * (e * (0.12 + 2.6 * step(0.3, 0.75, n1) * step(0.25, 0.75, nf)) + sp + e2 * v.innerLight * nf); }
      if (kind <= 2 && ring[0] > 0) w += A * Math.exp(-(((r - ring[0] + (fbm(x * 3 + sx, y * 3 + sy) - 0.5) * ring[1] * 0.7) / ring[1]) ** 2)) * ring[2] * (0.3 + 1.5 * n1 * nf) * 1.6;
      old[j * SIDE + i] = o * rim; young[j * SIDE + i] = w * rim;
    }
    if (j % 4 === 3) yield;
  }
  return { young: pyramid(young), old: pyramid(old) };
}

/** Ondulação do plano do disco (torção e nuvens), igual à do shader de volume. */
export const lift = (v, x, y) => (v.warp ? v.warp * (x * x + y * y) * Math.sin(Math.atan2(y, x)) : 0) + (v.puff ? v.puff * Math.sin(x * 7 + y * 3) * Math.sin(y * 6 - x * 2 + 1) : 0);

/** Halo estelar: esfera achatada que rareia devagar. Tamanhos em unidades de HALO_SIZE raios da galáxia. */
export const HALO_SIZE = 2.6, HALO = [[0.34, 0.13], [0.4, 0.3], [0.26, 0.6]];

/**
 * Desfaz a caixa do sorteio: leva o cubo a um elipsoide e estica a borda, que assim rareia até sumir em vez de acabar em uma parede.
 * Perto do centro nada muda. @param p ponto na caixa de -1 a 1 @param q achatamento
 */
export function round([x, y, z], q) {
  const w = z / q, m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)), r = Math.hypot(x, y, w); if (!r) return [x, y, z];
  const s = step(0.3, 1, m), f = 1 - s + s * m / r, t = r * f, k = f * (1 + 0.9 * t ** 4); return [x * k, y * k, z * k];
}

/** Quanto o céu se enche conforme o lugar, em raios da galáxia: mais estrelas à vista no miolo e menos na periferia. Vale 1 na altura do Sol. */
export const crowd = (r) => 1 + 0.6 * (1 - step(0.02, 0.42, r)) - 0.45 * step(0.55, 1, r);

/** Parcela das estrelas que mora no esferoide central. Até uma irregular sem bojo visível guarda ali um terço delas. */
export const coreShare = (v) => { const least = v.kind === 3 ? 0.35 : 0.2; return v.kind === 1 ? 1 : v.kind === 5 ? 0.985 : Math.min(0.9, least + (1 - least) * Math.max(0.02, v.bulge)); };

/**
 * Onde moram as estrelas do bojo, ou de uma elíptica inteira: soma de gaussianas [parcela, tamanho], achatadas por q. São os tamanhos do shader
 * seguidos de uma escada de gaussianas cada vez menores. Cada degrau tem `STEP` do tamanho e `LESS` das estrelas do anterior, o que dá uma
 * densidade que sobe sem parar até o buraco negro, com expoente perto de -1,7, como a medida no centro da Via Láctea.
 * @param inner tamanho do menor degrau, em raios da galáxia
 */
const STEP = 0.36, LESS = 0.27;
export function spheroid(v, inner = 2e-5) {
  const s = v.bulgeSize, list = v.kind !== 1 && v.kind !== 5 ? [[0.6, s * 1.7], [0.27, s * 0.75], [0.1, s * 0.28]] : v.plummer ? [[0.5, 0.5], [0.4, 0.26], [0.1, 0.1]] : [[0.5, 0.48], [0.32, 0.22], [0.13, 0.09], [0.05, 0.03]];
  for (let [a, r] = list.at(-1); (r *= STEP) > inner;) list.push([a *= LESS, r]);
  const sum = list.reduce((t, c) => t + c[0], 0); return list.map(([a, r]) => [a / sum, r]);
}

/** Bojo em que as nebulosas são sorteadas: o gás não se amontoa junto do buraco negro. Não mude: moveria as nebulosas de lugar. */
export function cloudBulge(v) {
  let list;
  if (v.kind !== 1 && v.kind !== 5) { const s = v.bulgeSize; list = [[0.057, s * 0.28], [0.485, s * 0.75], [1.67, s * 1.7]]; }
  else if (v.plummer) list = [[0.62 * 0.26 ** 3, 0.26], [0.2 * 0.5 ** 3, 0.5]];
  else list = [[7e-5 * v.cusp, 0.03], [9.1e-4 * v.cusp, 0.09], [5.3e-3, 0.22], [1.66e-2, 0.48]];
  const sum = list.reduce((s, c) => s + c[0], 0); list = list.map(([a, s]) => [a / sum, s]);
  if (!v.plummer) list.push([0.002, 1e-3], [1e-4, 1.2e-4]);
  return list;
}
