// Sistemas estelares: planetas, luas, anéis, cinturões e asteroides de uma estrela.
//
// Estrelas reais só têm corpos conhecidos (Sistema Solar e exoplanetas). As demais são sorteadas pela semente da própria estrela,
// sem consumir o RNG do censo. As órbitas ficam paradas na posição do dia em que a página foi aberta.
// Cada corpo é { body, id: "estrela/caminho", kind, star, parent, pos, d, R (anos-luz), km, M e raio em Terras… }.
// `pos` usa a mesma célula da estrela mais o vetor local `d`: assim a precisão é de centímetros, mesmo a bilhões de anos-luz.
import { hash, makeRng } from '../core/rng.js';
import { add, frame, sky, turn } from '../universe/sky.js';
import { EARTH, relative } from '../universe/position.js';
import { EXOPLANETS } from '../data/exoplanets.js';
import { PLANET_NOTES } from '../data/planet-notes.js';
import { SOLAR, SMALL_MOONS, MOON_NOTES } from '../data/solar-system.js';
import { SOLAR_MOONS } from '../data/solar-moons.js';
import { lifeTotal } from '../stellar/evolution.js';
import { AU_LY, EARTH_KG, EARTH_KM, JUP, KM_LY, clamp, delay, equilibrium, flattening, gasAir, gasClass, gasRadius, gasTemp, habitable, innerHeat, interior, isGas, massFrom, solidRadius, weather } from './physics.js';
import { ringsFor } from './rings.js';
import { basis, inFrame, kepler, orbit, orbitPoint, unit } from './orbit.js';
import { innerLimit, leadOf, outerLimit, pairOf, scale } from '../stellar/binary.js';

export { orbitPoint };

const RAD = Math.PI / 180, TAU = Math.PI * 2, RSUN_AU = 0.00465047, DAY = 86400000;
const roman = (n) => 'X'.repeat(Math.floor(n / 10)) + ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10]; // até 39
const LET = 'ABCDEFGHJKLMNOPQRSTUVWXYZ';
const text = (s) => hash(...[...s].map((c) => c.charCodeAt(0)));
/** Hoje, em dias julianos. Fixo durante a sessão: as órbitas não andam enquanto se joga. */
export const TODAY = Date.now() / DAY + 2440587.5;

const ECLIPTIC = basis(sky(270, 66.5607).u);

// ---- Quem os planetas orbitam ----
/**
 * Anfitriões de um sistema: a estrela ou, nos pares, A, B e as duas juntas (AB).
 * { key, s: estado da estrela (das duas somadas, em AB), M0, d: centro da órbita a partir de A (anos-luz), sun: a estrela que ilumina e onde está,
 *   lo e hi: faixa de órbitas estáveis (UA), extra: luz que chega da outra estrela (Terra = 1) }
 */
function hostsOf(sys) {
  const { star } = sys, p = sys.pair, host = (key, st, d, o = {}) => ({ key, s: st.s, M0: st.M0, d, sun: { s: st.s, d }, lo: 0, hi: Infinity, extra: 0, zone: habitable(st.s), calm: st.s.kind === 'ms' || st.s.kind === 'sub', wait: st.s.kind === 'ns' || st.s.kind === 'bh' ? lifeTotal(st.M0) : 0, ...o });
  if (!p) return sys.hosts = [host('', star, [0, 0, 0])];
  const { a, b, sep, e } = p, m = a.s.m + b.s.m, top = b.s.L > a.s.L ? b : a, L = a.s.L + b.s.L, both = { s: { kind: top.s.kind, m, L, T: (a.s.T * a.s.L + b.s.T * b.s.L) / L, R: Math.max(a.s.R, b.s.R) }, M0: top.M0 };
  return sys.hosts = [host('', a, [0, 0, 0], { hi: sep * innerLimit(b.s.m / m, e), extra: b.s.L / sep ** 2 }), host('B', b, p.d, { hi: sep * innerLimit(a.s.m / m, e), extra: a.s.L / sep ** 2 }),
    host('AB', both, p.bary, { lo: sep * outerLimit(Math.min(a.s.m, b.s.m) / m, e) * 1.06, sun: { s: top.s, d: top === a ? [0, 0, 0] : p.d }, wait: 0 })];
}

