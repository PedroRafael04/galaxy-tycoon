// Bússola Cósmica: o que a busca promete (ordem, raio, completude, filtros) e os cometas dos sistemas gerados.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { galaxyById, generateCell } from '../js/universe/cells.js';
import { coreById, isCore } from '../js/universe/core.js';
import { describe } from '../js/universe/galaxy.js';
import { EARTH, len, offset, relative } from '../js/universe/position.js';
import { turn } from '../js/universe/sky.js';
import { Census, censusOf, starById } from '../js/stellar/census.js';
import { describeStar } from '../js/stellar/star.js';
import { pairOf } from '../js/stellar/binary.js';
import { bodyById, nameWith, systemOf } from '../js/planet/system.js';
import { nebulaById } from '../js/nebula/catalog.js';
import { KINDS, RADII, airOf, breathable, lifeOf, noun, scaleOf, sortOf } from '../js/compass/kinds.js';
import { Heap, PAGE, Search, bound, galaxiesNear, nearby, realOf } from '../js/compass/scan.js';
import { contradictions } from './coherence.js';

nameWith((s) => describeStar(s).name); const star$ = (id) => starById(id, galaxyById);
const byId = (id) => (isCore(id) ? coreById(id, galaxyById) : id.includes('/') ? bodyById(id, star$) : id.includes('~') ? nebulaById(id, galaxyById) : id.includes('*') ? star$(id) : galaxyById(id));
/** Um ponto no disco de uma galáxia gerada, a 40% do raio. */
const spot = (id, x = 0.4, y = 0) => { const g = galaxyById(id); return { host: id, pos: offset(g.pos, turn(g.quat, [x * g.R, y * g.R, 0])) }; };
const DISC = spot('0.2.1.0.0'), SUN = { host: '0.0.0.0.0', pos: EARTH }, FAR = generateCell(5, 5, 0, 0).find((g) => g.family !== 'E') ?? generateCell(5, 5, 0, 0)[0];
/** Roda até terminar ou parar para perguntar. O limite de tempo sai, para o teste não depender da velocidade do computador. */
const ask = (q, all = false) => { const s = new Search({ radius: 100, ...DISC, ...q }); s.patience = Infinity; for (;;) { while (!s.advance(1e4)); if (!all || s.state === 'done') return s; s.more(); } };
const near = (s) => s.report().local;

test('a fila de prioridade devolve em ordem', () => { const h = new Heap(), l = Array.from({ length: 500 }, (_, i) => (i * 7919) % 503); l.forEach((x) => h.push(x, x)); assert.deepEqual(l.map(() => h.pop()), [...l].sort((a, b) => a - b)); assert.equal(h.top, Infinity); });

test('as estrelas saem da mais perto à mais longe, sem pular nenhuma dentro do raio', () => {
  for (const at of [DISC, SUN, spot('@m31', 0.3, 0.2)]) {
    const g = galaxyById(at.host), c = new Census(g), eye = relative(at.pos, g.pos); c.prepare(); const brute = c.nearest(eye, 400).filter((s) => !s.real), d = (s) => Math.hypot(...s.rel.map((x, i) => x - eye[i])), radius = d(brute.at(-1)) * 0.999;
    const own = new Census(g), seen = []; own.prepare(); let last = 0; for (const e of nearby(own, eye, radius, { trees: own.trees })) { assert.ok(e.d >= last - 1e-6, `${e.d} depois de ${last}`); last = e.d; if (e.star) seen.push(e.star.id); }
    assert.ok(seen.length > 300, String(seen.length)); assert.equal(new Set(seen).size, seen.length); const has = new Set(seen), inside = brute.filter((s) => d(s) <= radius); assert.ok(inside.length > 300); for (const s of inside) assert.ok(has.has(s.id), `${at.host}: faltou ${s.id} a ${d(s)} de ${radius}`);
  }
});
test('descartar regiões pelo brilho não perde nenhuma estrela que o filtro pede', () => {
  const at = { type: 'star', radius: 60, sort: 'size', ...spot('0.2.1.0.0', 0.05) }, open = (q) => { const s = new Search(q); s.patience = s.cap = Infinity; while (!s.advance(1e4)); return s; }, every = open(at).local.map((e) => e.o); assert.ok(every.length > 4000, String(every.length)); // sem filtro, nada é descartado
  let giants = 0; for (const picks of [{ type: 'giant' }, { type: 'hot' }, { type: 'super' }, { type: 'cepheid' }, { size: 'l' }, { type: 'sub', age: 'old' }, { type: 'yellow', size: 's' }]) {
    const tests = KINDS.star.filters.flatMap((f) => f.options.filter((o) => o.key === picks[f.key])), want = every.filter((s) => tests.every((t) => t.test(s))).map((s) => s.id).sort(); assert.deepEqual(open({ ...at, picks }).local.map((e) => e.o.id).sort(), want, JSON.stringify(picks)); if (picks.type === 'giant') giants = want.length;
  }
  assert.ok(giants > 10, String(giants));
});
test('o piso de brilho vale para toda a população, nova e velha', () => {
  const c = censusOf(galaxyById('0.2.1.0.0')); c.prepare(); const old = c.trees.find((t) => t.key === 'old'), b = bound(old.pop, old.feh, (s) => sortOf(s.s) === 'giant'); assert.ok(b.last > 0 && b.last < 0.2, String(b.last)); assert.equal(bound(old.pop, old.feh, () => true).last, 1); assert.equal(bound(old.pop, old.feh, () => false).last, -1);
});

