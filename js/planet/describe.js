// Ficha técnica completa de um corpo, calculada só quando alguém olha para ele.
import { EARTH, len, relative } from '../universe/position.js';
import { describeStar } from '../stellar/star.js';
import { CLASSES, classTitle, clamp, heatWord } from './physics.js';

/** Índice de semelhança com a Terra (Schulze-Makuch et al., 2011): 0 a 1. */
function similarity(b) { const f = (x, x0, w) => (1 - Math.abs(x - x0) / (x + x0)) ** (w / 4); return f(b.r, 1, 0.57) * f(b.density / 5.514, 1, 1.07) * f(b.escape / 11.186, 1, 0.7) * f(Math.max(1, b.T), 288, 5.58); }
const memo = new WeakMap();
export function describeBody(b) {
  let d = memo.get(b); if (d) return d; const { star, parent, orbit: o } = b, s = describeStar(star), zone = s.zone, a = b.sunA;
  const place = !zone || b.kind !== 'planet' && b.kind !== 'moon' ? null : a < zone[0] * 0.95 ? 'Quente demais' : a > zone[1] * 1.05 ? 'Fria demais' : 'Na zona habitável';
  const swing = b.range ?? (b.gas ? null : b.P > 5 ? [b.T - 4, b.T + 4] : b.P > 0.05 ? [b.T - (b.locked ? 70 : 45), b.T + (b.locked ? 50 : 35)] : b.kind === 'planet' || b.kind === 'moon' ? [Math.max(8, b.T * (b.locked && b.kind === 'planet' ? 0.25 : 0.42)), b.T * 1.32] : null);
  d = {
    name: b.name, alias: b.alias, code: b.code, note: b.note, title: classTitle(b), about: CLASSES[b.cls][1], heat: heatWord(b.T), star: s.name, system: b.system.name, real: b.real, est: b.est ?? new Set(), age: Math.min(star.age, 13.5), place, swing,
    kg: b.M * 5.972e24, M: b.M, r: b.r, km: b.km, shape: b.axes ? b.axes.map((x) => 2 * x * b.km) : null, gravity: b.gravity * 9.807, g: b.gravity, escape: b.escape, density: b.density, T: b.T, P: b.P, air: b.air, core: b.core ?? [], albedo: b.A, water: b.water, life: b.life ?? null, flat: b.flat,
    day: b.hours, locked: b.locked, retro: b.tilt > 90, tilt: b.tilt, solar: b.locked && !parent ? Infinity : dayLength(b), a: o.a, e: o.e, inc: o.i * 57.29578, peri: o.a * (1 - o.e), apo: o.a * (1 + o.e), year: o.days, speed: o.speed, light: star.s.L / a ** 2, sunA: a, sunSize: 2 * Math.atan(star.s.R * 0.00465047 / a) * 57.29578, sunName: s.name,
    moons: b.moons.length, rings: b.rings, esi: b.kind === 'planet' && !b.gas ? similarity(b) : null, how: { transit: 'Trânsito: a estrela escurece quando o planeta passa na frente', RV: 'Velocidade radial: a estrela balança com o puxão do planeta', imaging: 'Imagem direta', microlensing: 'Microlente gravitacional', timing: 'Variação no ritmo de um pulsar ou de eclipses', astrometry: 'Astrometria' }[b.how], found: b.year,
    field: magnet(b), fromEarth: len(relative(b.pos, EARTH)),
  };
  memo.set(b, d); return d;
}
/** Dia solar em horas: de um meio-dia ao outro. */
function dayLength(b) { const y = (b.parent ? b.parent.orbit.days : b.orbit.days) * 24, sign = b.tilt > 90 ? -1 : 1, k = sign / b.hours - 1 / y; return Math.abs(1 / k); }
function magnet(b) {
  const known = { mercurio: 'Fraco, 1% do terrestre', venus: 'Nenhum', terra: 'Forte, gerado pelo núcleo de ferro líquido', marte: 'Só restos na crosta', jupiter: 'O mais forte: 20 mil vezes o da Terra', saturno: 'Muito forte', urano: 'Forte e torto', netuno: 'Forte e torto', ganimedes: 'Fraco, mas próprio', lua: 'Só restos na crosta' }[b.key]; if (known && b.id.includes('*sol')) return known;
  if (b.gas) return b.M > 60 ? 'Muito forte' : 'Forte'; if (b.r < 0.3) return null; const x = b.M * clamp(40 / b.hours, 0, 2); return x > 0.6 ? 'Provável, capaz de proteger o ar' : x > 0.1 ? 'Fraco' : 'Quase nenhum';
}