/** Completa um corpo: posição, eixo de rotação, gravidade, velocidade de escape e o resto que a ficha e o desenho usam. */
function finish(b, sys, opts = {}) {
  if (!b.real) b.T = Math.max(2.9, b.T);
  const { star } = sys, at = b.parent, h = b.h ??= at?.h ?? sys.hosts[0], mass = at ? at.M * 3.003e-6 : h.s.m, rng = makeRng(hash(b.seed, 0xf1)), o = b.orbit;
  b.star = star; b.g = star.g; b.body = true; b.system = sys; b.age = Math.min(b.age ?? star.age, star.age - 1e-4); // ninguém é mais velho que a própria estrela
  b.id = at ? `${at.id}-${b.key}` : `${star.id}/${b.key}`;
  b.km = b.R0 ?? b.r * EARTH_KM; b.r = b.km / EARTH_KM; b.density = 5.514 * b.M / b.r ** 3; b.gravity = b.M / b.r ** 2; b.escape = 11.186 * Math.sqrt(b.M / b.r);
  o.days ??= 365.25 * Math.sqrt(o.a ** 3 / (mass + b.M * 3.003e-6)); o.E = kepler(o.M, o.e); o.frame ??= sys.frame;
  const p = orbitPoint(o, o.E), k = o.a * AU_LY; b.d = p.map((x, i) => x * k + (at ? at.d[i] : h.d[i])); b.sun = h.s; b.pos = { c: star.pos.c, l: star.pos.l, d: b.d };
  o.normal = inFrame(o.frame, Math.sin(o.i) * Math.sin(o.node), -Math.sin(o.i) * Math.cos(o.node), Math.cos(o.i)); o.speed = 29.785 * Math.sqrt((mass + b.M * 3.003e-6) / o.a);
  b.sunA = at ? at.sunA : o.a; b.axes ??= null; const top = b.axes ? Math.max(...b.axes) : 1; b.reach = b.km * top; b.R = b.reach * KM_LY; // R: raio do ponto mais alto
  b.light ??= h.s.L / b.sunA ** 2;
  // Rotação: travada por maré perto do dono, livre longe dele
  const lock = opts.locked ?? (at ? o.a / (at.km * 6.685e-9) < 65 : isGas(b.cls) ? o.a < 0.12 * h.s.m ** 0.33 : o.a < 0.42 * h.s.m ** 0.33);
  b.locked = lock; b.hours ??= lock ? o.days * 24 : isGas(b.cls) ? rng.range(8.5, 19) : b.round === false ? rng.range(2.4, 30) : Math.min(6000, 10 ** rng.range(1, 1.75) * (rng() < 0.12 ? 20 : 1)); if (!b.real && !lock) b.hours = Math.max(b.hours, (b.round === false ? 3.5 : 4.4) / Math.sqrt(b.density)); /* mais depressa que isso, ele se desmancharia */ b.retro ??= !lock && !at && rng() < 0.08;
  let pole = opts.pole && sky(...opts.pole).u, tilt = opts.tilt;
  if (!pole) { tilt ??= lock ? (at ? 0 : 0.02) : Math.min(170, Math.abs(rng.gauss()) * 24 + (b.retro ? 140 : 0)); const f = basis(o.normal), a = opts.tilt == null ? rng() * TAU : (b.seed % 628) / 100; pole = inFrame(f, Math.sin(tilt * RAD) * Math.cos(a), Math.sin(tilt * RAD) * Math.sin(a), Math.cos(tilt * RAD)); }
  b.tilt = Math.acos(clamp(pole[0] * o.normal[0] + pole[1] * o.normal[1] + pole[2] * o.normal[2], -1, 1)) / RAD; b.pole = pole;
  const home = at ? at.d.map((x, i) => x - b.d[i]) : b.d.map((x, i) => h.d[i] - x); // travado: a face x olha para o dono
  let x = home; if (!lock) { const g = basis(pole), a = b.id.endsWith('*sol/terra') ? null : rng() * TAU; x = a == null ? turn(frame(basis(pole).x, pole), [Math.cos((280.46062 + 360.98564737 * (TODAY - 2451545)) * RAD), Math.sin((280.46062 + 360.98564737 * (TODAY - 2451545)) * RAD), 0]) : add([Math.cos(a), g.x], [Math.sin(a), g.y]); }
  b.quat = frame(x, pole); b.flat ??= b.round === false ? 0 : isGas(b.cls) || b.hours < 60 ? flattening(b.hours, b.density) : 0;
  b.gas = isGas(b.cls); b.moons = []; if (at) at.moons.push(b); sys.bodies.push(b); return b;
}
const letter = (i) => 'bcdefghijklmnopqrstuvwxyz'[i] ?? `b${i}`;

// ---- Sistema Solar ----
/** Idades medidas ou aceitas hoje, em bilhões de anos. O Sol tem 4,57. */
const BORN = { jupiter: 4.566, saturno: 4.565, urano: 4.56, netuno: 4.56, marte: 4.56, terra: 4.54, venus: 4.5, mercurio: 4.5, lua: 4.51, caronte: 4.5 };
function solar(sys) {
  const at = {};
  sys.name = 'Sistema Solar'; sys.frame = ECLIPTIC; sys.real = true;
  for (const r of SOLAR) {
    const [a, e, i, node, w, M, epoch] = r.orbit, days = 365.25636 * a ** 1.5, mars = r.kg / EARTH_KG, cls = { jupiter: 'ammonia', saturn: 'ammonia', uranus: 'icegiant', neptune: 'icegiant', venus: 'venus', earth: 'terra', mars: 'mars', mercury: 'mercurial' }[r.look] ?? (r.kind === 'dwarf' ? 'ice' : 'captured');
    const b = { key: r.id, kind: r.kind, name: r.name, code: r.code, note: r.note, group: r.group, seed: text(r.id), real: true, est: new Set(r.est ?? []), look: r.look, age: BORN[r.id] ?? 4.565, cls: r.id === 'ceres' ? 'selena' : cls, bulk: a > 5 ? 'ice' : 'terra', R0: r.km, r: r.km / EARTH_KM, M: mars, P: r.P ?? 0, air: r.air ?? null, T: r.T, range: r.range, A: r.A, water: r.water ?? 0, life: r.life, core: r.core ?? null, hours: r.rot, retro: false, flat: r.flat, rings: r.rings,
      round: r.ax ? false : r.kind === 'asteroid' || r.kind === 'comet' ? r.km > 200 : true, axes: r.ax ? r.ax.map((x) => x / r.km) : null, shape: { bilobe: r.bilobe, top: r.top, bend: r.bend }, orbit: { a, e, i: i * RAD, node: node * RAD, w: w * RAD, M: M * RAD + TAU * (TODAY - epoch) / days, days } };
    if (r.id === 'haumea') b.round = false;
    at[r.id] = finish(b, sys, { locked: false, pole: r.pole, tilt: r.tilt });
  }
  for (const [who, id, name, km, kg, A, akm, days, e, inc, look, ax] of [...SOLAR_MOONS, ...SMALL_MOONS]) {
    const p = at[who], n = MOON_NOTES[id] ?? {}, rng = makeRng(text(id)), far = akm / p.km > 80 || id === 'lua', T = n.T ?? equilibrium(1, p.orbit.a, Math.min(A, 0.8)), round = !ax && km > 190 && look !== 'sponge';
    const cls = { io: 'volcanic', europa: 'cracked', enceladus: 'cracked', titan: 'titan', moon: 'selena' }[look] ?? (round ? 'ice' : 'captured');
    finish({ key: id, kind: 'moon', name, parent: p, seed: text(id), real: true, est: new Set(), look, cls, age: BORN[id] ?? Math.min(4.56, p.age), bulk: id === 'lua' || id === 'io' ? 'terra' : p.orbit.a > 3 ? 'ice' : 'terra', R0: km, M: kg / EARTH_KG, P: n.P ?? 0, air: n.air ?? null, T, range: n.range, A, water: 0, core: n.core ?? null, note: n.note, round, axes: ax ? ax.map((x) => x / km) : round ? null : [1.15, 0.98, 0.88], shape: {},
      orbit: { ...orbit(rng, akm * 6.685e-9, e, inc), i: inc * RAD, days: Math.abs(days), frame: far ? ECLIPTIC : basis(p.pole), ...(id === 'lua' ? { node: (125.04 - 0.0529538 * (TODAY - 2451545)) * RAD, w: (318.15 + 0.1643573 * (TODAY - 2451545)) * RAD, M: (134.96 + 13.064993 * (TODAY - 2451545)) * RAD } : {}) } }, sys, { locked: akm / p.km < 80 && id !== 'hiperion' ? true : id === 'japeto' });
  }
  sys.belts = [{ name: 'Cinturão de asteroides', in: 2.1, out: 3.3, thick: 0.18, n: 5200, tint: [0.62, 0.55, 0.47] }, { name: 'Troianos de Júpiter', in: 5.05, out: 5.35, thick: 0.12, n: 1100, tint: [0.5, 0.42, 0.36], arcs: [at.jupiter, 60] }, { name: 'Cinturão de Kuiper', in: 39, out: 48, thick: 0.12, n: 4200, tint: [0.55, 0.6, 0.68] }];
  sys.radius = 108 * AU_LY; sys.span = 30.07;
}

