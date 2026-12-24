// Ficha técnica completa de um corpo, calculada só quando alguém olha para ele.
import { EARTH, len, relative } from '../universe/position.js';
import { describeStar } from '../stellar/star.js';
import { lookOf, skyOf } from './looks.js';
import { CLASSES, classTitle, clamp, habitable, heatWord, isGas, placeOf, stageOf, subsolar } from './physics.js';

/** Índice de semelhança com a Terra (Schulze-Makuch et al., 2011): 0 a 1. */
function similarity(b) { const f = (x, x0, w) => (1 - Math.abs(x - x0) / (x + x0)) ** (w / 4); return f(b.r, 1, 0.57) * f(b.density / 5.514, 1, 1.07) * f(b.escape / 11.186, 1, 0.7) * f(Math.max(1, b.T), 288, 5.58); }
const memo = new WeakMap();
export function describeBody(b) {
  let d = memo.get(b); if (d) return d; const { star, parent, orbit: o } = b, s = describeStar(star), sun = b.sun, h = b.h, dark = sun.kind === 'bh' && !sun.acc, host = h.key === 'B' ? describeStar(b.system.pair.b).name : h.key === 'AB' ? `${describeStar(star).name.replace(/ A$/, '')}${b.system.pair.real ? ' e a companheira' : ' AB'}` : s.name, zone = habitable(sun), a = b.sunA, world = b.kind === 'planet' || b.kind === 'moon', gas = isGas(b.cls);
  const at = placeOf(b.light, zone), place = !zone || !world ? null : at === 'mild' ? 'Na zona habitável' : placeOf(b.light, zone, true) === 'mild' ? (at === 'hot' ? 'Na borda quente da zona' : 'Na borda fria da zona') : at === 'hot' ? 'Perto demais para água líquida' : 'Longe demais para água líquida';
  const day = subsolar(b), swing = b.range ?? (gas ? null : b.cls === 'molten' ? [b.T - 40, b.T + 60] : b.P > 5 ? [b.T - 4, b.T + 4] : b.P > 0.05 ? [b.T * (b.locked && !parent ? 0.76 : 0.84), b.T * (b.locked && !parent ? 1.17 : 1.12)] : world ? [Math.min(b.T * 0.92, day * (b.locked && !parent ? 0.14 : 0.27)), Math.max(b.T * 1.06, day)] : null);
  d = {
    name: b.name, alias: b.alias, code: b.code, note: b.note, title: classTitle(b), about: b.cls !== 'lava' ? CLASSES[b.cls][1] : b.P > 5 ? 'O ar espesso prende tanto calor que a rocha derreteu no planeta inteiro, até do lado da noite.' : day > 2000 ? 'A superfície derrete sob o calor da estrela, e a rocha chega a evaporar.' : CLASSES.lava[1], heat: heatWord(b, zone), zone, at, star: host, dark, host: h.key || (b.system.pair ? 'A' : ''), system: b.system.name, real: b.real, est: b.est ?? new Set(), age: b.age, born: star.age - b.age, stage: gas || !world || b.cls === 'captured' ? null : stageOf(b.age, b.M), geology: geology(b), own: gas && b.T > 300 && b.T > 1.35 * b.Teq0 ? 'O próprio planeta: ele ainda perde o calor da formação' : b.cls === 'molten' ? 'Os impactos da formação: o vapor não deixa o calor escapar' : null, tone: b.look ? null : lookOf(b).tone, sky: skyOf(b)?.[0] ?? null, place, swing,
    kg: b.M * 5.972e24, M: b.M, r: b.r, km: b.km, shape: b.axes ? b.axes.map((x) => 2 * x * b.km) : null, gravity: b.gravity * 9.807, g: b.gravity, escape: b.escape, density: b.density, T: b.T, P: b.P, air: b.air, core: b.core ?? [], albedo: b.A, water: b.water, life: b.life ?? null, flat: b.flat,
    day: b.hours, locked: b.locked, retro: b.tilt > 90, tilt: b.tilt, solar: b.locked && !parent ? Infinity : dayLength(b), a: o.a, e: o.e, inc: o.i * 57.29578, peri: o.a * (1 - o.e), apo: o.a * (1 + o.e), year: o.days, speed: o.speed, light: b.light, sunA: a, sunSize: 2 * Math.atan(h.sun.s.R * 0.00465047 / a) * 57.29578, sunName: host, sunL: sun.L, solo: !b.system.pair,
    moons: b.moons.length, rings: b.rings, esi: b.kind === 'planet' && !b.gas && b.P > 1e-3 ? similarity(b) : null, how: { transit: 'Trânsito: a estrela escurece quando o planeta passa na frente', RV: 'Velocidade radial: a estrela balança com o puxão do planeta', imaging: 'Imagem direta', microlensing: 'Microlente gravitacional', timing: 'Variação no ritmo de um pulsar ou de eclipses', astrometry: 'Astrometria' }[b.how], found: b.year,
    field: magnet(b), fromEarth: len(relative(b.pos, EARTH)),
  };
  memo.set(b, d); return d;
}
/** Dia solar em horas: de um meio-dia ao outro. */
function dayLength(b) { const y = (b.parent ? b.parent.orbit.days : b.orbit.days) * 24, sign = b.tilt > 90 ? -1 : 1, k = sign / b.hours - 1 / y; return Math.abs(1 / k); }
/** Quanto calor ainda sobra no interior: corpos pequenos esfriam depressa, os grandes seguem ativos por bilhões de anos. */
function geology(b) {
  if (isGas(b.cls) || b.r < 0.15 || b.kind !== 'planet' && b.kind !== 'moon' || b.cls === 'captured' || b.parent && b.real) return null;
  if (b.cls === 'molten') return 'Oceano de magma em todo o globo'; if (b.cls === 'volcanic') return 'Erupções sem parar, alimentadas pelas marés'; if (b.cls === 'hadean') return 'Intensa: vulcões e impactos';
  if (b.cls === 'lava') return b.P > 5 ? 'Oceano de magma em todo o globo' : 'Rocha derretida pelo calor da estrela'; if (b.tidal > 0.3) return 'Mantida viva pelas marés'; const x = b.age / (10 * b.M ** 0.6); return x < 0.9 ? 'Ativa, com vulcões e terremotos' : x < 2.2 ? 'Fraca, com vulcões raros' : 'Morta: o interior já esfriou';
}
function magnet(b) {
  const known = { mercurio: 'Fraco, 1% do terrestre', venus: 'Nenhum', terra: 'Forte, gerado pelo núcleo de ferro líquido', marte: 'Só restos na crosta', jupiter: 'O mais forte: 20 mil vezes o da Terra', saturno: 'Muito forte', urano: 'Forte e torto', netuno: 'Forte e torto', ganimedes: 'Fraco, mas próprio', lua: 'Só restos na crosta' }[b.key]; if (known && b.id.includes('*sol')) return known;
  if (b.gas) return b.M > 60 ? 'Muito forte' : 'Forte'; if (b.r < 0.3) return null; const x = b.M * clamp(40 / b.hours, 0, 2); return x > 0.6 ? (b.P > 1e-3 ? 'Provável, capaz de proteger o ar' : 'Provável') : x > 0.1 ? 'Fraco' : 'Quase nenhum';
}
