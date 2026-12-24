// Anéis dos mundos sorteados. O tamanho sai do limite de Roche: dentro dele, a maré não deixa os pedaços se juntarem em uma lua.
// Mundos densos têm o limite mais longe da superfície, por isso os superjúpiteres e as superterras podem ter anéis imensos.
import { clamp, isGas } from './physics.js';

// [nome, cor da borda interna, do meio e da externa]
const ICE = [['Gelo de água quase puro', [1, 0.95, 0.86], [0.96, 0.9, 0.78], [0.86, 0.84, 0.8]], ['Gelo azul, sem poeira', [0.62, 0.8, 1], [0.8, 0.92, 1], [0.5, 0.66, 0.95]], ['Gelo tingido de rosa por tolinas', [1, 0.74, 0.76], [0.98, 0.56, 0.62], [0.8, 0.5, 0.66]], ['Gelo com amônia, lilás na borda', [0.92, 0.88, 1], [0.76, 0.66, 0.98], [0.52, 0.42, 0.8]], ['Gelo e poeira dourada', [1, 0.86, 0.56], [0.95, 0.7, 0.36], [0.7, 0.48, 0.3]], ['Gelo de metano, esverdeado', [0.72, 1, 0.9], [0.52, 0.9, 0.78], [0.4, 0.66, 0.68]], ['Gelo limpo por dentro e tolinas por fora', [0.86, 0.94, 1], [0.95, 0.82, 0.72], [0.72, 0.3, 0.22]]];
const ROCK = [['Poeira de silicatos', [0.72, 0.6, 0.48], [0.6, 0.5, 0.42], [0.45, 0.4, 0.36]], ['Rocha com ferrugem', [0.85, 0.46, 0.3], [0.66, 0.32, 0.2], [0.42, 0.24, 0.2]], ['Olivina, um mineral verde', [0.62, 0.78, 0.4], [0.44, 0.62, 0.32], [0.32, 0.42, 0.28]], ['Grafite e carbono escuro', [0.34, 0.34, 0.38], [0.24, 0.24, 0.27], [0.4, 0.38, 0.4]], ['Enxofre e sais', [0.95, 0.84, 0.4], [0.8, 0.62, 0.3], [0.55, 0.42, 0.28]]];

/** @returns {{ in, out, alpha, tint, tints, made, origin, seed, kind }|null} distâncias em raios do planeta */
export function ringsFor(b, rng, mass) {
  const gas = isGas(b.cls), icy = b.light < 0.3, density = 5.514 * b.M / b.r ** 3, limit = clamp(2.456 * Math.cbrt(density / (icy ? 0.55 : 1.9)), 1.7, 7.2), hill = b.orbit.a * (1 - b.orbit.e) * Math.cbrt(b.M * 3.003e-6 / (3 * mass)) / (b.r * 4.2587e-5), room = hill * 0.3;
  const luck = rng(), flavor = rng(), pick = rng.pick(icy ? ICE : ROCK), seed = rng.int(1, 9999), u = rng(), v = rng(), born = gas && b.M > 45 && b.age < 0.012; if (room < 1.6) return null;
  const make = (inn, out, alpha, kind, origin, m = pick) => ({ in: inn, out, alpha, kind, origin, seed, made: m[0], tint: m[2], tints: m.slice(1) });
  if (born) return room > 9 ? make(1.6, Math.min(room, 14 + 22 * u), 0.55 + 0.4 * v, 'disc', 'Disco de formação: é dele que as luas vão nascer', ROCK[0]) : null;
  const chance = gas ? (b.light > 60 ? 0.02 : b.light > 2 ? 0.1 : b.cls === 'subneptune' ? 0.14 : 0.52) : b.light > 60 || b.M < 0.02 ? 0 : 0.05; if (luck > chance) return null;
  const inn = 1.12 + 0.5 * u, top = Math.min(limit, room); if (top < inn + 0.2) return null;
  if (flavor < (gas ? 0.3 : 0.4)) return make(1.1 + 0.35 * u, top * (0.88 + 0.12 * v), 0.75 + 0.25 * u, 'super', 'Restos de uma lua grande que chegou perto demais e se partiu');
  if (flavor < 0.62) return make(inn, Math.min(top, inn + 0.5 + 1.2 * v), 0.5 + 0.45 * u, 'random', 'Restos de luas pequenas e cometas capturados');
  return make(inn, Math.min(top, inn + 0.25 + 0.6 * v), 0.08 + 0.35 * u, 'thin', 'Poeira arrancada de luas pequenas por impactos');
}