test('todo resultado respeita o filtro e o raio, e o identificador leva ao mesmo objeto', () => {
  const runs = [['star', { type: 'red', comets: 'yes' }], ['star', { pair: 'yes', planets: 'many' }], ['star', { planets: 'no', moons: 'no', comets: 'no' }], ['star', { type: 'wd' }], ['planet', { type: 'terra', life: 'land' }], ['planet', { air: 'breath' }], ['planet', { size: 'xxl', rings: 'yes' }], ['planet', { type: 'dwarf' }], ['planet', { life: 'microbe', zone: 'mild' }],
    ['moon', { air: 'yes' }], ['moon', { type: 'odd', host: 'gas' }], ['comet', { type: 'comet', shape: 'yes' }], ['comet', { type: 'asteroid', size: 'l' }], ['hole', { type: 'stellar', spin: 'fast' }], ['hole', { pair: 'yes' }], ['nebula', { type: 'pn', size: 'xs' }]];
  for (const [type, picks] of runs) {
    const radius = type === 'hole' ? 1000 : 250, s = ask({ type, picks, radius }), list = near(s), tests = KINDS[type].filters.flatMap((f) => f.options.filter((o) => o.key === picks[f.key])); assert.equal(tests.length, Object.keys(picks).length); assert.ok(list.length, `${type} ${JSON.stringify(picks)} sem resultado`); let last = 0;
    for (const c of list) { const o = byId(c.id); assert.ok(o, c.id); assert.equal(o.id, c.id); for (const t of tests) assert.ok(t.test(o, s.q), `${c.id} ${t.key}`); assert.ok(Math.abs(len(relative(o.pos, DISC.pos)) - c.d) < 1e-3 * Math.max(1, c.d), c.id); if (type !== 'nebula') assert.ok(c.d <= radius + 0.5, `${c.d}`); if (type !== 'hole') { assert.ok(c.d >= last - 0.2); last = c.d; } for (const x of [c.name, c.line, c.mark]) assert.ok(x && !/undefined|NaN|null/.test(x), `${c.id}: ${x}`); }
  }
});
test('cada opção de filtro funciona em todo o banco real, e as faixas não deixam buraco', () => {
  const q = { owned: [], balance: 1e43 }; for (const [type, k] of Object.entries(KINDS)) {
    const list = realOf(type); assert.ok(list.length > 5, type); for (const o of list) for (const x of k.card(o, q)) assert.ok(x && !/undefined|NaN|null/.test(x), `${o.id}: ${x}`);
    for (const f of k.filters) { for (const o of f.options) assert.ok(list.filter((x) => o.test(x, q)).length <= list.length); if (['size', 'stars', 'heat', 'year', 'mass', 'orbit', 'spin'].includes(f.key)) for (const x of list) assert.equal(f.options.filter((o) => o.test(x, q)).length, 1, `${type} ${f.key} ${x.id}`); assert.equal(new Set(f.options.map((o) => o.key)).size, f.options.length); }
    for (const [key, label, by] of k.sorts) { assert.ok(label); for (const o of list) assert.ok(!Number.isNaN(by(o)), `${type} ${key} ${o.id}`); }
  }
  const earth = byId('0.0.0.0.0*sol/terra'), mars = byId('0.0.0.0.0*sol/marte'); assert.equal(lifeOf(earth), 'land'); assert.equal(airOf(earth), 'mild'); assert.ok(breathable(earth)); assert.equal(airOf(mars), 'thin'); assert.ok(!breathable(mars)); assert.equal(lifeOf(mars), 'none');
  assert.equal(noun('comet', 1, { type: 'comet' }), 'cometa'); assert.equal(noun('hole', 2), 'buracos negros'); assert.equal(noun('star', 1), 'estrela');
});

