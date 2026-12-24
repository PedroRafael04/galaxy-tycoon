// Poeira interestelar: quanto da luz de uma nebulosa se perde no caminho até a nave.
//
// Um disco de poeira acompanha o plano da galáxia, mais denso no miolo e fino como as estrelas jovens. A mesma conta existe no
// shader dos pontos (VEIL, em render/glsl-nebula.js): ao mudar uma, mude a outra. `npm test` confere as propriedades desta.
import { describe } from '../universe/galaxy.js';
import { turn } from '../universe/sky.js';

const CLEAR = 2700;   // anos-luz até a luz cair a 1/e no plano de uma espiral poeirenta (na Via Láctea real, cerca de 2 mil)
const HAZE = 7500;    // névoa fina em toda parte: dá profundidade também fora do plano. É licença poética
export const REDDEN = [0.9, 1.0, 1.12]; // o vermelho atravessa melhor a poeira do que o azul

/** @returns {{axis: number[], k: number, h: number, R: number, haze: number}} disco de poeira de uma galáxia */
export function dustOf(g) {
  const v = describe(g).visual, haze = 1 / Math.min(HAZE, g.R * 0.5); // nas anãs, a névoa encolhe junto com a galáxia
  return { axis: turn(g.quat, [0, 0, 1]), k: v.kind === 1 ? 0 : Math.min(1.1, v.dust) / Math.min(CLEAR, g.R * 0.25), h: Math.max(20, Math.min(450, v.height * g.R * 0.8)), R: g.R, haze };
}

/** Profundidade óptica entre dois pontos, em anos-luz a partir do centro da galáxia, nos eixos do universo. */
export function opticalDepth(D, a, b) {
  const { axis: n, k, h, R, haze } = D, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), z0 = a[0] * n[0] + a[1] * n[1] + a[2] * n[2], z1 = b[0] * n[0] + b[1] * n[1] + b[2] * n[2], dz = z1 - z0;
  const F = (z) => Math.sign(z) * h * (1 - Math.exp(-Math.abs(z) / h)), slab = Math.abs(dz) < h * 0.02 ? Math.exp(-Math.abs(z0) / h) : (F(z1) - F(z0)) / dz; // média exata da camada ao longo do caminho
  let disc = 0; for (const t of [0.15, 0.5, 0.85]) disc += Math.min(1.6, 2.2 * Math.exp(-1.7 * Math.hypot(a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t) / R)) / 3;
  return len * (k * slab * disc + haze);
}