// ---- Exoplanetas conhecidos ----
let known; const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
export const hostSlug = (e) => e.s ?? slug(e.n);
const catalog = () => (known ??= new Map(EXOPLANETS.map((e) => [hostSlug(e), e])));
function exo(sys, entry) {
  const { star } = sys, h = sys.hosts[sys.pair?.ab ? 2 : 0], to = unit(relative(EARTH, star.pos)), rng = makeRng(text(entry.n)), side = basis(to), a0 = rng() * TAU;
  sys.real = true; const { zone, calm } = h; const mean = entry.p.map((p) => p[6]).filter((x) => x), tilt = (mean.length ? mean.reduce((a, b) => a + b, 0) / mean.length : 60) * RAD; // inclinação medida em relação à linha de visada
  sys.frame = basis(inFrame(side, Math.sin(tilt) * Math.cos(a0), Math.sin(tilt) * Math.sin(a0), Math.cos(tilt)));
  for (const [name, m, rad, days, a, e, inc, year, how] of entry.p) {
    const n = PLANET_NOTES[name] ?? {}, est = new Set(['T', 'P', 'air', 'core', 'rot', 'A']), r2 = makeRng(text(name)), Teq = equilibrium(h.s.L, a, 0), tq = n.Tq ?? (n.hot ? 1000 : how === 'imaging' ? Math.max(Teq, 1.1 * innerHeat(m ?? 1000, star.age, true)) : Teq * 0.92);
    let M = m, r = rad; if (M && r && r < 4 && !n.bulk && 5.514 * M / r ** 3 > 16 || M && r && 5.514 * M / r ** 3 < 0.03) M = null; /* limite ou engano do catálogo, não uma medida */ if (M == null) { est.add('M'); M = massFrom(r); } if (r == null) { est.add('R'); r = M < 4.4 ? solidRadius(M, n.bulk ?? 'terra') : gasRadius(M, tq, r2()); }
    const rho = 5.514 * M / r ** 3, solid = n.cls ? !isGas(n.cls) : r < 1.75 || (r < 2.4 && rho > 4.2), b = { h, key: slug(name.slice(name.lastIndexOf(' ') + 1)), kind: 'planet', name, alias: n.alias, note: n.note, seed: text(name), real: true, est, year, how, M, r, Teq: tq, light: h.s.L / a ** 2, Teq0: Teq, pal: n.pal, rings: n.rings, flat: n.flat, hours: n.hours, tidal: 0,
      bulk: n.bulk ?? (rho > 8.5 && M < 8 ? 'ferria' : rho < 3.4 && solid && rad && m ? 'aquaria' : 'terra'), orbit: { a, e: Math.min(0.95, e ?? 0), i: Math.abs(r2.gauss()) * 0.6 * RAD, node: r2() * TAU, w: r2() * TAU, M: r2() * TAU, days } };
    b.age = star.age - Math.min(delay(b, makeRng(hash(b.seed, 0xa9e))), star.age * 0.4); est.add('age');
    if (solid) { weather(b, r2, { P: n.P, water: n.water ?? (n.cls === 'ocean' ? 1 : undefined), age: b.age, zone, calm, sunT: h.s.T, real: true, lift: n.water > 0.12 && !n.cls }); if (n.cls && b.cls !== n.cls) { b.cls = n.cls; b.sub = null; if (n.cls === 'ocean') { b.water = 1; if (b.bio === 2) { b.bio = 1; b.deep = true; b.life = 'Complexa, só no oceano'; } } else { b.bio = 0; b.life = null; } if (n.cls === 'lava') b.water = 0; } b.bio0 = 0; b.core = interior(b, r2); }
    else { gasify(b, n.cls, zone, r2, n.Tq || n.hot || how === 'imaging' ? tq : null); }
    b.key = b.key || 'x'; if (sys.bodies.some((x) => x.key === b.key)) b.key += sys.bodies.length; finish(b, sys);
  }
  const far = Math.max(...entry.p.map((p) => p[4] * (1 + (p[5] ?? 0)))); sys.span = far; sys.radius = far * 3.6 * AU_LY; sys.belts = [];
}