test('a dezenas de bilhões de anos-luz, o nome de um objeto real o encontra, seja qual for o tipo escolhido', () => {
  const ly = len(relative(FAR.pos, EARTH)); assert.ok(ly > 2e10, String(ly)); const at = { host: FAR.id, pos: offset(FAR.pos, turn(FAR.quat, [FAR.R * 0.4, 0, 0])) };
  const best = (type, text) => { const s = new Search({ type, text, radius: 10, origin: 'all', ...at }); s.advance(1); while (!s.exact.length && !s.real.length && !s.other.length && s.state === 'run') s.advance(1); const r = s.report(); return [...r.exact.map((c) => ({ ...c, r: -1 })), ...r.real, ...r.other].sort((a, b) => a.r - b.r)[0]; };
  for (const [type, text, id] of [['planet', 'Saturno', '0.0.0.0.0*sol/saturno'], ['moon', 'titã', '0.0.0.0.0*sol/saturno-tita'], ['comet', 'halley', '0.0.0.0.0*sol/halley'], ['star', 'Sirius', '0.0.0.0.0*sirius'], ['galaxy', 'andromeda', '@m31'], ['galaxy', 'M87', '@m87'], ['hole', 'Sagittarius A*', '0.0.0.0.0!'], ['star', 'Saturno', '0.0.0.0.0*sol/saturno'], ['hole', 'andrômeda', '@m31'], ['planet', 'Via Láctea', '0.0.0.0.0']]) {
    const c = best(type, text); assert.ok(c, text); assert.ok(c.id === id || c.id.startsWith(id) || id === '@m31' && c.id === '@m31!', `${text} em ${type}: ${c.id}`); assert.ok(byId(c.id)); assert.ok(c.real); assert.ok(c.d > 1e10);
  }
  const local = ask({ type: 'star', radius: 250, ...at }), here = near(local); assert.ok(here.length > 20); for (const c of here) assert.ok(c.id.startsWith(`${FAR.id}*`)); // a vizinhança é a da galáxia em que se está, e não a Via Láctea
});
test('perto da Terra, reais e gerados aparecem juntos, e o banco não repete o que já está perto', () => {
  const s = ask({ type: 'star', radius: 50, ...SUN }, true), r = s.report(); s.cap = 1e4; const all = s.report(); assert.equal(r.local[0].id, '0.0.0.0.0*sol'); assert.ok(all.local.some((c) => c.real) && all.local.some((c) => !c.real)); const ids = new Set(all.local.map((c) => c.id)); for (const c of all.real) assert.ok(!ids.has(c.id), c.id);
  const worlds = near(ask({ type: 'planet', radius: 10, ...SUN })); for (const id of ['terra', 'marte', 'jupiter']) assert.ok(worlds.some((c) => c.id.endsWith(`*sol/${id}`)));
});
test('número, código e nome completo levam direto a uma estrela, um mundo ou uma nebulosa gerados', () => {
  const s = near(ask({ type: 'planet', radius: 250 }))[3], c = censusOf(galaxyById(DISC.host)), one = c.byNumber(123456789), direct = (type, text) => ask({ type, text, radius: 10 }).report().exact[0]?.id;
  assert.equal(direct('planet', s.name), s.id); assert.equal(direct('star', '123.456.789'), one.id); assert.equal(direct('star', describeStar(one).name), one.id); const h = c.hole(77); assert.equal(direct('hole', '77'), h.id); assert.equal(direct('hole', describeStar(h).name), h.id);
  const n = near(ask({ type: 'nebula' })).find((x) => /^[A-Z]+ G/.test(x.name)); assert.equal(direct('nebula', n.name), n.id);
});

