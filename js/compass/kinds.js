// O que a Bússola Cósmica sabe procurar: os tipos de objeto, os filtros de cada um, as ordens e o texto dos cartões.
// Sem Three.js nem DOM: a interface lê os rótulos, e a busca (`scan.js`), em outro processo, lê os testes.
import { big, bigOf, dist, money, num } from '../core/format.js';
import { describe } from '../universe/galaxy.js';
import { describeStar } from '../stellar/star.js';
import { pairOf } from '../stellar/binary.js';
import { countOf, systemOf } from '../planet/system.js';
import { describeBody } from '../planet/describe.js';
import { classTitle, isGas } from '../planet/physics.js';
import { describeNebula } from '../nebula/describe.js';
import { TYPES } from '../nebula/catalog.js';

/** Raios da busca entre os objetos gerados: anos-luz e, para galáxias e buracos negros supermassivos, milhões de anos-luz. */
export const RADII = { ly: [10, 50, 100, 250, 500, 1000], mly: [10, 25, 50, 100, 200] };
export const START_RADIUS = { ly: 100, mly: 25 };
export const reachIn = (scale, r) => (scale === 'mly' ? r * 1e6 : r);

const between = (f, a, b) => (o) => { const x = f(o); return x >= a && x < b; };
/** Faixas de um número: cada uma vai do limite anterior até o seu. */
const bands = (f, list, extra) => { let from = -Infinity; return list.map(([key, label, to = Infinity]) => { const o = { key, label, test: between(f, from, to), ...extra }; from = to; return o; }); };
const yes = (label, test, extra) => ({ key: 'yes', label, test, ...extra }), no = (label, test, extra) => ({ key: 'no', label, test: (o) => !test(o), ...extra });
const plural = (n, one, many) => `${num(n, 0)} ${n === 1 ? one : many}`;

// ---- Mundos ----
/** Vida de um corpo: 'none', 'microbe', 'sea' (complexa, só na água), 'land' (com plantas em terra firme) ou 'unknown'. */
export const lifeOf = (b) => (b.id.endsWith('*sol/terra') || b.bio === 2 ? 'land' : b.deep ? 'sea' : b.bio === 1 ? 'microbe' : b.cls === 'hycean' ? 'unknown' : 'none');
/** Ar de um corpo: 'gas' (é todo atmosfera), 'none', 'thin', 'mild' (parecido com o da Terra em pressão) ou 'dense'. */
export const airOf = (b) => (isGas(b.cls) ? 'gas' : !(b.P >= 1e-4) ? 'none' : b.P < 0.1 ? 'thin' : b.P <= 3 ? 'mild' : 'dense');
/** Uma pessoa respiraria sem traje: oxigênio, gás carbônico, pressão e calor dentro do que o corpo aguenta. */
export function breathable(b) { const part = (n) => (b.air?.find((x) => x[0] === n)?.[1] ?? 0) * b.P, o2 = part('Oxigênio'); return !isGas(b.cls) && o2 > 0.14 && o2 < 0.4 && part('Dióxido de carbono') < 0.02 && b.P < 3.5 && b.T > 255 && b.T < 318; }
const LIFE = { none: 'sem vida', microbe: 'vida microbiana', sea: 'vida complexa no oceano', land: 'vida complexa em terra firme', unknown: 'vida desconhecida' };
const SURFACE = { rock: ['mercurial', 'selena', 'hadean'], dry: ['desert', 'mars'], terra: ['terra'], ocean: ['ocean', 'hycean'], ice: ['snowball', 'ice', 'cracked', 'titan'], hot: ['lava', 'molten', 'volcanic'], steam: ['venus', 'steam'], metal: ['iron', 'carbon'], mini: ['subneptune'], nept: ['icegiant', 'neptunian'], jove: ['ammonia', 'water', 'clear', 'alkali', 'silicate', 'puffy'], odd: ['captured'] };
const surface = (key, label, o = {}) => ({ key, label, test: (b) => b.kind !== 'dwarf' && SURFACE[key].includes(b.cls), ...o });
const sea = (b) => lifeOf(b) !== 'none' && lifeOf(b) !== 'unknown';
const AIR = { key: 'air', label: 'Atmosfera', options: [{ key: 'yes', label: 'Com atmosfera', test: (b) => airOf(b) !== 'none' }, { key: 'none', label: 'Sem atmosfera', test: (b) => airOf(b) === 'none' }, { key: 'breath', label: 'Respirável', test: breathable }, { key: 'thin', label: 'Rarefeita', test: (b) => airOf(b) === 'thin' }, { key: 'mild', label: 'Pressão como a da Terra', test: (b) => airOf(b) === 'mild' }, { key: 'dense', label: 'Densa', test: (b) => airOf(b) === 'dense' }] };
const LIVING = { key: 'life', label: 'Vida', options: [{ key: 'yes', label: 'Com vida', test: sea }, { key: 'none', label: 'Sem vida', test: (b) => lifeOf(b) === 'none' }, { key: 'microbe', label: 'Microbiana', test: (b) => lifeOf(b) === 'microbe' }, { key: 'sea', label: 'Complexa, só no oceano', test: (b) => lifeOf(b) === 'sea' }, { key: 'land', label: 'Complexa, em terra firme', test: (b) => lifeOf(b) === 'land' }, { key: 'unknown', label: 'Desconhecida', test: (b) => lifeOf(b) === 'unknown' }] };
const HEAT = { key: 'heat', label: 'Temperatura', options: bands((b) => b.T - 273.15, [['frozen', 'Abaixo de −100 °C', -100], ['cold', '−100 a 0 °C', 0], ['mild', '0 a 50 °C', 50], ['hot', '50 a 400 °C', 400], ['fire', 'Acima de 400 °C']]) };
const wide = (b) => b.km * 2;
const worldNames = (b) => [[b.name, b.alias, b.code], `${classTitle(b)} ${b.system.name} ${b.parent ? `lua de ${b.parent.name}` : ''}`];
const celsius = (T) => `${num(T - 273.15, 0).replace('-', '−')} °C`, across = (b) => `${num(wide(b), wide(b) < 10 ? 1 : 0)} km`;
const worldCard = (b) => { const life = lifeOf(b); return [b.name, `${classTitle(b)}${b.parent ? ` de ${b.parent.name}` : ''}`, `${across(b)}, ${celsius(b.T)}${life !== 'none' ? `, ${LIFE[life]}` : ''}`]; };
const WORLD_SORTS = [['size', 'Maiores', (b) => -b.km], ['small', 'Menores', (b) => b.km], ['hot', 'Mais quentes', (b) => -b.T], ['cold', 'Mais frios', (b) => b.T]];