// ---- Sorteados ----
// Quase toda estrela tem companhia. As gigantes e as massivas são as que mais se veem no céu, por isso também têm mundos com frequência:
// na natureza, planetas em volta das mais massivas são pouco conhecidos, e aqui o jogo toma uma licença.
const CHANCE = { sub: 0.94, rgb: 0.86, clump: 0.86, hb: 0.72, agb: 0.8, carbon: 0.78, cepheid: 0.74, bright: 0.74, bsg: 0.7, ysg: 0.66, rsg: 0.7, lbv: 0.5, wr: 0.5, wd: 0.55, ns: 0.3, bh: 0.09 };
function chance({ kind, m }, feh) { const base = kind === 'ms' ? (m < 2.5 ? 0.94 : m < 6 ? 0.86 : 0.76) : CHANCE[kind] ?? 0; return Math.min(0.97, base * clamp(1 + feh * 0.2, 0.6, 1.05)); }
const ALBEDO = { ammonia: 0.4, water: 0.6, clear: 0.12, alkali: 0.05, silicate: 0.1, icegiant: 0.3, neptunian: 0.18, subneptune: 0.3, puffy: 0.15 };
/** Completa um planeta de gás. `T`: temperatura medida, quando existe. */
function gasify(b, cls, zone, rng, T = null) { b.A = 0.3; b.cls = cls ??= gasClass(b.M, b.r, T ?? gasTemp(b, zone, b.age)); b.A = ALBEDO[cls]; b.T = T ?? gasTemp(b, zone, b.age); b.Teq = T ?? b.Teq0 * 0.92; b.P = 0; b.water = 0; b.bio = 0; b.life = b.sub = null; b.air = gasAir(cls, b.Teq, rng); b.core = interior(b, rng); return b; }
/** Do que é feito um corpo sólido que recebe esta luz: gelo não resiste perto da estrela. */
const settle = (bulk, light, M) => (light < 0.34 || bulk !== 'ice' && bulk !== 'aquaria' ? bulk : M > 0.35 && light < 900 ? 'aquaria' : 'terra');

/** Órbita mais próxima (UA) em que o planeta não se despedaça pela maré da estrela nem desestabiliza o vizinho de dentro (4 raios de Hill mútuos). */
function nearestStable(b, prev, { s }) {
  const { M, r, orbit: { e } } = b, x = prev ? 4 * Math.cbrt((M + prev.M) * 3.003e-6 / (3 * s.m)) : 0, tide = s.kind === 'bh' ? 0 : 2.5 * RSUN_AU * Math.cbrt(1.41 * s.m / (5.514 * M / r ** 3)) / (1 - e);
  return Math.max(tide, prev ? prev.orbit.a * (1 + x / 2) / (1 - x / 2) : 0, prev ? prev.orbit.a * (1 + prev.orbit.e) * 1.04 / (1 - e) : 0);
}
function planet(sys, h, rng, a, frost, key, prev) {
  const { star } = sys, { m, L } = h.s, cold = a > frost; let light = L / a ** 2 + h.extra, Teq = h.extra ? equilibrium(light, 1, 0) : equilibrium(L, a, 0); const feh = star.feh ?? 0, u = rng(), giant = clamp((h.rich ? 0.12 : 0) + 0.36 * 10 ** (feh * 1.4) * Math.min(1.6, m ** 0.8), 0, 0.7);
  const b = { h, key, kind: 'planet', seed: hash(star.seed, text(key), 0x9b), Teq0: Teq, light, tidal: 0, orbit: orbit(rng, a, rng.gauss() * (a < 0.1 ? 0.015 : 0.06) * (h.rich ? 0.4 : 1), rng.gauss() * 1.6) };
  let kind = cold ? (u < giant * (a < frost * 4 ? 1 : 0.35) ? 'jove' : u < giant + 0.34 ? 'nept' : 'rock') : u < giant * 0.13 ? 'jove' : u < giant * 0.13 + 0.05 ? 'nept' : u < 0.08 + 0.24 * clamp(m + 0.3) + giant * 0.13 ? 'mini' : 'rock';
  const bare = kind === 'mini' && light > 260 || kind === 'nept' && light > 900; if (bare) kind = 'rock'; // a luz intensa soprou o hidrogênio e deixou só o núcleo
  if (kind === 'jove') b.M = clamp(JUP * 10 ** (rng.gauss() * 0.48 - 0.02), 48, Math.min(12.8 * JUP, 6660 * m)); /* o disco de uma estrela pequena não tem matéria para um gigante maior que 2% dela */ else if (kind === 'nept') b.M = clamp(16 * 10 ** (rng.gauss() * 0.17), 7, 45); else if (kind === 'mini') b.M = rng.range(3.2, 13);
  if (kind === 'rock') {
    b.M = bare ? rng.range(4, 14) : rng() < 0.2 * clamp(m + 0.3) ? rng.range(2.1, 11) : clamp(10 ** (rng.gauss() * 0.46 - 0.12) * (cold ? 0.4 : 1) * clamp(m + 0.35, 0.4, 1.1), 0.004, 8.5); const v = rng();
    b.bulk = settle(cold ? (v < 0.72 ? 'ice' : v < 0.9 ? 'aquaria' : a > frost * 2.5 ? 'ice' : 'terra') : h.s.kind === 'carbon' || v < 0.05 ? 'carbonia' : v < (a < frost * 0.12 ? 0.18 : 0.1) ? 'ferria' : !bare && b.M > 0.35 && v > (b.M > 2 ? 0.55 : a > frost * 0.3 ? 0.7 : 0.85) ? 'aquaria' : 'terra', light, b.M);
    b.r = solidRadius(b.M, b.bulk) * (0.97 + 0.06 * rng());
  } else { b.r = gasRadius(b.M, Teq, rng()) * (light > 15 && b.M < 160 && rng() < 0.3 ? rng.range(1.3, 1.7) : 1); b.cls = 'clear'; if (kind === 'mini') b.r = Math.max(b.r, solidRadius(b.M, 'terra') * 1.28); } // com um envelope de hidrogênio, nunca é tão compacto quanto rocha pura
  const safe = nearestStable(b, prev, h); if (safe > a) { if (safe > h.hi) return null; a = b.orbit.a = safe; light = b.light = L / a ** 2 + h.extra; Teq = b.Teq0 = equilibrium(light, 1, 0); if (kind === 'rock') { const to = settle(b.bulk, light, b.M); b.r *= solidRadius(b.M, to) / solidRadius(b.M, b.bulk); b.bulk = to; } }
  const time = star.age - h.wait, early = rng.range(0.1, 0.75); b.age = time - delay(b, rng); if (b.age <= 0) { if (time < 0.0004) return null; b.age = time * early; } // em estrelas muito novas, embriões de planeta ainda em formação
  if (kind === 'rock') { const was = b.bulk; weather(b, rng, { age: b.age, zone: h.zone, calm: h.calm, sunT: h.s.T }); b.core = interior(b, rng); if (was !== b.bulk) rng(); } // `rng()`: o interior de água usa um sorteio a mais
  else { if (b.M > 45 && b.age < 0.1) b.r *= 1.25 - 2.5 * b.age; gasify(b, null, h.zone, rng); } // gigantes novos ainda estão encolhendo
  b.rings = ringsFor(b, rng, h.s.m); return b;
}

