// A forma dos corpos irregulares: a mesma conta de rock(), em glsl-planet.js, feita no processador.
//
// A placa desenha a rocha como um volume: rock(p) é negativo dentro e positivo fora. Para ter um chão, cada direção que sai de um ponto
// interno (`C`) recebe a distância até a superfície. Nos corpos de dois lóbulos, C fica no pescoço, de onde se enxergam os dois inteiros.
// Medidas em raios do corpo (1 = ponto mais alto da forma lisa). Sem Three.js nem DOM.
import { hash, makeRng } from '../core/rng.js';
import { lookOf } from './looks.js';

const F = Math.fround, abs = Math.abs, exp = Math.exp, RAD = Math.PI / 180, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const CORE = 0.03;          // menor raio do chão em volta de C, caso os lóbulos mal se toquem

/** Números da forma, os mesmos que vão para o shader. */
export function rockSpec(b, o = lookOf(b)) {
  const r = makeRng(hash(b.seed, 0x5eed)), top = b.axes ? Math.max(...b.axes) : 1.15, s = b.shape ?? {}, S = [F(r() * 40), F(r() * 40), F(r() * 40)], ax = (b.axes ?? [1.15, 1, 0.9]).map((x) => x / top), bilobe = s.bilobe ?? o.bilobe ?? 0, bend = s.bend ?? 0, half = 0.62 - 0.1 * bilobe;
  return { S, ax, bilobe, bend, top: s.top ? 1 : 0, rough: o.rough, crater: o.crater, boulder: o.boulder, ravioli: o.ravioli ?? 0, C: bilobe > 0 ? [0.2 * half, -bend * 0.9 * ((0.2 * half) ** 2 - 0.33), 0] : [0, bend * 0.297, 0], // meio do vão entre os lóbulos
    marks: o.marks.slice(0, 4).map((m) => ({ r: m.r, d: [Math.cos(m.lat * RAD) * Math.cos(m.lon * RAD) * ax[0], Math.cos(m.lat * RAD) * Math.sin(m.lon * RAD) * ax[1], Math.sin(m.lat * RAD) * ax[2]] })) };
}

/** Forma lisa, sem ruído nem crateras: negativa dentro, positiva fora. */
export function rockShape(s) {
  const [ax, ay, az] = s.ax, half = 0.62 - 0.1 * s.bilobe, k = 0.096 / s.bilobe, neck = 0.43 * az * smooth(0.7, 0.95, s.bilobe);
  const ell = (x, y, z, a, b, c) => { const u = x / a, v = y / b, w = z / c, k0 = Math.sqrt(u * u + v * v + w * w), p = u / a, q = v / b, r = w / c; return k0 * (k0 - 1) / Math.max(Math.sqrt(p * p + q * q + r * r), 1e-4); };
  const shape = (x, y, z) => {
    if (s.bend > 0) y += s.bend * (x * x - 0.33) * 0.9;
    if (s.bilobe > 0) { const d1 = ell(x + 1 - half, y, z, half, ay, az), d2 = ell(x - 1 + half * 0.8, y, z - 0.05, half * 0.8, ay * 0.78, az * 0.86), h = clamp(0.5 + 0.5 * (d2 - d1) / k, 0, 1); let d = d2 + (d1 - d2) * h - k * h * (1 - h); if (neck > 0) { const n = Math.hypot(x - clamp(x, half - 1, 1 - half * 0.8), y, z) - neck, g = clamp(0.5 + 0.5 * (d - n) / 0.08, 0, 1); d += (n - d) * g - 0.08 * g * (1 - g); } return d; }
    if (s.top > 0) return Math.max(ell(x, y, z, ax, ay, az), (Math.hypot(x, y) * 0.72 + abs(z) * 0.86 - 0.75) * 0.95);
    const d = ell(x, y, z, ax, ay, az); return s.ravioli > 0 ? Math.min(ell(x, y, z, ax * 0.8, ay * 0.82, az), Math.max(abs(z) - 0.36 * az, Math.hypot(x, y) - 0.98) * 0.8) : d;
  };
  return shape;
}

