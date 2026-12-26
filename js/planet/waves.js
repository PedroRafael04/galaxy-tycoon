// Ondas do mar. A mesma soma de ondas move a malha na placa (glsl-terrain.js) e a nave que flutua (Terrain.probe).
//
// Cada onda é um vetor de números inteiros: ela dá voltas completas a cada 1.024 metros nos três eixos. Por isso a conta usa só a posição
// dentro desse cubo, com precisão de milímetros, e não há emenda entre blocos. Em cada lugar valem as ondas quase paralelas ao chão, e o
// peso das outras cai a zero antes de elas saírem da lista. Sem Three.js nem DOM: os testes usam este arquivo.
const SPAN = 1024, TAU = Math.PI * 2, GOLD = Math.PI * (3 - Math.sqrt(5));
export const MOST = 40; // ondas ao mesmo tempo, no máximo
const LENGTHS = [190, 118, 73, 44, 27, 15], PER = 18; // metros de crista a crista; direções sorteadas para cada tamanho
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Todas as ondas possíveis: { k: vetor de onda, u: direção, len: módulo, band } */
export const ALL = LENGTHS.flatMap((L, band) => Array.from({ length: PER }, (_, i) => {
  const z = 1 - (i + 0.5) / PER, a = i * GOLD + band * 1.7, r = Math.sqrt(1 - z * z), n = [r * Math.cos(a), r * Math.sin(a), z].map((x) => Math.round(x * SPAN / L) * ((i + band) & 1 ? 1 : -1)), l = Math.hypot(...n);
  return { k: n.map((x) => x * TAU / SPAN), u: n.map((x) => x / l), len: l * TAU / SPAN, band };
}));

/**
 * Ondas ativas em um lugar.
 * @param up vertical do lugar, no referencial do corpo @param t segundos @param g gravidade, m/s² @param force 0 (parado) a 2 (tempestade)
 * @returns lista de { k, phase, a: altura em metros, len }
 */
export function wavesAt(up, t, g, force) {
  const sum = LENGTHS.map(() => 0), out = [];
  for (const w of ALL) { const c = Math.abs(w.u[0] * up[0] + w.u[1] * up[1] + w.u[2] * up[2]), q = smooth(0.3, 0.12, c); if (q > 0) { sum[w.band] += q * q; out.push({ w, q }); } }
  return out.map(({ w, q }) => ({ k: w.k, len: w.len, phase: -((Math.sqrt(g * w.len) * t) % TAU), a: 0.05 / w.len * q / Math.sqrt(Math.max(1, sum[w.band])) * force ** (1.5 - w.band * 0.15) })).slice(0, MOST);
}
/** Altura e inclinação do mar em um ponto do corpo, em metros. As cristas são mais agudas que os vales. */
export function swell(list, p) {
  let h = 0; const g = [0, 0, 0], q = p.map((x) => x - Math.floor(x / SPAN) * SPAN);
  for (const { k, phase, a } of list) { const f = k[0] * q[0] + k[1] * q[1] + k[2] * q[2] + phase, e = Math.exp(Math.sin(f) - 1), s = 2 * a * e * Math.cos(f); h += a * (2 * e - 0.93); for (let i = 0; i < 3; i++) g[i] += k[i] * s; }
  return { h, g };
}
