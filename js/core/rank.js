// Classificação rápida por histograma.
/**
 * Valor da posição `rank`, do maior para o menor, entre os `n` primeiros de `flux` (Float32Array): os bits altos de um float já são quase um logaritmo.
 * Sem nenhum valor positivo devolve 0. Nunca devolve infinito: um infinito aqui apagaria todas as estrelas do céu.
 */
export function ranked(flux, n, rank, bins = new Uint32Array(32768)) {
  const bits = new Uint32Array(flux.buffer, flux.byteOffset, n); bins.fill(0); let left = 0;
  for (let i = 0; i < n; i++) if (flux[i] > 0 && flux[i] < Infinity) { bins[bits[i] >>> 16]++; left++; }
  if (!left) return 0; left = Math.max(1, Math.min(left, rank)); let k = 32639; while (k > 0 && (left -= bins[k]) > 0) k--;
  return new Float32Array(new Uint32Array([k << 16]).buffer)[0];
}
