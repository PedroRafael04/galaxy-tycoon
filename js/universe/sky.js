// Geometria celeste: das coordenadas do céu (J2000) para os eixos do jogo.
const RAD = Math.PI / 180;
export const add = (...t) => [0, 1, 2].map((i) => t.reduce((s, [k, v]) => s + k * v[i], 0));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };

/** Base no céu: direção do objeto, norte e leste celestes. */
export function sky(ra, dec) {
  const a = ra * RAD, d = dec * RAD;
  return { u: [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)], n: [-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)], e: [-Math.sin(a), Math.cos(a), 0] };
}

/** Quaternion a partir dos eixos locais x (barra ou eixo maior) e z (rotação). */
export function frame(x, z) {
  z = unit(z); x = unit(add([1, x], [-(x[0] * z[0] + x[1] * z[1] + x[2] * z[2]), z]));
  const y = cross(z, x), m = [x, y, z], t = x[0] + y[1] + z[2]; // m[coluna][linha]
  let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  else {
    const i = x[0] > y[1] && x[0] > z[2] ? 0 : y[1] > z[2] ? 1 : 2, j = (i + 1) % 3, k = (i + 2) % 3;
    const s = Math.sqrt(1 + m[i][i] - m[j][j] - m[k][k]) * 2; q = [0, 0, 0, (m[j][k] - m[k][j]) / s];
    q[i] = s / 4; q[j] = (m[j][i] + m[i][j]) / s; q[k] = (m[k][i] + m[i][k]) / s;
  }
  return q;
}

/** Gira o vetor v pelo quaternion q. */
export function turn([x, y, z, w], v) {
  const a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a];
}
