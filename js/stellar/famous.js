// Transforma o catálogo e a curadoria em estrelas do jogo, na posição real, completando com o modelo o que não foi medido.
import { hash, makeRng } from '../core/rng.js';
import { STAR_CATALOG } from '../data/stars-catalog.js';
import { OVERRIDES, SPECIALS, HOME } from '../data/stars-famous.js';
import { EXOPLANETS } from '../data/exoplanets.js';
import { HOLES, PAIRS } from '../data/binaries.js';
import { fed, feeding, join, RS_RSUN } from './binary.js';
import { MILKY_WAY, atlasById, CON } from '../universe/atlas.js';
import { EARTH, offset, relative, len } from '../universe/position.js';
import { sky } from '../universe/sky.js';
import { describe } from '../universe/galaxy.js';
import { bolometric, evolve, lifeMS, lifePost, radiusOf, teff, visible, starColor, zamsL, M_MAX, M_MIN } from './evolution.js';

export const STAR_GROUPS = {
  sun: 'Vizinhança do Sol, até 20 anos-luz', bright: 'As mais brilhantes do céu', named: 'Estrelas com nome próprio', giant: 'Gigantes e hipergigantes', hot: 'Massivas e escaldantes',
  hole: 'Buracos negros estelares', dead: 'Restos estelares: anãs brancas, pulsares e magnetares', odd: 'Singulares e históricas', host: 'Com planetas conhecidos', core: 'Ao redor de Sagittarius A*', extra: 'Em outras galáxias',
};
const CLASS_T = { O: [52000, 31500], B: [31000, 10200], A: [9900, 7450], F: [7300, 6000], G: [5930, 5350], K: [5270, 3950], M: [3850, 2350], C: [3300, 2400], S: [3400, 2700], L: [2300, 1500] };
const AU = 1 / 63241.1;
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
/** Massa na sequência principal para uma luminosidade. */
function massOf(L) { let a = Math.log10(M_MIN), b = Math.log10(M_MAX); for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (zamsL(10 ** m) * 1.45 < L) a = m; else b = m; } return 10 ** a; }

function spectral(sp = '', bv, far) {
  const m = /([OBAFGKMCSL])(\d(?:\.\d)?)?/.exec(sp.replace(/^(sd|d|g|esd|k-)/, '')), dead = /^D/.test(sp), lum = /I/.test(sp) && !/III|IV|II/.test(sp) ? 'I' : /III|^g/.test(sp) ? 'III' : /II/.test(sp) ? 'II' : /IV/.test(sp) ? 'IV' : 'V';
  let T = m ? CLASS_T[m[1]][0] + (CLASS_T[m[1]][1] - CLASS_T[m[1]][0]) * (+(m[2] ?? 5)) / 9.5 : null;
  if (m && /[GK]/.test(m[1]) && /I/.test(lum) && lum !== 'IV') T *= 0.93;
  if ((!T || (/[FGK]/.test(m[1]) && !far)) && bv != null && bv > -0.2) T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  if (dead) T = 50400 / Math.max(2, +(/\d+(\.\d)?/.exec(sp)?.[0] ?? 5));
  return { T, lum: dead ? 'D' : lum, letter: m?.[1] };
}