function moons(sys, p, rng, frost) {
  const { star } = sys, { h } = p, giant = isGas(p.cls), hill = p.orbit.a * (1 - p.orbit.e) * (p.M * 3.003e-6 / (3 * h.s.m)) ** (1 / 3), rAu = p.km / 1.495979e8, room = hill * 0.45 / rAu; if (room < 5) return;
  const cold = p.orbit.a > frost, clear = p.rings ? p.rings.out * 1.2 : 0, rich = h.rich, count = giant ? (p.M > 45 ? rng.int(...(rich ? [5, 11] : [1, 6])) : rng.int(...(rich ? [2, 7] : [0, 4]))) : rng() < (p.M > 0.08 ? (rich ? 0.7 : 0.42) : 0.2) ? (rng() < 0.25 ? 2 : 1) : 0, eq = basis(p.pole); let a = Math.max(clear, rng.range(giant ? 4.6 : 6, giant ? 8 : 26), 2.6 * Math.cbrt(p.density / 1.1)), n = 0; // fora do limite de Roche
  for (let i = 0; i < count && a < room; i++) {
    const seed = hash(p.seed, i, 0x1007), r = makeRng(seed), ratio = giant ? 10 ** (r.gauss() * 0.5 - 4.5) : 10 ** r.range(-6.5, -1.9), M = clamp(p.M * ratio, 2e-9, giant ? 0.45 : p.M * 0.02), tidal = giant ? clamp(1.35 - a / 11) * clamp(p.M / 90) * (0.5 + r()) : 0, bulk = settle(cold && tidal <= 0.75 ? 'ice' : 'terra', p.light, M), round = M > 5e-6;
    const b = { key: `${++n}`, kind: 'moon', parent: p, name: `${p.name} ${roman(n)}`, seed, M, bulk, r: solidRadius(M, bulk) * (0.96 + 0.1 * makeRng(hash(seed, 0xde5))()), /* umas têm mais gelo, outras mais rocha */ Teq0: p.Teq0, light: p.light, tidal, round, orbit: orbit(r, a * rAu, r.gauss() * 0.008, r.gauss() * 0.7) }; b.orbit.frame = eq; b.age = p.age - (giant ? r.range(1e-4, 2e-3) : r.range(0.004, 0.06)); if (b.age <= 0) break; // luas de gigantes nascem do disco; as de rochosos, de um grande choque
    if (round) weather(b, r, { age: b.age, zone: h.zone, calm: h.calm, sunT: h.s.T }); else { b.cls = 'captured'; b.A = 0.08; b.P = 0; b.water = 0; b.T = p.Teq0 * 0.98; b.axes = [r.range(1.05, 1.4), 1, r.range(0.7, 0.95)]; b.shape = {}; }
    if (round || b.T < DUST) { b.core = interior(b, r); finish(b, sys); } else n--; a *= rich ? r.range(1.35, 1.8) : r.range(1.45, 2.3);
  }
  const extra = giant ? (rich ? rng.int(2, p.M > 45 ? 10 : 4) : rng.int(0, p.M > 45 ? 5 : 2)) : !giant && p.M < 2 && rng() < 0.2 ? rng.int(1, 2) : 0;
  for (let i = 0; i < extra; i++) { // capturadas: pequenas, distantes e tortas; ou pastoras junto dos anéis
    const seed = hash(p.seed, i, 0xca97), r = makeRng(seed), inner = giant && r() < 0.35 && !(clear > 4.4), d = inner ? (p.rings ? p.rings.out + 0.1 : 1.9) + r() * 0.7 : room * r.range(0.35, 1); if (d < 1.6 || (!inner && d < Math.max(a, clear))) continue; const km = 10 ** r.range(0.6, 2.1), M = 4.19 * km ** 3 * 1e9 * r.range(1100, 2400) / EARTH_KG;
    const b = { key: `${++n}`, kind: 'moon', parent: p, name: `${p.name} ${roman(n)}`, seed, M, R0: km, bulk: cold && p.light < 0.34 ? 'ice' : 'terra', cls: 'captured', age: inner ? p.age - 1e-3 : star.age - h.wait - delay({ cls: 'captured' }, r), Teq0: p.Teq0, light: p.light, A: 0.06, P: 0, water: 0, T: p.Teq0 * 0.98, round: false, axes: [r.range(1.05, 1.7), 1, r.range(0.65, 0.95)], shape: { bilobe: r() < 0.12 ? r.range(0.4, 0.9) : 0 }, orbit: orbit(r, d * rAu, inner ? 0.005 : r.range(0.1, 0.45), inner ? 0.2 : r() < 0.6 ? r.range(140, 176) : r.range(20, 50)) }; if (b.age <= 0) continue;
    const { e, i: tip } = b.orbit, rho = 5.514 * M / (km / EARTH_KM) ** 3; b.orbit.a = inner ? Math.max(b.orbit.a, 1.4 * Math.cbrt(p.density / rho) * rAu) : Math.min(b.orbit.a, hill * (tip > Math.PI / 2 ? 0.93 * (1 - 0.98 * e) : 0.48 * (1 - 0.28 * e))); // nem dentro do limite de Roche, nem longe a ponto de escapar (Domingos et al., 2006)
    if (b.T > DUST) { n--; continue; } b.orbit.frame = inner ? eq : sys.frame; b.core = interior(b, r); finish(b, sys);
  }
}
/** Calor (K) em que poeira e pedras soltas evaporam: não há cinturões nem luas pequenas mais quentes que isto. */
const DUST = 1300;
/** Designação de asteroide no estilo do Minor Planet Center: meio mês, letra e ordem. */
const minor = (rng, used) => { for (;;) { const s = `${rng.pick(LET)}${rng.pick(LET)}${rng.int(10, 999)}`; if (!used.has(s)) { used.add(s); return s; } } };
function rocks(sys, h, belt, rng, used, n, cold) {
  const { star } = sys; cold &&= h.s.L / belt.in ** 2 + h.extra < 0.34; // perto de uma estrela que inchou, o gelo já evaporou
  for (let i = 0; i < n; i++) {
    const code = minor(rng, used), seed = hash(star.seed, text(code)), r = makeRng(seed), dwarf = cold ? i < 2 : i === 0 && r() < 0.6, km = dwarf ? r.range(230, cold ? 1100 : 520) : 10 ** r.range(-0.7, 2.25), bulk = cold ? 'ice' : r() < 0.12 ? 'ferria' : 'terra', raw = bulk === 'ferria' ? r.range(3500, 6500) : bulk === 'ice' ? (dwarf ? 550 : 0) + r.range(700, 1900) * (dwarf ? 0.75 : 1) : (dwarf ? 1400 : 0) + r.range(1300, 3300) * (dwarf ? 0.62 : 1), a = r.range(belt.in, belt.out), light = h.s.L / a ** 2 + h.extra, T = equilibrium(light, 1, 0.08), rho = dwarf && bulk === 'terra' && light >= 1 ? Math.max(3000, raw) : raw; // perto da estrela a água se perdeu
    const b = { h, key: code.toLowerCase(), kind: dwarf ? 'dwarf' : 'asteroid', name: `${dwarf ? 'D' : 'A'}/${code}`, seed, M: 4.19 * km ** 3 * 1e9 * rho / EARTH_KG, R0: km, bulk, cls: dwarf ? (cold ? 'ice' : 'selena') : 'captured', group: belt.name, age: star.age - h.wait - delay({ kind: 'asteroid' }, r), Teq0: T, light, A: 0.08, P: 0, water: 0, T, round: dwarf, axes: dwarf ? null : [r.range(1.02, 2), 1, r.range(0.6, 0.98)], shape: { bilobe: !dwarf && r() < 0.16 ? r.range(0.35, 1.05) : 0, top: !dwarf && km < 3 && r() < 0.35 }, orbit: orbit(r, a, r() * 0.18, r.gauss() * belt.thick * 57 * 0.5) }; if (b.age <= 0 || T > DUST) continue;
    b.core = interior(b, r); finish(b, sys);
  }
}
/** Sistema sorteado: cada anfitrião tem a sua chance de formar uma família de planetas. */
function random(sys) {
  sys.used = new Set(); sys.belts = [];
  for (const h of sys.hosts) grow(sys, h);
  const outs = sys.hosts.map((h) => h.out ?? 0); sys.span = Math.max(...outs);
  sys.radius = Math.max(sys.span * 3.6, ...sys.belts.map((b) => b.out * 1.1)) * AU_LY;
  for (const h of sys.hosts) if (h.out) comets(sys, h);
}
/**
 * Cometas: sobras geladas do disco, em órbitas muito esticadas. Vieram depois (0.28.0), por isso têm sorteio próprio e entram no fim da lista:
 * nenhum outro corpo muda de lugar, nome ou identificador. Os de período curto ficam entre os planetas; os outros vêm de muito além do último.
 */
