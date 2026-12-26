// Blocos do terreno: um cubo inflado em esfera, com cada face dividida em quatro, e de novo em quatro, até a escala de metros.
//
// Cada bloco tem GRID x GRID quadrados. Todo vértice guarda duas posições: a própria e a que ele teria na malha do bloco maior.
// O desenho desliza de uma para a outra conforme a distância, e por isso a troca de nível não salta nem abre emendas.
import { START } from './ground.js';

export const GRID = 32;
const V = GRID + 1, PAD = 2, W = V + 2 * PAD, Q = Math.PI / 4; // PAD: vértices além da borda, para a luz não marcar a emenda
export const VERTS = V * V + 4 * V; // os da malha e uma saia em volta, que esconde frestas enquanto um vizinho não chega

/** Direção (não normalizada) do ponto (u, v) de uma face, de -1 a 1. */
export function faceDir(f, u, v) { const a = Math.tan(u * Q), b = Math.tan(v * Q); return f === 0 ? [1, a, b] : f === 1 ? [-1, -a, b] : f === 2 ? [-a, 1, b] : f === 3 ? [a, -1, b] : f === 4 ? [-b, a, 1] : [b, a, -1]; }
/** Face e coordenadas de uma direção. */
export function faceOf([x, y, z]) {
  const X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z), at = (f, a, b) => ({ f, u: Math.atan(a) / Q, v: Math.atan(b) / Q });
  return X >= Y && X >= Z ? (x > 0 ? at(0, y / X, z / X) : at(1, -y / X, z / X)) : Y >= Z ? (y > 0 ? at(2, -x / Y, z / Y) : at(3, x / Y, z / Y)) : z > 0 ? at(4, y / Z, -x / Z) : at(5, y / Z, x / Z);
}
/** Lado de um bloco, em metros, e o nível mais fundo de um corpo de raio R. */
export const sideOf = (R, level) => R * Math.PI / 2 / 2 ** level;
export const deepest = (R) => Math.max(2, Math.ceil(Math.log2(R * Math.PI / 2 / 44)));

const WIDE = 9, CELLS = 8; // daqui para baixo, o relevo do mapa é liso na escala do bloco: basta calculá-lo em uma grade e interpolar
const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Índices dos triângulos, iguais para todos os blocos. */
export function indices() {
  const out = []; for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; out.push(a, b, d, a, d, c); }
  const edge = [(k) => k, (k) => (k + 1) * V - 1, (k) => V * V - 1 - k, (k) => V * (V - 1 - k)];
  edge.forEach((at, e) => { for (let k = 0; k < GRID; k++) { const a = at(k), b = at(k + 1), c = V * V + e * V + k, d = c + 1; out.push(a, c, b, b, c, d); } }); return new Uint16Array(out);
}
export const edgeVertex = (e, k) => [k, (k + 1) * V - 1, V * V - 1 - k, V * (V - 1 - k)][e];

export class Mason {
  constructor(ground) { this.g = ground; this.nodes = new Map(); }

  /** Relevo do mapa em um nó da grade fixa da face. */
  node(f, i, j) {
    const key = (f * 65536 + i + 32) * 65536 + j + 32; let h = this.nodes.get(key); if (h !== undefined) return h;
    const n = 2 / (2 ** WIDE * CELLS), d = faceDir(f, i * n - 1, j * n - 1), l = Math.hypot(...d); h = this.g.height(d[0] / l, d[1] / l, d[2] / l) * this.g.tall;
    if (this.nodes.size > 60000) this.nodes.clear(); this.nodes.set(key, h); return h;
  }
  base(f, u, v, level, d) {
    if (level < WIDE) return this.g.height(d[0], d[1], d[2]) * this.g.tall;
    const n = 2 ** WIDE * CELLS / 2, x = (u + 1) * n, y = (v + 1) * n, i = Math.floor(x), j = Math.floor(y), s = x - i, t = y - j, row = (k) => cubic(this.node(f, i - 1, k), this.node(f, i, k), this.node(f, i + 1, k), this.node(f, i + 2, k), s);
    return cubic(row(j - 1), row(j), row(j + 1), row(j + 2), t);
  }