function make(o, gal, pos, slugId) {
  const est = new Set(o.est ?? []), rng = makeRng(hash(...[...slugId].map((c) => c.charCodeAt(0)), 0x57a1)), miss = (k, v) => { if (o[k] == null) { est.add(k); return v(); } return o[k]; };
  const c = spectral(o.sp, o.bv, o.ly > 600); let { M: mass, R, T, L, kind } = o;
  if (kind === 'bh') { R = mass * RS_RSUN; T = 2.73; L = 1e-12; if (o.spin == null) est.add('spin'); }
  if (o.km) R = o.km / 695700;
  if (T == null) { if (R && L) T = teff(L, R); else { est.add('T'); T = c.T ?? 3100; } }
  if (kind === 'ns') { L ??= R * R * (T / 5772) ** 4; est.add('L'); }
  if (L == null) { if (R) L = R * R * (T / 5772) ** 4; else if (o.Mv != null) L = 10 ** (0.4 * (4.74 - o.Mv - bolometric(T))); else L = zamsL(mass ?? 1) * 1.45; est.add('L'); }
  if (R == null) { est.add('R'); R = radiusOf(L, T); }
  kind ??= /^W/.test(o.sp ?? '') ? 'wr' : c.letter === 'C' ? 'carbon' : c.lum === 'D' ? 'wd' : c.lum === 'I' ? (T > 7500 ? 'bsg' : T > 4400 ? 'ysg' : 'rsg') : c.lum === 'III' || c.lum === 'II' ? (T > 5600 ? 'bright' : L > 1500 && T < 3700 ? 'agb' : T < 4350 ? 'rgb' : 'clump') : c.lum === 'IV' ? 'sub' : 'ms';
  if (kind === 'ms' && T < 7000 && R > 4.5) kind = T < 4350 ? 'rgb' : 'clump'; // sem classe de luminosidade no catálogo, mas grande demais para uma anã
  if (kind === 'ms' && T >= 7000 && R > 12) kind = L > 5000 ? 'bsg' : 'bright';
  if (kind === 'ms' && est.has('R') && est.has('L') && o.Mv != null && (T < 4000 || R < 0.5)) { // anãs vermelhas: o modelo é mais confiável que a cor do catálogo
    let a = Math.log10(M_MIN), b = 0; const V = 10 ** (0.4 * (4.83 - o.Mv)); for (let i = 0; i < 30; i++) { const m = (a + b) / 2, e = evolve(10 ** m, 4); if (visible(e.L, e.T) < V) a = m; else b = m; }
    mass ??= 10 ** a; ({ L, R, T } = evolve(mass, 4)); est.add('M'); est.add('T');
  }
  const big = kind !== 'ms' && kind !== 'sub';
  mass ??= miss('M', () => (kind === 'wd' ? 0.6 : /sg|lbv|cepheid|bright/.test(kind) || L > 5000 ? massOf(L / 2) : big ? Math.max(1, Math.min(5, 1.15 * (L / 50) ** 0.27)) : massOf(L)));
  const M0 = kind === 'wd' ? Math.max(1, (mass - 0.394) / 0.109) : kind === 'ns' ? 14 : kind === 'bh' ? 25 + mass : kind === 'wr' ? Math.max(40, mass) : mass;
  const age = miss('age', () => (kind === 'bh' ? 3 : kind === 'wd' ? lifeMS(M0) * 1.1 + 1 : big ? Math.min(13, lifeMS(M0) + lifePost(M0) * 0.6) : Math.min(kind === 'sub' ? 12 : 9, lifeMS(M0) * rng.range(0.25, 0.75))));
  const feh = miss('feh', () => rng.gauss() * 0.12), s = { kind, m: mass, L, R, T, period: o.period, magnetar: !!o.magnetar, ...(kind === 'bh' ? { spin: o.spin ?? rng.range(0.1, 0.8), acc: 0 } : {}) }, rel = relative(pos, gal.pos);
  return { star: true, real: true, pair: null, late: !!o.late, id: `${gal.id}*${slugId}`, g: gal, seed: hash(...[...slugId].map((ch) => ch.charCodeAt(0))), pos, rel, M0, age, feh, s, est, name: o.name, alias: o.alias ?? '', con: CON[o.con] ?? '', sp: o.sp, note: o.note, uf: o.uf, km: o.km, exotic: o.exotic,
    ly: len(relative(pos, EARTH)), mag: o.m, group: o.g, Mv: o.m != null ? o.m - 5 * Math.log10(o.ly / 32.6156) : null,
    look: [...starColor(T, kind), o.m != null ? 10 ** (0.4 * (4.83 - o.m)) * (o.ly / 32.6156) ** 2 : kind === 'bh' ? 0 : Math.max(visible(L, T), kind === 'ns' ? 1e-3 : 0), R] }; // com magnitude medida, o brilho no céu é o observado
}