function comets(sys, h) {
  const { star, used } = sys, { L, R } = h.s, rng = makeRng(hash(star.seed, 0xc03e7, ...(h.key ? [text(h.key)] : []))), snow = Math.sqrt(L / Math.max(0.01, 0.33 - h.extra)); // além de `snow` o gelo resiste
  if (h.extra > 0.3 || rng() < 0.12) return;
  for (let i = 0, n = rng.int(1, h.rich ? 8 : 5); i < n; i++) {
    const code = minor(rng, used), seed = hash(star.seed, text(code), 0xc0), r = makeRng(seed), near = r() < 0.6, e = near ? r.range(0.35, 0.8) : r.range(0.75, 0.92), inc = near ? r.gauss() * 12 : r.range(4, 176);
    let a = Math.max(snow * r.range(1.02, 1.6), h.out * (near ? r.range(0.4, 1.5) : 10 ** r.range(0.35, 1.2))); a = Math.min(a, 6000, h.hi * 0.95 / (1 + e)); if (a < snow) continue;
    a = Math.max(a, Math.max(R * RSUN_AU * 5, h.lo) / (1 - e)); if (a * (1 + e) > h.hi) continue; // nem rente à estrela, nem onde a outra o arrancaria
    const km = 10 ** r.range(-0.35, 1.35), light = L / a ** 2 + h.extra, T = equilibrium(light, 1, 0.04);
    const b = { h, key: code.toLowerCase(), kind: 'comet', name: `C/${code}`, seed, look: 'comet', M: 4.19 * km ** 3 * 1e9 * r.range(350, 750) / EARTH_KG, R0: km, bulk: 'ice', cls: 'captured', group: 'Cometas', age: star.age - h.wait - delay({ kind: 'comet' }, r), Teq0: T, light, A: 0.04, P: 0, water: 0, T, round: false, axes: [r.range(1.05, 2.1), 1, r.range(0.6, 0.98)], shape: { bilobe: r() < 0.4 ? r.range(0.4, 1.05) : 0 }, orbit: orbit(r, a, e, inc) };
    if (b.age <= 0) continue; b.core = interior(b, r); finish(b, sys);
  }
}
function grow(sys, h) {
  const { star, pair } = sys, { kind, m, L, R } = h.s, rng = makeRng(hash(star.seed, 0x5157e4, ...(h.key ? [text(h.key)] : []))), hole = kind === 'bh', dead = kind === 'wd' || kind === 'ns' || hole;
  if (rng() > chance(h.s, star.feh ?? 0) * (pair && h.key !== 'AB' ? 0.8 : 1)) return;
  const spin = () => [rng.gauss(), rng.gauss(), rng.gauss()], plane = basis(spin(), spin()); sys.frame ??= pair?.frame ?? plane;
  const rich = h.rich = pair ? null : scale(star.seed, dead);
  const L0 = dead ? Math.max(0.4, h.M0 ** 3) : kind === 'ms' ? L : h.M0 ** 3.6, frost = hole ? 0.5 : 2.7 * Math.sqrt(L0), clear = kind === 'ms' ? 0 : dead ? 1.1 * h.M0 ** 0.4 : R * RSUN_AU * 2.2, tight = rng() < (m < 0.6 ? 0.6 : 0.3); // `clear`: o que a estrela engoliu ao inchar; em volta de um buraco negro tudo é gelado
  let a = Math.max(R * RSUN_AU * 3.2, rng.range(0.012, 0.06) + (tight ? 0 : rng.range(0, 0.28)) * m ** 0.6), want = clamp(Math.round((m < 0.5 ? 4.4 : 6) + rng.gauss() * 2.1), 1, 11), i = 0;
  const melt = Math.sqrt(L / 3500); let end = hole ? 60 : clamp(frost * 2.2, 34 * m ** 0.7, 1500); if (a < melt) a = melt * rng.range(1, L > 200 ? 5 : 1.6); // `melt`: mais perto que isso, nem rocha resiste à luz
  if (rich) { want = rich.want; end = Math.max(end, 60 * m ** 0.5) * 1.6; a = Math.max(Math.min(a, melt * 1.4), R * RSUN_AU * 3.2, clear, 0.012 + 0.04 * m) * rng.range(1, 1.4); } // começa perto e vai longe, para caber tanta coisa
  if (rng() < 0.028 && kind === 'ms' && !rich && !pair) { a = Math.max(R * RSUN_AU * 3.5, rng.range(0.025, 0.06)); want = 1; } // Júpiter quente, quase sempre sozinho
  if (h.lo) { if (h.lo > end * 1.2) return; a = Math.max(a, h.lo * rng.range(1, 1.5)); end = Math.max(end, h.lo * 7); } // estrelas afastadas demais não têm disco de poeira em comum
  end = Math.min(end, h.hi); // só órbitas que a outra estrela não desmancha
  if (dead) want = Math.min(want, rng.int(1, hole ? 3 : 4)); const gaps = [], list = [], hot = want === 1 && !pair;
  while (i < want && a < end) { if (a > clear) { const b = planet(sys, h, rng, a, frost, h.key + letter(i), list.at(-1)); if (b) { i++; a = b.orbit.a; } if (b && hot && a < 0.07 && kind === 'ms' && !isGas(b.cls)) { b.M = JUP * rng.range(0.4, 3); b.bulk = null; b.r = gasRadius(b.M, b.Teq0, rng()); b.age = star.age - Math.min(star.age * 0.5, rng.range(0.001, 0.005)); gasify(b, null, h.zone, rng); b.rings = null; } if (b) list.push(b); }
    let step = tight && a < frost ? rng.range(1.32, 1.75) : rng.range(1.5, 2.35);
    if (rich) { // órbitas mais juntas, com a folga que a gravidade do planeta exige (raio de Hill mútuo) e vãos onde ficam os cinturões
      const x = Math.min(1.1, 4.5 * Math.cbrt(2 * (list.at(-1)?.M ?? 0) * 3.003e-6 / (3 * m))); step = Math.max(1.24 + (step - 1.3) * 0.36, (1 + x / 2) / (1 - x / 2)); if (rich.at.slice(0, rich.voids).includes(i)) step = Math.max(step * 1.35, 2.05);
    }
    const next = a * step; if (next / a > 1.9) gaps.push([a * 1.25, next / 1.2]); a = next; }
  if (!list.length) return;
  const base = nameOfHost(sys, h); for (const [k, b] of list.entries()) { b.name = `${base} ${letter(k)}`; finish(b, sys); }
  for (const p of list) moons(sys, p, makeRng(hash(p.seed, 0x30035)), frost);
  const { used } = sys, out = h.out = list.at(-1).orbit.a, whose = pair ? ` ${h.key || 'A'}` : '';
  const belt = (name, inn, wide, thick, n, tint) => { const b = { name: name + whose, in: inn, out: wide, thick, n, tint, d: h.d }; sys.belts.push(b); return b; };
  gaps.sort((p, q) => Math.abs(Math.log(p[0] / frost)) - Math.abs(Math.log(q[0] / frost)));
  const inner = gaps.filter((g) => g[0] < out && g[1] < h.hi).slice(0, rich ? rich.voids : rng() < 0.7 ? 1 : 0).sort((p, q) => p[0] - q[0]);
  inner.forEach((g, k) => rocks(sys, h, belt(k ? `Cinturão intermediário${k > 1 ? ` ${roman(k)}` : ''}` : 'Cinturão interno', ...g, rng.range(0.05, 0.16), rng.int(2200, 5200), [0.62, 0.55, 0.47]), rng, used, rng.int(4, 8), g[0] > frost * 1.6));
  let edge = out; const far = rich ? rich.outer : rng() < 0.65 ? 1 : 0;
  for (let k = 0; k < far; k++) { const inn = Math.max(edge * rng.range(1.25, 1.6), frost * 2.5), wide = inn * rng.range(1.2, 1.6); if (wide > h.hi) break; edge = wide; rocks(sys, h, belt(k ? 'Cinturão distante' : 'Cinturão externo', inn, wide, rng.range(0.05, 0.14), rng.int(2000, 4500), [0.55, 0.6, 0.68]), rng, used, rng.int(3, 7), true); }
  sys.belts = sys.belts.filter((b) => b.d !== h.d || equilibrium(L / b.in ** 2 + h.extra, 1, 0.08) < DUST);
}
/** "HZS KQ4827-M7B3" para uma estrela só; nos pares, o mesmo com A, B ou AB no fim. */
function nameOfHost(sys, h) { const n = starName(sys.star); return h.key ? `${n.replace(/ A$/, '')} ${h.key}` : n; }