// ---- Estrelas ----
/** Tipo de uma estrela na lista da Bússola, a partir da fase da vida e da cor. */
export function sortOf({ kind, T }) {
  if (kind === 'ms') return T < 3900 ? 'red' : T < 5300 ? 'orange' : T < 6000 ? 'yellow' : T < 7300 ? 'cream' : 'hot';
  return { sub: 'sub', rgb: 'giant', clump: 'giant', hb: 'giant', agb: 'giant', bright: 'giant', carbon: 'carbon', cepheid: 'cepheid', bsg: 'super', ysg: 'super', rsg: 'super', lbv: 'wild', wr: 'wild', wd: 'wd', ns: 'ns', bh: 'bh' }[kind];
}
const PURE = { pure: true }, DEEP = { deep: true }; // `pure`: só olha o estado da estrela, e serve para descartar regiões inteiras; `deep`: precisa montar o sistema, a parte cara
const star = (key, label) => ({ key, label, test: (s) => sortOf(s.s) === key, ...PURE });
const has = (kind) => (s) => systemOf(s).bodies.some((b) => b.kind === kind);
const starCard = (s) => {
  const d = describeStar(s), sys = systemOf(s), c = countOf(sys), small = c.dwarf + c.asteroid, l = [c.planet && plural(c.planet, 'planeta', 'planetas'), c.moon && plural(c.moon, 'lua', 'luas'), c.comet && plural(c.comet, 'cometa', 'cometas'), small && plural(small, 'corpo menor', 'corpos menores')].filter(Boolean).slice(0, 3);
  return [d.name, `${d.title}${d.cls === d.title ? '' : ` ${d.cls}`}${d.pair ? ', dupla' : ''}`, l.length ? l.join(', ') : s.real ? 'Nenhum planeta conhecido' : 'Sem planetas'];
};

// ---- Buracos negros ----
const massOf = (o) => (o.central ? describe(o.g).bh.mass : o.s.m), spinOf = (o) => (o.central ? describe(o.g).bh.spin : o.s.spin), fedOf = (o) => (o.central ? describe(o.g).bh.active : !!o.s.acc);