test('galáxias em volta: todas dentro do raio, da mais perto à mais longe', () => {
  const pos = DISC.pos, radius = 2e7, seen = []; let last = 0; for (const e of galaxiesNear(pos, radius)) { assert.ok(e.d >= last - 1e-3); last = e.d; if (e.g) seen.push(e.g.id); }
  const brute = []; for (let k = 0; k < 6; k++) { const f = 4 ** k, m = Math.ceil(2.5 / f) + 1, at = pos.c.map((c) => Math.floor(c / f)); for (let x = -m; x <= m; x++) for (let y = -m; y <= m; y++) for (let z = -m; z <= m; z++) for (const g of generateCell(k, at[0] + x, at[1] + y, at[2] + z)) if (len(relative(g.pos, pos)) <= radius) brute.push(g.id); }
  assert.deepEqual([...seen].sort(), brute.sort()); const own = near(ask({ type: 'galaxy', radius: 10, picks: { price: 'mine' }, owned: [seen[1]] })); assert.deepEqual(own.map((c) => c.id), [seen[1]]); assert.match(own[0].mark, /\(sua\)$/);
});
test('buracos negros: os supermassivos usam a escala das galáxias, e o central da galáxia aparece à parte quando está fora do raio', () => {
  assert.equal(scaleOf('hole', { type: 'super' }), 'mly'); assert.equal(scaleOf('hole', {}), 'ly'); const q = ask({ type: 'hole', radius: 1000 }), s = near(q); assert.deepEqual(q.report().core.map((c) => c.id), [`${DISC.host}!`]); for (const c of s) assert.ok(c.d <= 1000 && !isCore(c.id)); const c = censusOf(galaxyById(DISC.host)), eye = relative(DISC.pos, c.g.pos), want = c.nearest(eye, 80, true).filter((x) => Math.hypot(...x.rel.map((v, i) => v - eye[i])) <= 1000); assert.ok(want.length); for (const x of want) assert.ok(s.some((e) => e.id === x.id), x.id); assert.ok(s.some((c) => /\*x\d+$/.test(c.id)));
  const big = near(ask({ type: 'hole', radius: 50, picks: { type: 'super' } })); assert.ok(big.length > 20); for (const c of big) assert.ok(isCore(c.id) && c.d <= 5e7);
});
test('o raio máximo é de mil anos-luz, a ordem escolhida vale e "mostrar mais" continua de onde parou', () => {
  assert.equal(Math.max(...RADII.ly), 1000); const s = ask({ type: 'star', radius: 250 }); assert.equal(s.state, 'page'); assert.equal(near(s).length, PAGE); const first = near(s).map((c) => c.id), until = s.until; s.more(); while (!s.advance(1e4)); assert.equal(near(s).length, PAGE * 2); assert.deepEqual(near(s).slice(0, PAGE).map((c) => c.id), first); assert.ok(s.until > until);
  const big = near(ask({ type: 'planet', radius: 100, sort: 'size' })).map((c) => byId(c.id).km); for (let i = 1; i < big.length; i++) assert.ok(big[i] <= big[i - 1]);
  const out = offset(galaxyById(DISC.host).pos, [3e6, 0, 0]), none = ask({ type: 'star', ...DISC, pos: out }); assert.equal(none.state, 'done'); assert.equal(none.found, 0); assert.ok(none.report().reals > 900); // fora das galáxias, só o banco responde
});

test('os cometas gerados são coerentes, e nenhum outro corpo mudou', () => {
  const h = createHash('sha1'); /* densidade: porosos como os reais, que o 67P tem 0,53 g/cm³ */ let n = 0, comets = 0, hosts = 0, bare = 0; for (const id of ['0.0.0.0.0', '0.2.1.0.0', '@m87']) { const c = censusOf(galaxyById(id)); for (let i = 1; i <= 700; i++) { const s = c.byNumber(Math.floor(c.total * (i - 0.5) / 700)); if (!s || s.real) continue; const sys = systemOf(s), list = sys.bodies.filter((b) => b.kind === 'comet'); assert.equal(sys.byId.size, sys.bodies.length); if (sys.bodies.length) list.length ? hosts++ : bare++;
    for (const b of sys.bodies) { if (b.kind === 'comet') { comets++; assert.deepEqual(contradictions(b), [], b.id); assert.match(b.name, /^C\/[A-Z]{2}\d+$/); assert.ok(b.orbit.a * (1 - b.orbit.e) > b.h.s.R * 0.00465 * 2, b.id); assert.ok(b.orbit.a * (1 + b.orbit.e) <= b.h.hi, b.id); assert.ok(b.orbit.e >= 0.35 && b.km < 30 && b.T < 230 && b.density > 0.3 && b.density < 0.8, `${b.id} ${b.T}`); continue; } n++; h.update([b.id, b.name, b.kind, b.cls, b.M, b.r, b.T, b.P, b.orbit.a, b.orbit.e, b.hours, b.age, ...b.d].join()); } h.update([sys.span, sys.radius, sys.belts.length].join()); } }
  assert.ok(comets > n * 0.05 && hosts > bare * 2 && bare > 50, `${comets} cometas, ${hosts} com e ${bare} sem`); assert.equal(n, 59250); assert.equal(h.digest('hex'), 'dd94d1704c6e794cec74eb690ebc1c8cff16847c'); // impressão digital tirada da 0.27.0, antes dos cometas
  assert.equal(pairOf(star$('0.0.0.0.0*sol')), null);
});
