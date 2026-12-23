// Distância comóvel -> desvio para o vermelho, em ΛCDM plano (H0 = 67,7; Ωm = 0,31).
const H0 = 67.7, OM = 0.31, OR = 9.1e-5, MLY_PER_MPC = 3.26156;
const table = [[0, 0, 0]], HUBBLE_GYR = 977.8 / H0; // [distância comóvel, z, anos de viagem da luz]
let sum = 0, z = 0, time = 0;
while (z < 1e5) {
  const dz = 0.01 * (1 + z), m = z + dz / 2;
  const e = Math.sqrt(OM * (1 + m) ** 3 + OR * (1 + m) ** 4 + 1 - OM - OR);
  sum += dz * 299792.458 / (H0 * e);
  time += dz * HUBBLE_GYR * 1e9 / ((1 + m) * e);
  z += dz;
  table.push([sum * MLY_PER_MPC * 1e6, z, time]);
}
function lookup(from, to, x) {
  let lo = 0, hi = table.length - 1;
  if (x >= table[hi][from]) return table[hi][to];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m][from] <= x) lo = m; else hi = m; }
  const [a, b] = [table[lo], table[hi]];
  return a[to] + (b[to] - a[to]) * (x - a[from]) / (b[from] - a[from]);
}
export const redshift = (ly) => lookup(0, 1, ly);
export const comovingDistance = (z) => lookup(1, 0, z);
/** Há quantos anos partiu a luz que chega hoje de um objeto a `ly` anos-luz comóveis. */
export const lightTravel = (ly) => lookup(0, 2, ly);
