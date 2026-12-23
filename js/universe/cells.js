// Distribuição das galáxias: hierarquia de 6 malhas cúbicas.
//
// O nível 0 (8 milhões de anos-luz) guarda as galáxias comuns; cada nível acima tem células 4x
// maiores e galáxias mais raras e massivas. Todo ponto de luz visível em qualquer escala é,
// portanto, uma galáxia real do jogo, que pode ser visitada e comprada.
import { CELL, LEVELS, UNIVERSE_RADIUS, UNIVERSE_SEED } from '../config.js';
import { hash, makeRng } from '../core/rng.js';
import { noise3 } from '../core/noise.js';
import { makeGalaxy, makeMilkyWay } from './galaxy.js';
import { atlasById, atlasIn } from './atlas.js';
import { EARTH, len, relative } from './position.js';

const TRIES = [12, 13, 19, 25, 36, 48];

/** Densidade 0..1 da teia cósmica: paredes e filamentos nas interseções de campos de ruído. */
function web(k, x, y, z) {
  const s = 3.4, X = x / s, Y = y / s, Z = z / s;
  const a = noise3(UNIVERSE_SEED + k * 7, X, Y, Z) - 0.5;
  const b = noise3(UNIVERSE_SEED + k * 7 + 1, X, Y, Z) - 0.5;
  return 0.05 + 0.3 * Math.exp(-a * a * 90) + 0.85 * Math.exp(-(a * a + b * b) * 60);
}

/** Dentro do Grupo Local só existem galáxias reais: as sorteadas ali ficam fora do mapa. */
const LOCAL_GROUP_LY = 5.6e6;

export function generateCell(k, ix, iy, iz) {
  const f = 4 ** k, out = [];
  const rng = makeRng(hash(UNIVERSE_SEED, k, ix, iy, iz));
  const home = k === 0 && !ix && !iy && !iz;
  if (home) out.push(makeMilkyWay());

  const cluster = [rng.range(0.25, 0.75), rng.range(0.25, 0.75), rng.range(0.25, 0.75)];
  const limit = UNIVERSE_RADIUS / (CELL * f), mid = 0.5 / f;
  for (let t = 0; t < TRIES[k]; t++) {
    const grouped = rng() < 0.45 && k < 3;
    const u = [0, 1, 2].map((i) => grouped
      ? Math.min(0.999, Math.max(0, cluster[i] + rng.gauss() * 0.1))
      : rng());
    const keep = rng(), seed = (rng() * 4294967296) >>> 0;
    const x = ix + u[0], y = iy + u[1], z = iz + u[2];
    if (Math.hypot(x - mid, y - mid, z - mid) > limit) continue;
    if (keep > web(k, x, y, z)) continue;
    const c = [0, 0, 0], l = [0, 0, 0];
    [x, y, z].forEach((v, i) => { const b = v * f; c[i] = Math.floor(b); l[i] = (b - c[i]) * CELL; });
    if (home && Math.hypot(l[0] - CELL / 2, l[1] - CELL / 2, l[2] - CELL / 2) < 6e5) continue;
    out.push(makeGalaxy(k, seed, { c, l }, `${k}.${ix}.${iy}.${iz}.${out.length}`));
  }
  const visible = out.filter((g) => g.id === '0.0.0.0.0' || len(relative(g.pos, EARTH)) > LOCAL_GROUP_LY);
  visible.push(...atlasIn(k, ix, iy, iz));
  visible.sampled = out; // lista original: os ids salvos contam posições nela
  return visible;
}

const cache = new Map();
export function getCell(k, ix, iy, iz) {
  const key = `${k},${ix},${iy},${iz}`;
  let cell = cache.get(key);
  if (!cell) {
    if (cache.size > 60000) {
      let n = 20000;
      for (const old of cache.keys()) { cache.delete(old); if (!--n) break; }
    }
    cache.set(key, cell = generateCell(k, ix, iy, iz));
  }
  return cell;
}

/** Reconstrói uma galáxia a partir do identificador salvo. */
export function galaxyById(id) {
  if (id[0] === '@') return atlasById(id);
  if (!/^\d(\.-?\d+){4}$/.test(id)) return null;
  const [k, x, y, z, n] = id.split('.').map(Number);
  return k < LEVELS ? getCell(k, x, y, z).sampled[n] ?? null : null;
}