const family = (key, label) => ({ key, label, test: (g) => g.family === key });
const by = (f) => (g) => f(describe(g));

/**
 * Cada tipo: { label, many, hint, scale, filters: [{ key, label, options: [{ key, label, test, pure?, deep? }], first? }], sorts: [[key, label, valor: menor vem antes]],
 *   names(o): [[nomes], outras palavras], card(o, ctx): [nome, linha, destaque] }
 */
export const KINDS = {
  galaxy: {
    label: 'Galáxia', many: 'galáxias', hint: 'Andrômeda, M87, TON 618…', scale: 'mly',
    filters: [
      { key: 'type', label: 'Tipo', options: [family('S', 'Espiral'), family('SB', 'Espiral barrada'), family('E', 'Elíptica'), family('S0', 'Lenticular'), family('Irr', 'Irregular'), family('R', 'Anelar')] },
      { key: 'size', label: 'Tamanho (anos-luz)', options: bands((g) => 2 * g.R, [['xs', 'Até 20 mil', 2e4], ['s', '20 a 50 mil', 5e4], ['m', '50 a 100 mil', 1e5], ['l', '100 a 200 mil', 2e5], ['xl', 'Mais de 200 mil']]) },
      { key: 'stars', label: 'Quantidade de estrelas', options: bands(by((d) => d.starCount), [['xs', 'Até 1 bilhão', 1e9], ['s', '1 a 10 bilhões', 1e10], ['m', '10 a 100 bilhões', 1e11], ['l', '100 bilhões a 1 trilhão', 1e12], ['xl', 'Mais de 1 trilhão']]) },
      { key: 'core', label: 'Núcleo', options: [{ key: 'jets', label: 'Ativo, com jatos', test: by((d) => d.bh.jets) }, { key: 'active', label: 'Ativo', test: by((d) => d.bh.active) }, { key: 'calm', label: 'Adormecido', test: by((d) => !d.bh.none && !d.bh.active) }, { key: 'none', label: 'Sem buraco negro', test: by((d) => d.bh.none) }] },
      { key: 'birth', label: 'Estrelas nascendo', options: [{ key: 'many', label: 'Muitas', test: by((d) => d.sfr >= 3) }, { key: 'some', label: 'Algumas', test: by((d) => d.sfr >= 0.1 && d.sfr < 3) }, { key: 'few', label: 'Quase nenhuma', test: by((d) => d.sfr < 0.1) }] },
      { key: 'price', label: 'Compra', options: [{ key: 'fit', label: 'Cabem no caixa', test: (g, q) => describe(g).price <= q.balance && !q.owned.includes(g.id) }, { key: 'free', label: 'Ainda não são suas', test: (g, q) => !q.owned.includes(g.id) }, { key: 'mine', label: 'Já são suas', test: (g, q) => q.owned.includes(g.id) }] },
    ],
    sorts: [['size', 'Maior diâmetro', (g) => -g.R], ['stars', 'Mais estrelas', by((d) => -d.starCount)], ['hole', 'Maior buraco negro', by((d) => (d.bh.none ? 0 : -d.bh.mass))], ['cheap', 'Mais baratas', by((d) => d.price)], ['rich', 'Mais valiosas', by((d) => -d.price)]],
    names: (g) => { const d = describe(g); return [[d.name, d.code, d.alias], `${d.family} ${d.hubble} ${d.con ?? ''}`]; },
    card: (g, q) => { const d = describe(g); return [d.name, `${d.family}, ${bigOf(d.starCount, 'estrelas')}`, `${money(d.price)}${q.owned.includes(g.id) ? ' (sua)' : ''}`]; },
  },
  star: {
    label: 'Estrela', many: 'estrelas', hint: 'Sirius, HD 48915, código ou número', scale: 'ly',
    filters: [
      { key: 'type', label: 'Tipo', options: [star('red', 'Anã vermelha'), star('orange', 'Anã laranja'), star('yellow', 'Anã amarela, como o Sol'), star('cream', 'Anã branco-amarelada'), star('hot', 'Branca ou azul'), star('sub', 'Subgigante'), star('giant', 'Gigante'), star('super', 'Supergigante'), star('cepheid', 'Cefeida'), star('carbon', 'Estrela de carbono'), star('wild', 'Wolf-Rayet ou azul luminosa'), star('wd', 'Anã branca'), star('ns', 'Nêutrons, pulsar ou magnetar')] },
      { key: 'size', label: 'Tamanho (raios do Sol)', options: bands((s) => s.s.R, [['xxs', 'Até 0,1', 0.1], ['xs', '0,1 a 0,5', 0.5], ['s', '0,5 a 1,5', 1.5], ['m', '1,5 a 10', 10], ['l', '10 a 100', 100], ['xl', 'Mais de 100']], PURE) },
      { key: 'age', label: 'Idade (anos)', options: bands((s) => s.age, [['baby', 'Até 100 milhões', 0.1], ['young', '100 milhões a 1 bilhão', 1], ['adult', '1 a 5 bilhões', 5], ['old', '5 a 10 bilhões', 10], ['ancient', 'Mais de 10 bilhões']], PURE) },
      { key: 'pair', label: 'Companhia', options: [yes('Estrela dupla (binária)', (s) => !!pairOf(s)), no('Solitária', (s) => !!pairOf(s))] },
      { key: 'planets', label: 'Planetas', options: [yes('Com planetas', has('planet'), DEEP), no('Sem planetas', has('planet'), DEEP), { key: 'many', label: '5 ou mais', test: (s) => systemOf(s).planets.length > 4, ...DEEP }, { key: 'life', label: 'Com vida em algum mundo', test: (s) => systemOf(s).bodies.some(sea), ...DEEP }] },
      { key: 'moons', label: 'Luas', options: [yes('Com luas', has('moon'), DEEP), no('Sem luas', has('moon'), DEEP)] },
      { key: 'comets', label: 'Cometas', options: [yes('Com cometas', has('comet'), DEEP), no('Sem cometas', has('comet'), DEEP)] },
    ],
    sorts: [['size', 'Maior raio', (s) => -s.s.R], ['mass', 'Maior massa', (s) => -s.s.m], ['light', 'Mais luminosas', (s) => -s.s.L], ['hot', 'Mais quentes', (s) => -s.s.T], ['old', 'Mais antigas', (s) => -s.age]],
    names: (s) => { const d = describeStar(s); return [[d.name, s.alias], `${d.title} ${d.cls} ${d.stage} ${s.con ?? ''} ${s.uf ?? ''}`]; }, card: starCard,
  },
  planet: {
    label: 'Planeta', many: 'planetas', hint: 'Saturno, TRAPPIST-1 e, Vênus…', scale: 'ly', bodies: ['planet', 'dwarf'],
    filters: [
      { key: 'type', label: 'Tipo', options: [surface('terra', 'Com oceanos, tipo Terra'), surface('ocean', 'Oceânico'), surface('dry', 'Desértico'), surface('ice', 'Gelado'), surface('rock', 'Rochoso sem ar'), surface('hot', 'De lava'), surface('steam', 'Estufa'), surface('metal', 'Ferroso ou de carbono'), surface('mini', 'Mini-Netuno'), surface('nept', 'Gigante de gelo'), surface('jove', 'Gigante gasoso'), { key: 'dwarf', label: 'Planeta anão', test: (b) => b.kind === 'dwarf' }] },
      { key: 'size', label: 'Tamanho (Terra = 1)', options: bands((b) => b.r, [['xs', 'Até 0,5', 0.5], ['s', '0,5 a 0,8', 0.8], ['m', '0,8 a 1,25', 1.25], ['l', '1,25 a 2', 2], ['xl', '2 a 6', 6], ['xxl', 'Mais de 6']]) },
      AIR, LIVING, HEAT,
      { key: 'zone', label: 'Distância da estrela', options: [{ key: 'mild', label: 'Na zona habitável', test: (b) => !!describeBody(b).place?.startsWith('Na ') }, { key: 'hot', label: 'Perto demais', test: (b) => !!describeBody(b).place?.startsWith('Perto') }, { key: 'cold', label: 'Longe demais', test: (b) => !!describeBody(b).place?.startsWith('Longe') }] },
      { key: 'moons', label: 'Luas', options: [yes('Com luas', (b) => b.moons.length > 0), no('Sem luas', (b) => b.moons.length > 0)] },
      { key: 'rings', label: 'Anéis', options: [yes('Com anéis', (b) => !!b.rings), no('Sem anéis', (b) => !!b.rings)] },
    ],
    sorts: [...WORLD_SORTS, ['like', 'Mais parecidos com a Terra', (b) => -(describeBody(b).esi ?? -1)]], names: worldNames, card: worldCard,
  },
  moon: {
    label: 'Lua', many: 'luas', hint: 'Titã, Europa, Caronte…', scale: 'ly', bodies: ['moon'],
    filters: [
      { key: 'type', label: 'Tipo', options: [surface('terra', 'Com oceanos, tipo Terra'), surface('ocean', 'Oceânica'), surface('dry', 'Desértica'), surface('ice', 'Gelada'), surface('rock', 'Rochosa sem ar'), surface('hot', 'Vulcânica ou de lava'), surface('steam', 'Estufa'), surface('odd', 'Irregular, capturada')] },
      { key: 'size', label: 'Tamanho (diâmetro)', options: bands(wide, [['xs', 'Até 100 km', 100], ['s', '100 a 1.000 km', 1000], ['m', '1.000 a 3.500 km', 3500], ['l', '3.500 a 7.000 km', 7000], ['xl', 'Mais de 7.000 km']]) },
      AIR, LIVING, HEAT,
      { key: 'host', label: 'Planeta dela', options: [{ key: 'gas', label: 'Gigante', test: (b) => !!b.parent.gas }, { key: 'rock', label: 'Sólido', test: (b) => !b.parent.gas }] },
    ],
    sorts: WORLD_SORTS, names: worldNames, card: worldCard,
  },
  comet: {
    label: 'Cometa', many: 'cometas e asteroides', hint: 'Halley, Hale-Bopp, Bennu…', scale: 'ly', bodies: ['comet', 'asteroid'],
    filters: [
      { key: 'type', label: 'Tipo', first: 'comet', any: 'Cometas e asteroides', options: [{ key: 'comet', label: 'Cometa', test: (b) => b.kind === 'comet' }, { key: 'asteroid', label: 'Asteroide', test: (b) => b.kind === 'asteroid' }] },
      { key: 'size', label: 'Tamanho (diâmetro)', options: bands(wide, [['xs', 'Até 2 km', 2], ['s', '2 a 10 km', 10], ['m', '10 a 50 km', 50], ['l', 'Mais de 50 km']]) },
      { key: 'year', label: 'Volta na estrela', options: bands((b) => b.orbit.days / 365.25, [['short', 'Até 20 anos', 20], ['mid', '20 a 200 anos', 200], ['long', 'Mais de 200 anos']]) },
      { key: 'orbit', label: 'Órbita', options: bands((b) => b.orbit.e, [['round', 'Quase circular', 0.3], ['oval', 'Alongada', 0.75], ['extreme', 'Muito alongada']]) },
      { key: 'shape', label: 'Formato', options: [yes('Dois lóbulos', (b) => b.shape?.bilobe > 0), no('Um corpo só', (b) => b.shape?.bilobe > 0)] },
    ],
    sorts: [...WORLD_SORTS.slice(0, 2), ['quick', 'Volta mais curta', (b) => b.orbit.days]], names: worldNames,
    card: (b) => { const y = b.orbit.days / 365.25; return [b.name, `${classTitle(b)}, ${b.system.name}`, `${across(b)}, volta de ${y < 1.5 ? plural(Math.round(b.orbit.days), 'dia', 'dias') : `${y < 100 ? num(y, 1) : big(y)} anos`}`]; },
  },
  hole: {
    label: 'Buraco negro', many: 'buracos negros', hint: 'Sagittarius A*, Cygnus X-1…', scale: 'ly',
    filters: [
      { key: 'type', label: 'Tipo', options: [{ key: 'stellar', label: 'Estelar', test: (o) => !o.central }, { key: 'super', label: 'Supermassivo', test: (o) => !!o.central }] },
      { key: 'mass', label: 'Massa (sóis)', options: bands(massOf, [['xs', 'Até 10', 10], ['s', '10 a 20', 20], ['m', '20 a 100', 100], ['l', '100 a 1 milhão', 1e6], ['xl', '1 a 100 milhões', 1e8], ['xxl', '100 milhões a 1 bilhão', 1e9], ['max', 'Mais de 1 bilhão']]) },
      { key: 'fed', label: 'Atividade', options: [yes('Com disco de gás', fedOf), no('Adormecido', fedOf), { key: 'jets', label: 'Com jatos', test: (o) => !!o.central && describe(o.g).bh.jets }] },
      { key: 'spin', label: 'Giro', options: bands(spinOf, [['slow', 'Lento', 0.3], ['mid', 'Médio', 0.7], ['fast', 'Rápido']]) },
      { key: 'pair', label: 'Companhia', options: [yes('Com estrela em volta', (o) => !o.central && !!pairOf(o)), no('Solitário', (o) => !o.central && !!pairOf(o))] },
    ],
    sorts: [['mass', 'Maior massa', (o) => -massOf(o)], ['light', 'Menor massa', massOf], ['spin', 'Giro mais rápido', (o) => -spinOf(o)]],
    names: (o) => { if (o.central) { const d = describe(o.g); return [[d.bh.name, d.name, d.code, d.alias], 'supermassivo central']; } const d = describeStar(o); return [[d.name, o.alias], `estelar ${d.cls} ${o.con ?? ''}`]; },
    card: (o) => { if (o.central) { const d = describe(o.g); return [o.name, `Supermassivo, galáxia ${d.name}`, `${bigOf(d.bh.mass, 'sóis')}${d.bh.jets ? ', com jatos' : d.bh.active ? ', ativo' : ''}`]; } const d = describeStar(o); return [d.name, d.cls, `${num(d.mass, 1)} sóis${pairOf(o) ? ', com companheira' : ''}`]; },
  },
  nebula: {
    label: 'Nebulosa', many: 'nebulosas', hint: 'Órion, M57, Caranguejo…', scale: 'all', // são poucas milhares por galáxia, e todas cabem na memória: a busca vale para a galáxia inteira
    filters: [
      { key: 'type', label: 'Tipo', options: Object.entries(TYPES).map(([key, v]) => ({ key, label: v.kind, test: (n) => n.type === key })) },
      { key: 'size', label: 'Tamanho (anos-luz)', options: bands((n) => describeNebula(n).diameter, [['xs', 'Até 5', 5], ['s', '5 a 50', 50], ['m', '50 a 200', 200], ['l', 'Mais de 200']]) },
      { key: 'age', label: 'Idade (anos)', options: bands((n) => describeNebula(n).age, [['new', 'Até mil', 1e3], ['young', 'Mil a 100 mil', 1e5], ['old', 'Mais de 100 mil']]) },
    ],
    sorts: [['size', 'Maiores', (n) => -describeNebula(n).diameter], ['young', 'Mais jovens', (n) => describeNebula(n).age]],
    names: (n) => { const d = describeNebula(n); return [[d.name, d.code, d.alias], `${d.kind} ${d.con} ${d.sn ? `supernova ${d.sn}` : ''}`]; },
    card: (n) => { const d = describeNebula(n); return [d.name, `${d.kind}${d.sn ? `, tipo ${d.sn}` : ''}`, `${dist(d.diameter)} de diâmetro`]; },
  },
};

