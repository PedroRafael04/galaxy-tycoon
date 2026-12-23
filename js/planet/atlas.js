// Banco de corpos reais para a Bússola Cósmica: Sistema Solar e exoplanetas.
import { MILKY_WAY } from '../universe/atlas.js';
import { realStars } from '../stellar/famous.js';
import { describeStar } from '../stellar/star.js';
import { EXOPLANETS, hostSlug, systemOf } from './system.js';

export const GROUPS_WORLD = { planet: 'Planetas do Sistema Solar', dwarf: 'Planetas anões', moon: 'Luas', asteroid: 'Asteroides', comet: 'Cometas', famous: 'Exoplanetas célebres', temperate: 'Exoplanetas na zona habitável', exo: 'Outros exoplanetas' };
let list;
/** Todos os corpos reais: { g: corpo, group }. */
export function worldCompass() {
  if (list) return list; const stars = new Map(realStars(MILKY_WAY).map((s) => [s.id.split('*')[1], s])); list = [];
  for (const b of systemOf(stars.get('sol')).bodies) list.push({ g: b, group: b.kind });
  for (const e of EXOPLANETS) { const s = stars.get(hostSlug(e)); if (!s) continue; const zone = describeStar(s).zone; for (const b of systemOf(s).bodies) list.push({ g: b, group: b.note ? 'famous' : zone && b.orbit.a > zone[0] * 0.95 && b.orbit.a < zone[1] * 1.05 && b.r < 2.2 ? 'temperate' : 'exo' }); }
  const order = Object.keys(GROUPS_WORLD); return list = list.map((x, i) => [x, i]).sort((a, b) => order.indexOf(a[0].group) - order.indexOf(b[0].group) || a[1] - b[1]).map((x) => x[0]);
}