/** Direção "para cima": o contrário da gravidade que a forma inteira exerce no ponto. Em um corpo comprido, ela não aponta para longe do centro. */
export function rockUp(s) {
  const shape = rockShape(s), n = 14, at = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) { const p = [i, j, k].map((q, a) => ((q + 0.5) / n * 2 - 1) * s.ax[a] * 1.15); if (shape(...p) < 0) at.push(p); }
  return (x, y, z) => { let a = 0, b = 0, c = 0; for (const p of at) { const u = x - p[0], v = y - p[1], w = z - p[2], d = u * u + v * v + w * w + 0.012, g = 1 / (d * Math.sqrt(d)); a += u * g; b += v * g; c += w * g; } const l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
}

/** @param n3, fbm, pits ruídos da placa (ver ground.js) @returns { rock: a forma com relevo; reach: raio do chão em uma direção (unitária) a partir de C } */
export function makeRock(s, { n3, fbm, pits }) {
  const shape = rockShape(s), { S, C } = s, dens = Math.min(0.85, 0.5 * s.crater);
  function rock(x, y, z, oct) {
    let d = shape(x, y, z); if (d > 0.5) return d - 0.32; const a = x * 1.7 + S[0], b = y * 1.7 + S[1], c = z * 1.7 + S[2]; d -= (fbm(a, b, c, 3) - 0.5) * 0.42 * s.rough + (fbm(a * 4.3, b * 4.3, c * 4.3, oct) - 0.5) * 0.09 * (0.4 + s.rough);
    let f = 2.1; for (let k = 0; k < oct - 1; k++) { d -= pits(x * f + S[0] + k * 3, y * f + S[1] + k * 3, z * f + S[2] + k * 3, dens) / f * 0.5; f *= 2.05; }
    for (const m of s.marks) { const t = Math.hypot(x - m.d[0], y - m.d[1], z - m.d[2]) / m.r; if (t < 1.7) d -= ((t < 1 ? Math.max(t * t - 1, -0.7) : 0) * 0.42 + 0.14 * exp(-(((t - 1) * 5) ** 2))) * m.r * 0.8; }
    if (s.boulder > 0) { const u = x * 17 + S[0], v = y * 17 + S[1], w = z * 17 + S[2]; d -= smooth(0.62, 0.95, n3(u, v, w)) * 0.03 * s.boulder; if (oct > 4) d -= smooth(0.6, 0.9, n3(u * 2.7, v * 2.7, w * 2.7)) * 0.013 * s.boulder; }
    return d;
  }
  const bulge = 0.21 * s.rough + 0.045 * (0.4 + s.rough) + 0.1; // o relevo não passa disto acima da forma lisa
  /** Vem de fora para dentro, como o raio da placa, e refina o ponto onde o sinal muda. */
  function reach(dx, dy, dz) {
    const at = (t, o) => rock(C[0] + dx * t, C[1] + dy * t, C[2] + dz * t, o); let t = 1.35 + Math.hypot(...C), h;
    for (let i = 0; i < 60; i++) { h = shape(C[0] + dx * t, C[1] + dy * t, C[2] + dz * t) - bulge; if (h < 0.01) break; t -= h * 0.72; if (t < CORE) return CORE; }
    for (let i = 0; i < 90; i++) { h = at(t, 3); if (h < 1.5e-3) break; t -= h * 0.72; if (t < CORE) return CORE; }
    let b = t, fb = at(b, 3), a = b, fa = fb, step = 2e-3;                                  // a: fora (positivo); b: dentro (negativo)
    if (fb > 0) { for (let i = 0; i < 40 && fb > 0; i++) { a = b; fa = fb; b -= Math.max(fb * 0.8, 1e-3); if (b < CORE) return CORE; fb = at(b, 3); } } else for (let i = 0; i < 12 && fa <= 0; i++) { b = a; fb = fa; a += Math.max(-fa * 1.2, step); step *= 1.6; fa = at(a, 3); }
    for (let i = 0, side = 0; i < 12 && a - b > 1e-7; i++) { const m = (a * fb - b * fa) / (fb - fa), v = at(m, 3); if (abs(v) < 2e-8) { a = b = m; break; } if (v > 0) { a = m; fa = v; if (side === 1) fb /= 2; side = 1; } else { b = m; fb = v; if (side === -1) fa /= 2; side = -1; } }
    t = (a + b) / 2; return Math.max(CORE, t - at(t, 6)); // os detalhes finos só empurram essa superfície para cima ou para baixo: é assim que a placa os sombreia, e nenhuma cratera pequena vira caverna
  }
  return { rock, reach };
}