  /** @returns { origin: centro em metros, no referencial do corpo; pos, low: posições; nrm, lowN: normais e tom; wet: profundidade da água, em alturas do relevo, negativa em terra; rad } */
  build(f, level, ix, iy) {
    const { g } = this, { R, spec } = g, n = 2 ** level, step = 2 / n / GRID, u0 = -1 + 2 * ix / n, v0 = -1 + 2 * iy / n, side = sideOf(R, level), squash = 1 - spec.flat;
    const last = Math.max(1, Math.round(Math.log2(side / GRID * 3))), seen = last <= g.top, { sea } = g; // menor grade de detalhe que esta malha consegue mostrar
    const P = new Float64Array(W * W * 3), C = new Float64Array(W * W * 3), tone = new Float32Array(W * W), deep = new Float32Array(W * W), k0 = faceDir(f, u0 + 1 / n, v0 + 1 / n), l0 = Math.hypot(...k0), c0 = k0.map((x) => x / l0), rock = !!g.rock, b0 = this.base(f, u0 + 1 / n, v0 + 1 / n, level, c0), q0 = rock ? R + b0 : R, h0 = Math.max(sea, b0 + (seen ? g.detail(c0[0] * q0, c0[1] * q0, c0[2] * q0, last).h * g.calm(b0) : 0)), origin = c0.map((x, i) => x * (R + h0) * (i === 2 ? squash : 1));
    const put = (A, k, d, r) => { A[k] = d[0] * r - origin[0]; A[k + 1] = d[1] * r - origin[1]; A[k + 2] = d[2] * r * squash - origin[2]; };
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const u = u0 + (i - PAD) * step, v = v0 + (j - PAD) * step, d = faceDir(f, u, v), l = Math.hypot(d[0], d[1], d[2]); d[0] /= l; d[1] /= l; d[2] /= l;
      const h = this.base(f, u, v, level, d), k = (j * W + i) * 3; let a = h, c = level === WIDE && !((i | j) & 1) ? g.height(d[0], d[1], d[2]) * g.tall : h; /* o bloco maior ainda usa a conta exata */ if (seen && (sea === -Infinity || Math.max(h, c) > sea - 80)) { const q = rock ? R + h : R, e = g.detail(d[0] * q, d[1] * q, d[2] * q, last); a += e.h * g.calm(h); tone[j * W + i] = e.tone; const t = R + c; c += rock && c !== h ? g.detail(d[0] * t, d[1] * t, d[2] * t, last).coarse : e.coarse * g.calm(c); } // o detalhe das rochas segue a superfície, e não uma esfera
      deep[j * W + i] = sea === -Infinity ? -1 : (sea - a) / g.tall; put(P, k, d, R + Math.max(sea, a)); put(C, k, d, R + Math.max(sea, c));
    }
    // Malha do bloco maior: só os vértices pares são dela; os outros caem no meio das arestas e diagonais dela
    const mid = (k, a, b) => { for (let q = 0; q < 3; q++) C[k + q] = (C[a + q] + C[b + q]) / 2; }, at = (i, j) => (j * W + i) * 3;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = (i - PAD) & 1, y = (j - PAD) & 1; if (!x && !y) continue; const k = at(i, j), i1 = Math.max(0, i - x), j1 = Math.max(0, j - y), i2 = Math.min(W - 1, i + x), j2 = Math.min(W - 1, j + y); mid(k, at(i1, j1), at(i2, j2)); }
    const pos = new Float32Array(VERTS * 3), low = new Float32Array(VERTS * 3), nrm = new Int16Array(VERTS * 4), lowN = new Int16Array(VERTS * 4), wet = new Float32Array(VERTS); let rad = 0;
    const normal = (A, i, j, s, B, o) => { const a = at(i + s, j), b = at(i - s, j), c = at(i, j + s), d = at(i, j - s), x1 = A[a] - A[b], y1 = A[a + 1] - A[b + 1], z1 = A[a + 2] - A[b + 2], x2 = A[c] - A[d], y2 = A[c + 1] - A[d + 1], z2 = A[c + 2] - A[d + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2, l = 32767 / Math.hypot(x, y, z); B[o] = x * l; B[o + 1] = y * l; B[o + 2] = z * l; };
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const k = at(i + PAD, j + PAD), o = j * V + i; for (let q = 0; q < 3; q++) { pos[o * 3 + q] = P[k + q]; low[o * 3 + q] = C[k + q]; } wet[o] = deep[(j + PAD) * W + i + PAD]; rad = Math.max(rad, Math.hypot(P[k], P[k + 1], P[k + 2]));
      normal(P, i + PAD, j + PAD, 1, nrm, o * 4); nrm[o * 4 + 3] = tone[(j + PAD) * W + i + PAD] * 32767; if (!(i & 1) && !(j & 1)) normal(C, i + PAD, j + PAD, 2, lowN, o * 4);
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) { const x = i & 1, y = j & 1; if (!x && !y) continue; const o = (j * V + i) * 4, a = ((j - y) * V + i - x) * 4, b = ((j + y) * V + i + x) * 4; for (let q = 0; q < 3; q++) lowN[o + q] = (lowN[a + q] + lowN[b + q]) / 2; }
    for (let o = 0; o < V * V; o++) lowN[o * 4 + 3] = nrm[o * 4 + 3];
    const drop = side * 0.03, down = origin.map((x) => -x / Math.hypot(...origin) * drop);
    for (let e = 0; e < 4; e++) for (let k = 0; k < V; k++) { const a = edgeVertex(e, k), o = V * V + e * V + k; wet[o] = wet[a]; for (let q = 0; q < 3; q++) { pos[o * 3 + q] = pos[a * 3 + q] + down[q]; low[o * 3 + q] = low[a * 3 + q] + down[q]; } for (let q = 0; q < 4; q++) { nrm[o * 4 + q] = nrm[a * 4 + q]; lowN[o * 4 + q] = lowN[a * 4 + q]; } }
    return { origin, pos, low, nrm, lowN, wet, rad };
  }
}

/** Distância do centro até a malha na direção `d` (unitária). @param mix quanto da malha maior está na tela, de 0 a 1 */
export function hitGrid(c, i, j, d, mix = 0) {
  const at = (k) => [0, 1, 2].map((q) => c.origin[q] + c.pos[k * 3 + q] + (c.low[k * 3 + q] - c.pos[k * 3 + q]) * mix), a = at(j * V + i), dd = at((j + 1) * V + i + 1); let best = null;
  for (const [p, q, r] of [[a, at(j * V + i + 1), dd], [a, dd, at((j + 1) * V + i)]]) {
    const e1 = q.map((x, k) => x - p[k]), e2 = r.map((x, k) => x - p[k]), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], t = (n[0] * p[0] + n[1] * p[1] + n[2] * p[2]) / (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]);
    const w = d.map((x, k) => x * t - p[k]), dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], A = dot(e1, e1), B = dot(e1, e2), C = dot(e2, e2), D = dot(w, e1), E = dot(w, e2), m = A * C - B * B, s1 = (C * D - B * E) / m, s2 = (A * E - B * D) / m, out = Math.max(0, -s1, -s2, s1 + s2 - 1);
    if (!best || out < best.out) best = { r: t, n, out };
  }
  const l = Math.hypot(...best.n); return { r: best.r, n: best.n.map((x) => x / l) };
}
