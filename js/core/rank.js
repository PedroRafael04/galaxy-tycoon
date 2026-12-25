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
/** Segundos de voo que definem "passando pela nave": mais longe que isso, o objeto ainda não está passando. */
export const PASSING = 0.6;
/**
 * Até que distância um objeto conta como próximo no efeito de alta velocidade: só os que a nave alcança em `PASSING` segundos e, por mais rápida
 * que ela seja, nunca mais que a fração `share` dos que estão à vista.
 * @param inverse 1/distância de uma amostra dos objetos à vista (Float32Array); n: quantos; speed: na mesma unidade, por segundo
 */
export function closeBy(inverse, n, share, speed, bins) { const k = ranked(inverse, n, Math.ceil(n * share), bins); return k > 0 ? Math.min(speed * PASSING, 1 / k) : 0; }