/** "1 cometa", "12 cometas", "12 cometas e asteroides", conforme o filtro de tipo. */
export function noun(type, n, picks = {}) {
  if (type === 'comet' && picks.type) return picks.type === 'comet' ? (n === 1 ? 'cometa' : 'cometas') : n === 1 ? 'asteroide' : 'asteroides';
  return n !== 1 ? KINDS[type].many : type === 'comet' ? 'cometa ou asteroide' : KINDS[type].label.toLowerCase();
}
/** Escala do raio para uma consulta: buracos negros só supermassivos ficam no centro das galáxias, então a busca entre eles usa a das galáxias. */
export const scaleOf = (type, picks = {}) => (type === 'hole' && picks.type === 'super' ? 'mly' : KINDS[type].scale);
/** As opções escolhidas, das baratas para as caras. @param picks { filtro: opção } */
export const chosen = (type, picks = {}) => KINDS[type].filters.map((f) => f.options.find((o) => o.key === picks[f.key])).filter(Boolean).sort((a, b) => !!a.deep - !!b.deep);

// ---- Texto ----
export const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[−–]/g, '-').trim();
/** Quanto o objeto combina com o texto: 0 é o próprio nome, 1 começa por ele, 2 tem uma palavra que começa, 3 só contém. Infinito: não combina. */
export function rank(type, o, q) {
  const [names, more] = KINDS[type].names(o); let best = Infinity;
  names.forEach((x, i) => { if (x) for (const part of [x, ...x.split(',')]) { const n = fold(part); if (!n) continue; const r = n === q ? 0 : n.startsWith(q) ? 1 : ` ${n}`.includes(` ${q}`) ? 2 : n.includes(q) ? 3 : 9; if (r < 9) best = Math.min(best, r + (i && r ? 0.2 : i ? 0.05 : 0)); } });
  return best < 9 ? best : fold(more).includes(q) ? 4 : Infinity;
}