let starName = (s) => s.name ?? s.id; /** Quem monta a interface informa como se escreve o nome de uma estrela. */
export const nameWith = (f) => { starName = f; };
const cache = new Map();
/** Sistema de uma estrela. `bodies` vazio quando ela não tem corpos; `known` falso quando é real e nenhum foi descoberto. */
export function systemOf(star) {
  star = leadOf(star); let s = cache.get(star.id); if (s) { cache.delete(star.id); cache.set(star.id, s); return s; }
  s = { star, id: star.id, bodies: [], belts: [], name: null, frame: null, radius: 0, span: 0, real: !!star.real, pair: pairOf(star) }; hostsOf(s);
  const key = star.id.split('*')[1], home = star.id.startsWith('0.0.0.0.0*');
  if (home && key === 'sol') solar(s); else if (star.real) { const e = home && catalog().get(key); if (e) exo(s, e); } else random(s);
  const p = s.pair; if (p) { // o quadro do sistema: o que cabe na vista de chegada e onde ela aponta
    const AB = s.bodies.some((b) => b.h?.key === 'AB'), near = p.sep * (1 + p.e), wide = !AB && near > s.span * 14 && s.span > 0; s.frame ??= p.frame; s.center = wide ? (s.hosts[0].out || p.real && s.bodies.length ? [0, 0, 0] : p.d) : p.bary;
    if (!wide) s.span = Math.max(s.span, near * 0.75); s.radius = Math.max(s.radius, near * 1.35 * AU_LY, s.span * 3 * AU_LY);
  }
  s.alive = s.bodies.length > 0 || !!p; s.name ??= `Sistema ${p && !p.real ? starName(star).replace(/ A$/, '') : starName(star)}`; s.planets = s.bodies.filter((b) => b.kind === 'planet'); s.byId = new Map(s.bodies.map((b) => [b.id, b]));
  cache.set(star.id, s); if (cache.size > 700) for (const [k, v] of cache) if (!v.real) { cache.delete(k); break; }
  return s;
}
/** Corpo pelo identificador "estrela/caminho". `starFor` resolve a estrela. */
export function bodyById(id, starFor) { const star = starFor(id.slice(0, id.indexOf('/'))); return (star && systemOf(star).byId.get(id)) ?? null; }
/** Contagem para o letreiro e a ficha: { planet, dwarf, moon, asteroid, comet }. */
export const countOf = (s) => { const c = { planet: 0, dwarf: 0, moon: 0, asteroid: 0, comet: 0 }; for (const b of s.bodies) c[b.kind]++; return c; };
export { EXOPLANETS, slug };
