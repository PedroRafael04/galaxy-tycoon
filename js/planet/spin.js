// Rotação dos corpos: o ângulo de cada um e a passagem entre o espaço e o referencial do próprio corpo, que gira com ele.
// Do alto, a rotação aparece 60 vezes mais rápida que a real, para dar para ver. Perto do chão, ela desacelera até o ritmo real.
export const SPIN = 60;
const angles = new Map(), TAU = Math.PI * 2;

export const angleOf = (b) => angles.get(b.id) ?? 0;
export const setAngle = (b, a) => { if (Number.isFinite(a)) angles.set(b.id, a % TAU); };
/** Radianos que o corpo gira em `dt` segundos. @param near 0 no espaço, 1 junto do chão */
export const turnOf = (b, dt, near = 0) => (b.locked ? 0 : dt * SPIN ** (1 - near) / (b.hours * 3600) * TAU);

/** Eixos x, y e z do corpo girado, em coordenadas do universo: 9 números, um eixo após o outro. */
export function axesOf(b, a = angleOf(b)) {
  const [x, y, z, w] = b.quat, c = Math.cos(a), s = Math.sin(a);
  const X = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], Y = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], Z = [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
  return [...X.map((v, i) => c * v + s * Y[i]), ...Y.map((v, i) => c * v - s * X[i]), ...Z];
}
export const toBody = (m, v) => [0, 3, 6].map((k) => m[k] * v[0] + m[k + 1] * v[1] + m[k + 2] * v[2]);
export const toSpace = (m, v) => [0, 1, 2].map((k) => m[k] * v[0] + m[k + 3] * v[1] + m[k + 6] * v[2]);
