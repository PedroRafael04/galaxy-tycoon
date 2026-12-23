// Distância comóvel -> desvio para o vermelho, em ΛCDM plano (H0 = 67,7; Ωm = 0,31).
const H0 = 67.7, OM = 0.31, OR = 9.1e-5, MLY_PER_MPC = 3.26156;
const table = [[0, 0]];
let sum = 0, z = 0;
while (z < 1e5) {
  const dz = 0.01 * (1 + z), m = z + dz / 2;
  sum += dz * 299792.458 / (H0 * Math.sqrt(OM * (1 + m) ** 3 + OR * (1 + m) ** 4 + 1 - OM - OR));
  z += dz;
  table.push([sum * MLY_PER_MPC * 1e6, z]);
}
export function redshift(ly) {
  let lo = 0, hi = table.length - 1;
  if (ly >= table[hi][0]) return table[hi][1];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m][0] <= ly) lo = m; else hi = m; }
  const [a, b] = [table[lo], table[hi]];
  return a[1] + (b[1] - a[1]) * (ly - a[0]) / (b[0] - a[0]);
}