const lists = new Map();
function build() {
  const all = [], seen = [], add = (o, gal, pos, id) => {
    for (const p of seen) if (len(relative(p, pos)) < 2e-6) { const a = hash(id.length, id.charCodeAt(0)) % 628 / 100; pos = offset(pos, [Math.cos(a) * 14 * AU, Math.sin(a) * 14 * AU, 5 * AU]); break; } // pares que o catálogo põe no mesmo ponto
    seen.push(pos); all.push(make(o, gal, pos, id));
  };
  const at = (ra, dec, ly) => offset(EARTH, sky(ra, dec).u.map((x) => x * ly));
  for (const o of [...SPECIALS, ...HOLES]) {
    if (o.near) continue;
    const gal = o.gal ? atlasById(o.gal) : MILKY_WAY, ly = o.ly ?? len(relative(gal.pos, EARTH));
    add({ ...o, ly }, gal, ly ? at(o.ra, o.dec, ly) : EARTH, o.id);
  }
  for (const r of STAR_CATALOG) {
    const f = OVERRIDES[r.n] ?? {}, ly = f.ly ?? r.ly, Mv = r.m - 5 * Math.log10(ly / 32.6156);
    add({ name: r.n, alias: r.a, con: r.c, sp: r.sp, bv: r.bv, Mv, m: r.m, uf: r.uf, g: ly <= 20 ? 'sun' : r.m < 2.6 ? 'bright' : 'named', ...f, ...(f.name ? { alias: `${r.n}, ${r.a}` } : {}), ly }, MILKY_WAY, at(r.ra, r.dec, ly), slug(r.n));
  }
  for (const o of SPECIALS) {
    if (!o.near) continue;
    const [who, au] = o.near, base = who === 'core' ? MILKY_WAY.pos : all.find((s) => s.id.endsWith('*' + who)).pos, r = makeRng(hash(...[...o.id].map((c) => c.charCodeAt(0)))), v = [r.gauss(), r.gauss(), r.gauss()], l = len(v) || 1;
    add({ ...o, ly: 1000 }, MILKY_WAY, offset(base, v.map((x) => x / l * au * AU)), o.id);
  }
  for (const o of EXOPLANETS) { // estrelas que só estão aqui por causa dos seus planetas
    if (o.s) continue; const blank = !o.sp && !o.T && o.M ? evolve(o.M, Math.min(o.age ?? 4, lifeMS(o.M) * 0.8)) : null, dead = /^PSR/.test(o.n);
    add({ name: o.n, alias: o.al, g: 'host', late: true, sp: dead ? undefined : o.sp?.split(/[+\s]/)[0], kind: dead ? 'ns' : undefined, period: dead ? 0.0058 : undefined, M: o.M, R: o.R ?? blank?.R, T: o.T ?? blank?.T, age: o.age, feh: o.feh, m: o.m, ly: o.ly, est: blank ? ['T', 'R'] : [] }, MILKY_WAY, at(o.ra, o.dec, o.ly), slug(o.n));
  }
  for (const { a: who, to, b: rec, ...o } of PAIRS) { // estrelas duplas: a companheira que já está no banco vai para o lugar certo da órbita
    const a = all.find((s) => s.id.endsWith('*' + who)), b = to ? all.find((s) => s.id.endsWith('*' + to)) : make({ age: a.s.kind === 'bh' ? undefined : a.age, feh: a.feh, ...rec, ly: a.ly }, a.g, a.pos, who); if (!to) { b.id = `${a.id}:b`; b.seed = hash(a.seed, 0xb); b.con = a.con; b.group ??= a.group; }
    const hole = [a, b].find((s) => s.s.kind === 'bh'), donor = hole === a ? b : a; if (hole) { if (hole.age > donor.age * 0.98 || hole.est.has('age')) hole.age = donor.age * 0.98; hole.M0 = Math.max(hole.M0, 25); hole.s = fed(hole.s, feeding(hole.s, donor.s, o.sep, o.e)); if (hole === a) hole.look = [...donor.look.slice(0, 4), hole.s.R]; }
    Object.assign(join(a, b, { ...o, real: true }), { ab: !!o.ab });
  }
  for (const s of all) { if (!lists.has(s.g.id)) lists.set(s.g.id, []); lists.get(s.g.id).push(s); }
  for (const list of lists.values()) { list.sort((a, b) => a.late - b.late || a.ly - b.ly); const first = list.findIndex((s) => s.late), total = describe(list[0].g).starCount;
    list.forEach((s, i) => { s.number = s.late ? total - list.length + i + 1 : i + 1; s.fixed = first < 0 ? list.length : first; }); }
}
/** Estrelas reais de uma galáxia, da mais próxima da Terra para a mais distante. Elas ocupam os primeiros números do censo. */
export function realStars(g) { if (!lists.size) build(); return lists.get(g.id) ?? []; }
export function starCompass() { realStars(MILKY_WAY); const order = Object.keys(STAR_GROUPS); return [...lists.values()].flat().flatMap((s) => (s.pair?.a === s && s.pair.b.id.endsWith(':b') ? [s, s.pair.b] : [s])).sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.ly - b.ly); }
export { HOME };
