import test from 'node:test';
import assert from 'node:assert/strict';
import { generateCell, galaxyById } from '../js/universe/cells.js';
import { describe } from '../js/universe/galaxy.js';
import { relative, offset, len, EARTH } from '../js/universe/position.js';
import { money } from '../js/core/format.js';
import { Game } from '../js/game/state.js';
import { UNIVERSE_RADIUS } from '../js/config.js';

const sample = [0, 1, 2, 3, 4, 5].flatMap((k) => [-2, -1, 0, 1].flatMap((x) => [0, 1].flatMap((y) => generateCell(k, x, y, 1))));

test('o universo é determinístico: o id reconstrói a mesma galáxia', () => {
  for (const g of sample) {
    const h = galaxyById(g.id);
    assert.deepEqual([h.seed, h.pos, h.logM], [g.seed, g.pos, g.logM]);
    assert.equal(describe(h).price, describe(g).price);
  }
});
test('todas as galáxias ficam dentro do universo observável', () => {
  for (const g of [...sample, ...generateCell(5, 5, 0, 0), ...generateCell(4, 22, 0, 0)]) assert.ok(len(relative(g.pos, EARTH)) <= UNIVERSE_RADIUS * 1.0001);
});
test('o preço é a soma dos recursos e o inventário fecha com a massa bariônica', () => {
  for (const g of sample) {
    const d = describe(g), sum = (f) => d.resources.reduce((s, r) => s + f(r), 0);
    assert.ok(Math.abs(sum((r) => r.kg * r.usd) / d.price - 1) < 1e-9);
    assert.ok(Math.abs(sum((r) => r.kg) / (d.baryons * 1.98847e30) - 1) < 1e-9);
    assert.ok(d.resources.every((r) => r.kg > 0));
    for (const v of [d.total, d.lum, d.absMag, d.age, d.bh.rs, d.bh.iscoRs, d.bh.diskTemp]) assert.ok(Number.isFinite(v));
  }
});
test('posições mantêm precisão de fração de horizonte longe da Terra', () => {
  const far = { c: [5000, -3000, 2000], l: [1, 2, 3] }, step = 1e-7;
  const r = relative(offset(far, [step, 0, 0]), far);
  assert.ok(Math.abs(r[0] - step) < 1e-9);
});
test('compra debita, registra e impede repetição ou saldo negativo', () => {
  const game = new Game(), g = sample.filter((x) => describe(x).price < game.balance)[0], before = game.balance;
  game.buy(g, 'Teste');
  assert.equal(game.balance, before - describe(g).price); assert.equal(game.owned[0].id, g.id);
  assert.throws(() => game.buy(g, 'Teste'), /já é sua/);
  game.data.balance = 1; assert.throws(() => game.buy(sample.find((x) => x !== g), 'Teste'), /insuficiente/);
});
test('formatação de valores', () => {
  assert.equal(money(1e43), 'US$ 10 tredecilhões'); assert.equal(money(1.5e42), 'US$ 1,5 tredecilhão'); assert.equal(money(999.9e36), 'US$ 1 duodecilhão');
});

// ---- Atlas de objetos reais ----
import { ATLAS, COMPASS } from '../js/universe/atlas.js';
import { getCell } from '../js/universe/cells.js';
import { frame, sky, turn } from '../js/universe/sky.js';
import { PASSING, closeBy, ranked } from '../js/core/rank.js';
import { burnt, settling } from '../js/stellar/evolution.js';
import { lifeOdds, solidRadius } from '../js/planet/physics.js';
import { STAR_GROUPS } from '../js/stellar/famous.js';
import { clampThrottle, enters, follow, NOTCH, pace, stays, TICKS, wheelStep, zoneOf } from '../js/flight/throttle.js';

const real = (id) => galaxyById('@' + id);
test('o Atlas é fixo: ids únicos, valores finitos e objetos presentes no mapa', () => {
  assert.equal(new Set(ATLAS.map((g) => g.id)).size, ATLAS.length);
  assert.ok(ATLAS.length > 170);
  for (const g of ATLAS) {
    const d = describe(g), f = 4 ** g.level;
    for (const v of [d.price, d.total, d.halo, d.diameter, d.lum, d.age, ...g.quat]) assert.ok(Number.isFinite(v) && (v > 0 || g.quat.includes(v)), `${g.id}: ${v}`);
    assert.ok(getCell(g.level, ...g.pos.c.map((c) => Math.floor(c / f))).includes(g), g.id);
    assert.equal(galaxyById(g.id), g);
  }
});
test('distâncias batem com a literatura', () => {
  const near = (id, ly, tol = 0.03) => assert.ok(Math.abs(describe(real(id)).earthDistance / ly - 1) < tol, `${id}: ${describe(real(id)).earthDistance}`);
  near('m31', 2.5e6); near('lmc', 1.6e5); near('m87', 53.5e6); near('ton618', 18.2e9); near('momz14', 33.8e9); near('ic1101', 1.15e9, 0.05);
  assert.ok(Math.abs(describe(galaxyById('0.0.0.0.0')).earthDistance - 26670) < 1);
});
test('orientação: vista da Terra, a inclinação observada é respeitada', () => {
  for (const [id, inc] of [['m31', 77], ['m51', 22], ['m104', 84], ['ngc4565', 88]]) {
    const g = real(id), [x, y, z, w] = g.quat, axis = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)], u = sky(g.over.rec.ra, g.over.rec.dec).u;
    const angle = Math.acos(-(axis[0] * u[0] + axis[1] * u[1] + axis[2] * u[2])) * 180 / Math.PI;
    assert.ok(Math.abs(angle - inc) < 0.01, `${id}: ${angle}`);
  }
  assert.deepEqual(frame([1, 0, 0], [0, 0, 1]).map(Math.round), [0, 0, 0, 1]);
});
test('o Grupo Local só tem galáxias reais', () => {
  for (const { g } of COMPASS.filter((c) => c.group === 'lg')) assert.ok(describe(g).earthDistance < 5.6e6);
  for (let k = 0; k < 4; k++) for (const x of [-1, 0]) for (const y of [-1, 0]) for (const z of [-1, 0]) for (const g of getCell(k, x, y, z))
    if (len(relative(g.pos, EARTH)) < 5.6e6) assert.ok(describe(g).real, g.id);
});
test('redefinir progresso zera saldo e propriedades, preservando nome e posição', () => {
  const game = new Game(); game.buy(real('segue1'), 'Teste'); game.data.ship = { x: 1 };
  assert.ok(game.hasProgress); game.resetProgress();
  assert.ok(!game.hasProgress && game.owned.length === 0 && game.data.owner === 'Teste' && game.data.ship.x === 1);
});

// ---- Estrelas ----
import { Census, starById, censusOf, haloCount, reachOf } from '../js/stellar/census.js';
import { starCompass, realStars } from '../js/stellar/famous.js';
import { describeStar, starMag } from '../js/stellar/star.js';
import { PARSEC, crowd, nuclearCount, swarm } from '../js/stellar/density.js';
import { coreById, coreOf, isCore } from '../js/universe/core.js';
import { evolve } from '../js/stellar/evolution.js';

const conta = (c, node) => c.split(node).reduce((s, k) => s + k.n, node.k);
test('o censo tem exatamente o número de estrelas da ficha', () => {
  for (const g of [...sample.slice(0, 60), ...['0.0.0.0.0', '@m31', '@m87', '@lmc', '@segue1'].map(galaxyById)]) {
    const c = new Census(g); assert.ok(Number.isInteger(c.total));
    assert.equal(c.fixed + c.trees.reduce((s, t) => s + t.n, 0), describe(g).starCount);
  }
});
test('nenhuma estrela se perde na divisão das caixas, e a galáxia pequena é enumerada por inteiro', () => {
  const big = new Census(galaxyById('0.0.0.0.0')); big.prepare();
  for (const t of big.trees) { let n = t.root; for (let i = 0; i < 9; i++) { assert.equal(conta(big, n), n.n); n = big.split(n).sort((a, b) => b.n - a.n)[0]; if (!n) break; } }
  const c = new Census(galaxyById('@segue1')), r = (c.prepare(), c.look([0, 0, 0], Infinity, Infinity));
  const numbers = r.nodes.flatMap((n) => Array.from({ length: n.k }, (_, i) => n.base + i + 1)).sort((a, b) => a - b);
  assert.ok(r.all); assert.equal(numbers.length, c.total); numbers.forEach((n, i) => assert.equal(n, i + 1));
});
test('cada número leva sempre à mesma estrela', () => {
  for (const id of ['0.0.0.0.0', '@m31', '@m104']) {
    const g = galaxyById(id), a = new Census(g), b = new Census(g), N = a.total;
    for (const n of [1, 700, Math.floor(N / 3), Math.floor(N * 0.77), N]) {
      const s = a.byNumber(n), t = b.byNumber(n); assert.deepEqual([s.id, s.pos, s.s], [t.id, t.pos, t.s]);
      assert.equal(s.number, n); assert.equal(starById(s.id, galaxyById).id, s.id);
      assert.ok(len(s.rel) < g.R * 2.5);
    }
    assert.equal(a.byNumber(N + haloCount(g) + 1e12), null); assert.equal(a.byNumber(0), null);
  }
});
test('o halo tem estrelas antigas e distantes, sem mexer nas do disco', () => {
  for (const id of ['0.0.0.0.0', '@m31', '@m104']) {
    const g = galaxyById(id), c = new Census(g), H = haloCount(g); assert.ok(H > 1e9 && H < c.total * 0.02); let far = 0, above = 0; const z = turn(g.quat, [0, 0, 1]);
    for (let i = 0; i < 300; i++) { const s = c.byNumber(c.total + 1 + Math.floor((H - 1) * i / 299)), r = len(s.rel); assert.equal(s.region, 'halo'); assert.ok(s.feh < 0.4 && s.age > 5 && r < g.R * reachOf(g)); if (r > g.R * 1.3) far++; if (Math.abs(s.rel[0] * z[0] + s.rel[1] * z[1] + s.rel[2] * z[2]) > g.R * 0.2) above++; }
    assert.ok(far > 40 && above > 100, `${id}: ${far} ${above}`);
    const s = c.byNumber(c.total + 12345), { name } = describeStar(s); assert.match(name, /^[A-Z]{2,3} H\//); assert.equal(c.byCode(name), s); assert.equal(starById(s.id, galaxyById).id, s.id);
  }
  assert.equal(haloCount(galaxyById('@m87')), 0); assert.equal(haloCount(galaxyById('@segue1')), 0);
});
test('o que se vê em volta da nave não tem forma de caixa', () => {
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const [id, at] of [['@m87', [0.5, 0.2, 0.1]], ['@m87', [0.9, 0.3, 0.2]], ['@ngc147', [0.4, 0.2, 0]]]) {
    const g = galaxyById(id); if (!g) continue; const c = new Census(g); c.prepare(); const e = turn(g.quat, at.map((x) => x * g.R)), inv = [-g.quat[0], -g.quat[1], -g.quat[2], g.quat[3]], r = c.look(e, 68000, Infinity); let n = 0, m4 = 0;
    for (const N of r.nodes) for (let i = 0; i < N.k; i++) { const p = N.stars.pos, v = turn(inv, [0, 1, 2].map((k) => p[i * 3 + k] - e[k])), d = len(v), w = smooth(0.16, 0.6, N.stars.look[i * 5 + 3] / d / d / (r.faint || 1e-30)); if (!w) continue; n += w; m4 += w * v.reduce((s, x) => s + (x / d) ** 4, 0); } // média de x⁴+y⁴+z⁴: 0,6 em uma esfera, menos nas quinas de um cubo
    assert.ok(n > 3000, `${id}: ${n}`); assert.ok(Math.abs(m4 / n - 0.6) < 0.05, `${id}: ${m4 / n}`);
  }
});
test('elípticas rareiam para fora em vez de acabar em uma parede', () => {
  const c = new Census(galaxyById('@m87')); c.prepare(); const inv = [-c.quat[0], -c.quat[1], -c.quat[2], c.quat[3]], bins = new Array(12).fill(0);
  for (let i = 0; i < 6000; i++) { const s = c.byNumber(1 + Math.floor((c.total - 1) * ((i * 0.618034) % 1))), v = turn(inv, s.rel); bins[Math.min(11, Math.floor(Math.hypot(v[0], v[1], v[2] / c.visual.bulgeQ) / c.R / 0.2))]++; }
  const dens = bins.map((n, i) => n / ((i + 1) ** 3 - i ** 3)); for (let i = 2; i < 9; i++) assert.ok(dens[i] < dens[i - 1] * 1.05, dens.join(' ')); assert.ok(dens[8] < dens[2] * 0.02 && bins[5] > 0);
});
test('toda galáxia é muito mais densa no centro, sem platô e sem vazio em volta do buraco negro', () => {
  const EDGES = [0.0005, 0.002, 0.008, 0.03, 0.1, 0.3, 0.6], made = ['S', 'SB', 'E', 'S0', 'Irr', 'R'].map((f) => sample.find((g) => g.family === f && describe(g).starCount > 1e9)).filter(Boolean); assert.ok(made.length >= 4);
  for (const g of [...['0.0.0.0.0', '@m31', '@m87', '@lmc', '@m82'].map(galaxyById), ...made]) {
    const c = new Census(g), t = c.trees.at(-1), sum = new Array(EDGES.length).fill(0); c.prepare(); // o esferoide, por descida na árvore: em cada nível, só o ramo do centro
    const count = (n) => { if (Math.hypot(Math.abs(n.cx) + n.hx, Math.abs(n.cy) + n.hy, Math.abs(n.cz) + n.hz) <= EDGES[0] || n.depth > 13) { const r = Math.hypot(n.cx, n.cy, n.cz); EDGES.forEach((e, i) => { if (r < e) sum[i] += n.n; }); return; }
      const far = Math.hypot(Math.max(0, Math.abs(n.cx) - n.hx), Math.max(0, Math.abs(n.cy) - n.hy), Math.max(0, Math.abs(n.cz) - n.hz)); if (far > 0.0005 && n.half < far * 0.6) { const r = Math.hypot(n.cx, n.cy, n.cz); EDGES.forEach((e, i) => { if (r < e) sum[i] += n.n; }); return; } for (const k of c.split(n)) count(k); }; count(t.root);
    const dens = EDGES.map((e, i) => (i ? (sum[i] - sum[i - 1]) / (e ** 3 - EDGES[i - 1] ** 3) : sum[0] / e ** 3)); for (let i = 1; i < dens.length; i++) assert.ok(dens[i - 1] > dens[i] * 2, `${g.id} ${g.family}: ${dens.map((x) => x.toExponential(1))}`);
  }
});
test('no parsec central há 10 milhões de estrelas por parsec cúbico, em galáxias reais e geradas', () => {
  const made = ['S', 'SB', 'E', 'S0', 'Irr', 'R'].flatMap((f) => sample.filter((g) => g.family === f && !g.id.startsWith('@')).slice(0, 3)); assert.ok(made.length >= 14);
  for (const g of [...['0.0.0.0.0', '@m31', '@m87', '@lmc', '@m33', '@m82', '@m104'].map(galaxyById), ...made]) {
    const c = new Census(g), t = c.trees.find((x) => x.key === 'bulge'), d = describe(g), pc = PARSEC / g.R; c.prepare(); let half = 0, whole = 0;
    const count = (n) => { // estrelas a menos de 0,5 e de 1 parsec, contadas caixa a caixa na árvore
      const near = Math.hypot(Math.max(0, Math.abs(n.cx) - n.hx), Math.max(0, Math.abs(n.cy) - n.hy), Math.max(0, Math.abs(n.cz) - n.hz)), mid = Math.hypot(n.cx, n.cy, n.cz); if (near > pc) return;
      if (n.half < pc / 24 || n.n < 40) { if (mid < pc / 2) half += n.n; if (mid < pc) whole += n.n; return; } for (const k of c.split(n)) count(k); }; count(t.root);
    const dens = half / (Math.PI / 6), goal = nuclearCount(d.starCount) / (Math.PI / 6); if (d.starCount > 1.1e9) assert.ok(Math.abs(goal / 1e7 - 1) < 1e-9);
    assert.ok(dens > goal * 0.8 && dens < goal * 2.6, `${g.id} ${g.family}: ${dens.toExponential(2)} por parsec cúbico, meta ${goal.toExponential(2)}`); assert.ok(whole > half * 1.5);
    assert.ok(c.trees.reduce((s, x) => s + x.n, 0) + c.fixed === d.starCount);
  }
});
test('no centro da Via Láctea o céu é cheio de estrelas de verdade, e não de caixas inúteis', () => {
  const g = galaxyById('0.0.0.0.0'), c = new Census(g); c.prepare();
  for (const r of [260, 26, 1.3]) { const e = turn(g.quat, [r, 0, 0]), s = c.look(e, 40000, Infinity); let seen = 0; for (const n of s.nodes) for (let i = 0; i < n.k; i++) { const p = n.stars.pos; if (n.stars.look[i * 5 + 3] > s.faint * 0.16 * ((p[i * 3] - e[0]) ** 2 + (p[i * 3 + 1] - e[1]) ** 2 + (p[i * 3 + 2] - e[2]) ** 2)) seen++; } assert.ok(seen > 15000, `a ${r} anos-luz: ${seen}`); }
  assert.ok(crowd(0.01) > 2.5 && swarm(1e-4, 2e11) === 1 && swarm(0.513, 2e11) === 0 && swarm(1e-4, 1e6) === 0 && crowd(0.513) === 1 && crowd(1) < 0.6);
});
test('a busca de estrelas em fatias acha as mesmas da busca direta', () => {
  const g = galaxyById('@m31'), c = new Census(g); c.prepare(); const e = turn(g.quat, [900, 200, 10]), h = c.hunt(e, 30000); let turns = 0; while (!h.run(0.2)) { turns++; assert.ok(h.faint > 0); }
  const r = c.look(e, 30000, Infinity); assert.ok(turns > 2); assert.equal(h.faint, r.faint); assert.deepEqual(h.nodes.map((n) => n.seed), r.nodes.map((n) => n.seed));
});
test('nenhum planeta, lua ou estrela se passa pelo buraco negro central', () => {
  const marks = (o) => ['central', 'star', 'neb', 'body'].filter((k) => (k === 'star' && o.body ? false : o[k])); let bodies = 0; // `star`, em um corpo, é a estrela dele
  assert.deepEqual(marks(coreOf(galaxyById('0.0.0.0.0'))), ['central']);
  const made = ['S', 'SB', 'E', 'S0', 'Irr', 'R'].map((f) => sample.find((g) => g.family === f && !g.id.startsWith('@') && describe(g).starCount > 1e8)).filter(Boolean); assert.ok(made.length >= 5);
  const stars = [starFor('0.0.0.0.0*sol')]; for (const g of [...['0.0.0.0.0', '@m31', '@m87'].map(galaxyById), ...made]) { const c = new Census(g); c.prepare(); for (let i = 1; i <= 25; i++) stars.push(c.byNumber(1 + Math.floor(c.total * i / 26))); }
  for (const s of stars) { assert.deepEqual(marks(s), ['star']); for (const b of systemOf(s).bodies) { bodies++; assert.deepEqual(marks(b), ['body'], b.id); assert.equal(bodyById(b.id, () => s)?.id, b.id); assert.ok(!isCore(b.id)); } } assert.ok(bodies > 1000);
});
test('a nave só entra em um sistema estelar devagar, e no núcleo as estrelas não a seguram', () => {
  const sun = { R: 7.35e-8, reach: 0.0017, next: 4.2 }, packed = { R: 7.35e-8, reach: 0.0017, next: 0.0006 }; // vizinhança do Sol e núcleo da galáxia
  assert.ok(enters({ ...sun, d: 0.001 }, 0.0005, 0.0005)); assert.ok(!enters({ ...sun, d: 0.001 }, 1, 1)); assert.ok(!enters({ ...sun, d: 0.01 }, 1e-6, 1e-6));
  assert.ok(!enters({ ...sun, d: 0.001 }, 1, 0)); // parada no espaço vazio do sistema, com o acelerador alto: parte livre
  assert.ok(enters({ ...sun, d: 0.0001 }, 1, 0, true)); assert.ok(enters({ ...sun, d: 1e-5 }, 1, 0)); // junto de um planeta ou da estrela, sai com a assistência
  assert.ok(zoneOf(packed) === 0.0003 && !enters({ ...packed, d: 0.0002 }, 0.01, 0.01) && enters({ ...packed, d: 0.0002 }, 1e-4, 1e-4));
  assert.ok(stays({ ...sun, d: 0.002 }) && !stays({ ...sun, d: 0.003 }) && stays({ ...sun, d: 0.003 }, true) && !stays({ ...packed, d: 0.0005 }));
});
test('o buraco negro central é um objeto do jogo, com id próprio', () => {
  const g = galaxyById('@m87'), o = coreOf(g); assert.equal(o.name, 'M87*'); assert.equal(o.g, g); assert.equal(o.pos, g.pos); assert.equal(o.R, describe(g).bh.rs); assert.ok(isCore(o.id)); assert.equal(coreById(o.id, galaxyById), o);
  assert.equal(coreOf(galaxyById('@m33')), null); for (const x of [...sample.slice(0, 40)]) assert.ok(!isCore(x.id));
});
test('o modelo reproduz o Sol', () => {
  const s = evolve(1, 4.57); assert.ok(Math.abs(s.L - 1) < 0.05 && Math.abs(s.R - 1) < 0.05 && Math.abs(s.T - 5772) < 60);
});
test('estrelas reais: ficha válida, nomes únicos, brilho e distância coerentes, 27 na bandeira', () => {
  const all = starCompass(); assert.equal(new Set(all.map((s) => s.id)).size, all.length); assert.ok(all.length > 600);
  assert.equal(all.filter((s) => s.uf).length, 27);
  for (const s of all) {
    const d = describeStar(s);
    for (const v of [d.mass, d.radius, d.T, d.L, d.Mv, d.age, d.gravity, d.escape, d.rotation]) assert.ok(Number.isFinite(v) && (v > 0 || v === d.Mv), s.name);
    if (s.mag != null && s.mag < 3) assert.ok(Math.abs(starMag(d, d.fromEarth) - s.mag) < 0.05, s.name);
    if (s.s.kind !== 'bh') assert.ok(Math.abs(d.chem.surface.reduce((a, x) => a + x[1], 0) - 1) < 0.05, s.name);
  }
  assert.ok(len(relative(all.find((s) => s.name === 'Sol').pos, EARTH)) === 0);
});
test('a vizinhança do Sol só tem estrelas reais', () => {
  const c = censusOf(galaxyById('0.0.0.0.0')); c.prepare(); const r = c.look(c.home, 40000, Infinity);
  for (const n of r.nodes) for (let i = 0; i < n.k; i++) assert.ok(Math.hypot(...[0, 1, 2].map((k) => n.stars.pos[i * 3 + k] - c.home[k])) >= 24.9);
  assert.ok(realStars(galaxyById('0.0.0.0.0')).filter((s) => s.ly < 20).length >= 90);
});

import * as glsl from '../js/render/glsl.js';
import * as glslStars from '../js/render/glsl-stars.js';
import * as glslNebula from '../js/render/glsl-nebula.js';
import * as glslPlanet from '../js/render/glsl-planet.js';
test('shaders não elevam a potência uma base que pode ser negativa, o que deixaria a tela preta', () => {
  for (const [name, src] of Object.entries({ ...glsl, ...glslStars, ...glslNebula, ...glslPlanet })) if (typeof src === 'string') {
    assert.doesNotMatch(src, /pow\([^;]*?,2\.\)/, name); assert.doesNotMatch(src, /pow\(\.5\+\.5\*(cos|sin)/, name);
    if (/^(bake|vol|nuc|body|neb)Frag$/.test(name)) assert.match(src, /gl_FragColor=safe\(/, name);
  }
});

import { CATALOGS, Codes } from '../js/stellar/names.js';
test('o código da estrela é único e reversível, do menor ao maior censo', () => {
  for (const count of [1, 2, 1562, 10000, 10001, 50000]) {
    const c = new Codes(7, 16, count), seen = new Set();
    for (let n = 16; n < 16 + count; n++) { const s = c.encode(n); seen.add(s); assert.equal(c.decode(s), n); }
    assert.equal(seen.size, count);
  }
  for (const count of [4840000, 4840001, 2e11, 1e14, 9e15]) { const c = new Codes(99, 1, count); for (let i = 0; i <= 500; i++) { const n = 1 + Math.floor((count - 1) * i / 500); assert.equal(c.decode(c.encode(n)), n); } }
});
test('a designação leva à estrela, e a sigla combina com o tipo', () => {
  for (const id of ['0.0.0.0.0', '@m31', '@segue1', '@ic1101']) {
    const c = censusOf(galaxyById(id));
    for (const f of [0.02, 0.4, 0.8, 1]) {
      const s = c.byNumber(Math.max(c.real.length + 1, Math.floor(c.last * f))), { name } = describeStar(s);
      assert.match(name, /^[A-Z]{2,3} ([A-Z]{2})?\d{4}(-[A-Z0-9]+)?( A)?$/); assert.ok(name.split(' ')[0] in CATALOGS);
      assert.equal(c.byCode(name), s); assert.equal(c.byCode(name.toLowerCase().replace('-', '')), s); assert.equal(c.byCode('XX ' + s.tag), null);
    }
  }
  for (const junk of ['', 'sirius', 'HD 48915', 'KQ', '−']) assert.equal(censusOf(galaxyById('0.0.0.0.0')).byCode(junk), null);
});

// ---- Nebulosas ----
import { Catalog, catalogOf, nebulaById, nebulaCompass, nebulaCounts, realNebulae } from '../js/nebula/catalog.js';
import { describeNebula } from '../js/nebula/describe.js';
import { appearance } from '../js/nebula/visual.js';
import { REDDEN, dustOf, opticalDepth } from '../js/nebula/dust.js';
import { NEBULAE } from '../js/data/nebulae.js';
import { SHAPES } from '../js/data/nebula-shapes.js';
import { makeRng } from '../js/core/rng.js';
test('banco de nebulosas: ids únicos, formas existentes, ficha finita e lugar certo', () => {
  const all = nebulaCompass(); assert.equal(all.length, NEBULAE.length); assert.equal(new Set(all.map((n) => n.id)).size, all.length); assert.ok(all.length >= 128);
  for (const n of all) {
    if (n.rec.sh) assert.ok(SHAPES[n.rec.sh], n.id); if (n.rec.p) assert.equal(n.rec.p.length, 16, n.id);
    for (const [k, v] of Object.entries(describeNebula(n))) if (typeof v === 'number') assert.ok(Number.isFinite(v), `${n.id} ${k}`);
    if (n.rec.ly) assert.ok(Math.abs(n.ly / n.rec.ly - 1) < 1e-6, n.id); assert.ok(len(n.rel) < n.g.R * 1.6, n.id); assert.equal(nebulaById(n.id, galaxyById), n);
    assert.ok(appearance(n, makeRng(1)).colors, n.id);
  }
});
test('restos de supernova ficam ao redor dos seus pulsares', () => {
  for (const [neb, star] of [['0.0.0.0.0~crab', '0.0.0.0.0*crab'], ['0.0.0.0.0~velasnr', '0.0.0.0.0*vela'], ['0.0.0.0.0~simeis147', '0.0.0.0.0*j0538'], ['0.0.0.0.0~homunculus', '0.0.0.0.0*etacar'], ['@lmc~sn1987a', '@lmc*sn1987a']]) {
    const n = nebulaById(neb, galaxyById), s = starById(star, galaxyById); assert.ok(len(relative(n.pos, s.pos)) < n.R, neb);
  }
});
test('toda galáxia tem nebulosas, sorteadas sempre iguais e perto das estrelas', () => {
  for (const g of [...sample.slice(0, 40), ...['@segue1', '@m87', '@m31'].map(galaxyById)]) assert.ok(nebulaCounts(g).total >= 2, g.id);
  for (const id of ['@m33', '@segue1', '@m87']) {
    const g = galaxyById(id), a = new Catalog(g), b = new Catalog(g); a.prepare(); assert.equal(a.next, a.total);
    for (const f of [0, 0.3, 0.7, 0.999]) { const j = a.real.length + Math.floor(a.total * f), n = a.at(j), m = b.at(j); assert.deepEqual([n.id, n.name, n.rel, n.R], [m.id, m.name, m.rel, m.R]); assert.ok(len(n.rel) < g.R * 2 && n.R > 0 && n.R < g.R * 0.1); for (const v of Object.values(describeNebula(n))) if (typeof v === 'number') assert.ok(Number.isFinite(v)); }
  }
});
test('perto do Sol só há nebulosas reais, e o código de uma sorteada leva a ela', () => {
  const g = galaxyById('0.0.0.0.0'), c = catalogOf(g); c.prepare(); const home = relative(EARTH, g.pos);
  for (let j = c.real.length; j < c.size; j++) assert.ok(Math.hypot(...[0, 1, 2].map((k) => c.pos[j * 3 + k] - home[k])) > 5900);
  let j = c.real.length + 7000; while (c.absent[j]) j++; const n = c.at(j); assert.ok(c.search(n.code).includes(n)); assert.ok(realNebulae(g).length > 100);
});
test('pulsares acrescentados ocupam os últimos números, sem renumerar as demais estrelas', () => {
  const c = censusOf(galaxyById('0.0.0.0.0')); assert.equal(c.fixed, 609); const s = c.byNumber(c.total); assert.ok(s.real && s.late && s.number === c.total);
  assert.equal(describeStar(c.byNumber(123456789)).name, 'RDS JJ3554-L3R2');
});
test('a poeira apaga o que está longe, sobretudo no plano, e avermelha a luz', () => {
  const g = galaxyById('0.0.0.0.0'), D = dustOf(g), n = D.axis, u = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], x = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], l = len(x), at = (a, z) => [0, 1, 2].map((i) => x[i] / l * a + n[i] * z);
  const o = at(25000, 0), tau = (p) => opticalDepth(D, o, p); assert.equal(tau(o), 0);
  assert.ok(tau(at(25500, 0)) < 0.4); assert.ok(tau(at(35000, 0)) > 4); assert.ok(tau(at(25000, 6000)) < tau(at(31000, 0)) * 0.7); // perto quase nada; longe, quase tudo; para cima, o caminho é mais limpo
  let last = 0; for (let d = 100; d < 20000; d *= 1.5) { const t = tau(at(25000 + d, d * 0.02)); assert.ok(t > last && Number.isFinite(t)); last = t; }
  assert.ok(Math.abs(opticalDepth(D, at(25000, 0), at(28000, 900)) - opticalDepth(D, at(28000, 900), at(25000, 0))) < 1e-9); assert.ok(REDDEN[0] < REDDEN[1] && REDDEN[1] < REDDEN[2]);
});
test('as nebulosas não se amontoam: há espaço entre elas, regiões ricas e vazios', () => {
  for (const id of ['0.0.0.0.0', '@m51', '@lmc']) {
    const c = catalogOf(galaxyById(id)); c.prepare(); const kept = []; let sum = 0; for (let j = c.real.length; j < c.size; j++) { if (c.absent[j]) { assert.equal(c.dat[j * 3], 0); continue; } sum++; if (!['pn', 'sn'].includes(c.typeOf(j))) kept.push(j); }
    assert.equal(sum, c.counts.seen.total); assert.ok(c.counts.seen.hii < c.counts.hii * 0.75 && c.counts.seen.hii > 50); assert.ok(c.counts.seen.sn >= 1 && c.counts.seen.sn <= 2);
    let close = 0; for (let a = 0; a < 400; a++) { const i = kept[Math.floor(a * kept.length / 400)]; for (const j of kept) if (j !== i && Math.hypot(...[0, 1, 2].map((k) => c.pos[i * 3 + k] - c.pos[j * 3 + k])) < c.dat[i * 3] + c.dat[j * 3]) { close++; break; } }
    assert.ok(close < 8, `${id}: ${close}`);
  }
});
test('há estrelas e sistemas dentro das nebulosas, e a central existe de verdade', () => {
  for (const id of ['0.0.0.0.0', '@m31', '@m51']) {
    const g = galaxyById(id), c = censusOf(g), cat = catalogOf(g); cat.prepare(); let worlds = 0, checked = 0;
    for (const type of ['hii', 'refl', 'dark', 'wind', 'pn']) {
      const js = []; for (let j = cat.real.length; j < cat.size && js.length < 6; j += 13) if (cat.typeOf(j) === type && !cat.absent[j]) js.push(j);
      for (const j of js) {
        const n = cat.at(j), e = c.nest(j); assert.ok(e.k >= (type === 'pn' ? 1 : 6) && e.k <= 512, `${n.id}: ${e.k}`);
        for (let i = 0; i < e.k; i += 7) { const s = c.star(e, i), d = len([0, 1, 2].map((k) => s.rel[k] - n.rel[k])); assert.ok(d <= n.R, n.id); assert.equal(starById(s.id, galaxyById), s); assert.equal(c.byCode(describeStar(s).name), s); assert.ok(Number.isFinite(s.s.L + s.s.R + s.s.T)); if (type !== 'pn') { checked++; if (systemOf(s).bodies.length) worlds++; } }
        if (type === 'pn') assert.equal(c.star(e, 0).s.kind, 'wd'); if (type === 'wind') assert.equal(c.star(e, 0).s.kind, 'wr');
      }
    }
    assert.ok(worlds > checked * 0.3, `${id}: ${worlds} de ${checked}`);
  }
  const g = galaxyById('0.0.0.0.0'), m42 = nebulaById('0.0.0.0.0~m42', galaxyById); assert.ok(censusOf(g).nestOf(m42).k >= 40);
});
test('nebulosas vizinhas são variadas em tipo, forma e cor', async () => {
  const { lookOf } = await import('../js/nebula/catalog.js');
  for (const id of ['0.0.0.0.0', '@m33', '@m101']) {
    const c = catalogOf(galaxyById(id)); c.prepare(); let sum = 0, red = 0, all = 0;
    for (let k = 0; k < 40; k++) {
      const at = c.at(c.real.length + k * 23), near = c.nearest(at.rel, 12, (t) => t !== 'pn' && t !== 'dark').map(([j]) => c.at(j)).filter((n) => !n.real), looks = near.map((n) => { const v = lookOf(n); return `${n.type} ${v.pal} ${v.form[0] | 0}`; });
      sum += new Set(looks).size / looks.length; all += near.length; red += near.filter((n) => ['hii', 'red', 'rose', 'ember'].includes(lookOf(n).pal)).length;
    }
    assert.ok(sum / 40 > 0.85, `${id}: ${sum / 40}`); assert.ok(red / all < 0.35, `${id}: ${red / all}`);
  }
});

// ---- Planetas, luas e asteroides ----
import { bodyById, countOf, EXOPLANETS, hostSlug, systemOf } from '../js/planet/system.js';
import { describeBody } from '../js/planet/describe.js';
import { worldCompass } from '../js/planet/atlas.js';
import { airOf, lookOf } from '../js/planet/looks.js';
import { CLASSES } from '../js/planet/physics.js';
import { contradictions } from './coherence.js';
const starFor = (id) => starById(id, galaxyById), sound = (b) => {
  for (const [k, v] of Object.entries({ ...describeBody(b), T: b.T, R: b.R })) if (typeof v === 'number') assert.ok(!Number.isNaN(v), `${b.id} ${k}`);
  assert.ok(b.M > 0 && b.r > 0 && b.T > 0 && b.density > 0.02 && b.density < 130, `${b.id} ${b.density}`); assert.ok(b.cls in CLASSES, b.cls);
  const o = lookOf(b); assert.equal(o.pal.length, 5); for (const c of o.pal) assert.match(c, /^#[0-9a-f]{6}$/); airOf(b);
  for (const list of [b.air, b.core]) if (list?.length) assert.ok(list.reduce((s, x) => s + x[1], 0) < 1.06, b.id);
};
test('Sistema Solar: corpos únicos, ficha finita e lugares certos', () => {
  const sys = systemOf(starFor('0.0.0.0.0*sol')), c = countOf(sys), at = (k) => sys.byId.get(`0.0.0.0.0*sol/${k}`), au = (b) => Math.hypot(...b.d) * 63241.1;
  assert.equal(c.planet, 8); assert.ok(c.moon >= 80 && c.dwarf >= 10 && c.asteroid >= 25); assert.equal(sys.byId.size, sys.bodies.length); sys.bodies.forEach(sound);
  assert.ok(Math.abs(au(at('terra')) - 1) < 0.02); assert.ok(Math.abs(at('terra').tilt - 23.44) < 0.1); assert.ok(Math.abs(at('urano').tilt - 97.8) < 0.5); assert.ok(at('venus').tilt > 170);
  const moon = at('terra-lua'), km = len(relative(moon.pos, at('terra').pos)) * 9.4607e12; assert.ok(km > 355000 && km < 408000, String(km)); assert.ok(Math.abs(describeBody(at('marte')).solar - 24.66) < 0.05);
});
test('exoplanetas: todo sistema tem estrela, todo planeta tem ficha e id que leva a ele', () => {
  let n = 0; for (const e of EXOPLANETS) { const s = starFor(`0.0.0.0.0*${hostSlug(e)}`); assert.ok(s, e.n); const sys = systemOf(s); assert.equal(sys.bodies.length, e.p.length, e.n); assert.equal(sys.byId.size, e.p.length, e.n); for (const b of sys.bodies) { n++; sound(b); assert.equal(bodyById(b.id, starFor), b); } }
  assert.ok(n > 900); assert.equal(worldCompass().length, n + systemOf(starFor('0.0.0.0.0*sol')).bodies.length); assert.equal(systemOf(starFor('0.0.0.0.0*vega')).bodies.length, 0);
});
test('fichas coesas: nenhum mundo sorteado contradiz a própria estrela, a idade ou a luz que recebe', () => {
  const kinds = new Set(), colors = new Set(), rings = new Set(); let n = 0, big = 0;
  for (const id of ['0.0.0.0.0', '@m31', '@m87', '@lmc']) {
    const c = censusOf(galaxyById(id)); for (let i = 1; i <= 700; i++) for (const k of [Math.floor(c.total * (i - 0.5) / 700), 1e6 + i * 99991]) { // a galáxia inteira e, à parte, as estrelas jovens
      const s = c.byNumber(k); if (!s || s.real) continue;
      for (const b of systemOf(s).bodies) { n++; assert.deepEqual(contradictions(b), [], `${b.id} ${b.cls} ${b.T.toFixed(0)} K, ${(b.age * 1000).toFixed(1)} Ma, luz ${b.light.toFixed(3)}`); kinds.add(b.cls); const o = lookOf(b); if (o.tone?.name) colors.add(o.tone.name); if (b.rings) rings.add(b.rings.kind); if (b.gas && b.M > 2 * 317.83) big++; }
    }
  }
  assert.ok(n > 30000, String(n)); assert.ok(kinds.size >= 24, `${kinds.size} classes`); assert.ok(colors.size >= 40, `${colors.size} cores`); assert.ok(rings.has('super') && rings.has('thin') && rings.has('random')); assert.ok(big > 50, String(big));
});
test('coesão nos mundos reais: ninguém é mais velho que a estrela, e só há mar na zona habitável', () => {
  const list = [starFor('0.0.0.0.0*sol'), ...EXOPLANETS.map((e) => starFor(`0.0.0.0.0*${hostSlug(e)}`))]; for (const s of list) for (const b of systemOf(s).bodies) assert.deepEqual(contradictions(b).filter((x) => /velho|velha|novo|mar |gelo perto|água na ficha/.test(x)), [], b.id);
  const age = (k) => describeBody(systemOf(list[0]).byId.get(`0.0.0.0.0*sol/${k}`)).age; assert.equal(age('terra'), 4.54); assert.equal(age('terra-lua'), 4.51);
});
test('mundos são comuns também entre as estrelas que se veem no céu, e há sistemas enormes', () => {
  for (const id of ['0.0.0.0.0', '@m31', '@m87', '@lmc']) {
    const g = galaxyById(id), c = censusOf(g), rel = [g.R * 0.45, g.R * 0.02, 0], seen = []; c.prepare();
    for (const e of c.look(rel, 68000, Infinity).nodes) for (let i = 0; i < e.k; i++) { const s = c.star(e, i); if (s && !s.real) seen.push([s.s.L / s.rel.reduce((x, y, j) => x + (y - rel[j]) ** 2, 0), s]); }
    const top = seen.sort((a, b) => b[0] - a[0]).slice(0, 600).map((x) => systemOf(x[1])), has = top.filter((s) => s.bodies.length), huge = has.filter((s) => s.planets.length >= 9);
    assert.ok(has.length > top.length * 0.6, `${id}: ${has.length} de ${top.length} com mundos`); assert.ok(huge.length > top.length * 0.08, `${id}: ${huge.length} enormes`); assert.ok(huge.some((s) => s.belts.length >= 3) && huge.some((s) => countOf(s).moon >= 20), id);
    for (const s of huge) { assert.ok(s.bodies.length <= 400, `${s.id}: ${s.bodies.length}`); assert.equal(s.byId.size, s.bodies.length, s.id); for (const h of s.hosts) { const p = s.planets.filter((b) => b.h === h).sort((a, b) => a.orbit.a - b.orbit.a); for (let i = 1; i < p.length; i++) assert.ok(p[i - 1].orbit.a * (1 + p[i - 1].orbit.e) < p[i].orbit.a * (1 - p[i].orbit.e), `${p[i].id}: órbitas se cruzam`); } for (const b of s.bodies) assert.deepEqual(contradictions(b), [], b.id); }
  }
});
test('sistemas sorteados: repetíveis, variados e precisos longe da Terra', () => {
  for (const id of ['0.0.0.0.0', '@m31', '@m87']) {
    const c = censusOf(galaxyById(id)), kinds = new Set(); let none = 0, all = 0;
    for (let i = 1; i <= 500; i++) { const s = c.byNumber(1e6 + i * 999983); if (s.real) continue; const sys = systemOf(s); all++; if (!sys.bodies.length) { none++; continue; } assert.equal(sys.byId.size, sys.bodies.length, s.id);
      for (const b of sys.bodies) { sound(b); kinds.add(b.cls); assert.ok(b.name.length > 3); assert.ok(b.parent || b.orbit.a * (1 - b.orbit.e) > s.s.R * 0.00465, b.id); } }
    assert.ok(none > all * 0.02 && none < all * 0.25, `${none}/${all}`); assert.ok(kinds.size >= 14, `${id}: ${kinds.size}`);
  }
  const s = [...Array(40)].map((_, i) => censusOf(galaxyById('@m87')).byNumber(5e6 + i)).find((x) => systemOf(x).bodies.length), b = systemOf(s).bodies[0], r = relative(b.pos, s.pos); r.forEach((x, i) => assert.equal(x, b.d[i])); // sem perda, a 54 milhões de anos-luz
});

// ---- Placa de vídeo e carregamento ----
import { readFileSync, readdirSync } from 'node:fs';
import { Governor, NATIVE, STEPS, classifyGpu } from '../js/render/gpu.js';
test('o jogo reconhece placa dedicada, integrada e desenho por processador', () => {
  for (const [raw, name, kind] of [
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA GeForce RTX 4070', 'dedicated'],
    ['ANGLE (AMD, AMD Radeon RX 6700 XT (0x000073DF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon RX 6700 XT', 'dedicated'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD Radeon Graphics', 'integrated'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 770 (0x00004680) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel UHD Graphics 770', 'integrated'],
    ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'Intel Arc A770 Graphics', 'dedicated'],
    ['ANGLE (NVIDIA, Vulkan 1.3.242 (NVIDIA GeForce RTX 4070 (0x00002786)), NVIDIA)', 'NVIDIA GeForce RTX 4070', 'dedicated'],
    ['NVIDIA GeForce GTX 980, or similar', 'NVIDIA GeForce GTX 980', 'dedicated'], ['NVIDIA GeForce RTX 3060/PCIe/SSE2', 'NVIDIA GeForce RTX 3060', 'dedicated'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 'Apple M2', 'unknown'], ['', 'não informada', 'unknown'],
  ]) assert.deepEqual(classifyGpu(raw), { name, kind });
  assert.equal(classifyGpu('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)').kind, 'software');
  assert.equal(classifyGpu('ANGLE (Microsoft, Microsoft Basic Render Driver (0x0000008C) Direct3D11 vs_5_0 ps_5_0, D3D11)').kind, 'software');
});
test('a qualidade só cai quando a placa é o gargalo, e volta quando há folga', () => {
  const run = (q, s, dt, gpu) => { for (let t = 0; t < s; t += dt) q.tick(dt, typeof gpu === 'function' ? gpu(q) : gpu); return q; };
  const cost = (native) => (q) => native * q.scale ** 2;
  let q = run(new Governor(), 20, 1 / 20, 3); assert.equal(q.step, NATIVE); assert.ok(q.cpu < 1); // placa ociosa, processador lento
  run(q, 60, 1 / 60, 9); assert.equal(q.cpu, 1); assert.equal(q.step, NATIVE);
  q = run(new Governor(), 6, 1 / 20, 40); assert.ok(q.step < NATIVE && q.detail < 1); run(q, 400, 1 / 60, 3); assert.equal(q.detail, 1); // o detalhe também volta
  q = run(new Governor(), 60, 1 / 144, cost(2)); assert.equal(q.step, STEPS.length - 1); // placa forte: imagem maior que a tela
  q = run(new Governor(), 60, 1 / 60, null); assert.equal(q.step, NATIVE); // sem cronômetro, nunca passa da resolução nativa
  q = run(new Governor(), 10, 0.25, 220); assert.ok(q.step < NATIVE); assert.equal(run(new Governor(), 10, 0.25, null).step, NATIVE);
  q = new Governor(); for (let i = 0; i < 4; i++) q.tick(0.15, 40); assert.equal(q.step, NATIVE); // engasgos logo após carregar não contam
});
test('a página adianta o download de todos os módulos, e só dos que existem', () => {
  const list = [...readFileSync('index.html', 'utf8').matchAll(/modulepreload" href="(js\/[^"]+)"/g)].map((m) => m[1]).sort();
  const files = readdirSync('js', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath ?? f.path}/${f.name}`.replace(/\\/g, '/')).sort();
  assert.deepEqual(list, files);
});

// ---- Desvio para o vermelho ----
import { REDDEN_GLSL, lookFrom, shiftAt, tintAt } from '../js/universe/reddening.js';
test('a luz avermelha com a distância, do amarelo ao vermelho, e volta à cor original de perto', () => {
  assert.deepEqual(tintAt(3e6), [1, 1, 1]); let last = [1, 1], shift = 0;
  for (let d = 4e6; d < 9e10; d *= 1.3) { const [r, g, b] = tintAt(d), now = [g / r, b / r]; assert.ok(shiftAt(d) >= shift && now[0] <= last[0] && now[1] <= last[1] && now[1] <= now[0], String(d)); assert.ok(r >= 0.95 && r < 2.6, `${d} ${r}`); last = now; shift = shiftAt(d); }
  assert.deepEqual([2.5e6, 5e7, 3e8, 2e9, 7e9, 3e10].map(lookFrom), ['cor original', 'levemente amarelada', 'amarelada', 'alaranjada', 'laranja-avermelhada', 'vermelha']);
  const list = /\((0\.0+,[^)]*)\)/.exec(REDDEN_GLSL)[1].split(',').map(Number); assert.equal(list.length, 32); assert.ok(Math.abs(list[23] - shiftAt(2 ** 32.5)) < 1e-4); assert.ok(2 ** (21 + 31 / 2) > 9e10);
});

test('ao lado de qualquer estrela, por mais fraca que seja, o censo a encontra', () => {
  for (const id of ['@m31', '0.0.0.0.0', '@m87', '@smc']) {
    const g = galaxyById(id), c = new Census(g); c.prepare(); let far = 0;
    for (let i = 0; i < 12; i++) {
      const n = Math.floor(c.fixed + 2 + (c.last - c.fixed - 3) * ((i * 0.618034 + 0.1) % 1)), s = c.byNumber(n), r = c.look(s.rel.map((x, k) => x + (k ? 0 : 3e-6)), 68000, Infinity); assert.ok(Number.isFinite(r.faint) && r.faint < 1e9);
      if (!r.nodes.some((b) => n > b.base && n <= b.base + b.k)) far++;
    }
    assert.equal(far, 0, id);
  }
});

// ---- Estrelas duplas e buracos negros estelares ----
import { innerLimit, isco, outerLimit, pairOf } from '../js/stellar/binary.js';
import { holeCount } from '../js/stellar/census.js';
import { nameWith } from '../js/planet/system.js';
nameWith((s) => describeStar(s).name);
const AU = 63241.1, twins = (id, n, from = 1e6) => { const c = censusOf(galaxyById(id)), out = []; for (let i = 1; out.length < n && i < n * 60; i++) { const s = c.byNumber(from + i * 99991); if (s && !s.real && pairOf(s)) out.push(s); } return out; };
test('estrelas duplas: B acompanha A, o baricentro fica entre as duas e os ids levam de volta', () => {
  for (const id of ['0.0.0.0.0', '@m31', '@m87']) for (const s of twins(id, 120)) {
    const p = pairOf(s), { a, b } = p; assert.equal(a, s); assert.equal(pairOf(b), p); assert.equal(starFor(b.id), b); assert.equal(systemOf(b), systemOf(a));
    const d = Math.hypot(...relative(b.pos, a.pos)) * AU; assert.ok(d >= p.sep * (1 - p.e) * 0.999 && d <= p.sep * (1 + p.e) * 1.001, `${s.id} ${d} ${p.sep}`); assert.ok(p.sep * (1 - p.e) > (a.s.R + b.s.R) * 0.00465047, `${s.id}: as estrelas se tocam`);
    assert.ok(Math.abs(Math.hypot(...p.bary) * a.s.m - Math.hypot(...p.d.map((x, i) => x - p.bary[i])) * b.s.m) < 1e-9 * Math.hypot(...p.d) * a.s.m); // m1·r1 = m2·r2
    const [x, y] = [describeStar(a), describeStar(b)]; assert.ok(x.name.endsWith(' A') && y.name === x.name.replace(/ A$/, ' B')); const c = censusOf(a.g); assert.equal(c.byCode(x.name), a); assert.equal(c.byCode(y.name), b); assert.equal(c.byCode(x.name.replace(/ A$/, '')), a);
  }
});
test('planetas de estrelas duplas: só em órbitas estáveis, em volta de A, de B ou do baricentro', () => {
  const seen = { '': 0, B: 0, AB: 0 }; let n = 0;
  for (const id of ['0.0.0.0.0', '@m31', '@m87', '@lmc']) for (const s of twins(id, 350)) {
    const sys = systemOf(s), p = pairOf(s), m = p.a.s.m + p.b.s.m; assert.equal(sys.byId.size, sys.bodies.length, s.id); assert.doesNotMatch(sys.name, / (A|B|AB)$/);
    for (const h of sys.hosts) if (sys.planets.some((b) => b.h === h)) seen[h.key]++;
    for (const b of sys.bodies) {
      n++; sound(b); assert.deepEqual(contradictions(b), [], `${b.id} ${b.cls}`); if (b.parent) continue; const far = b.orbit.a, { key, d } = b.h;
      if (key === 'AB') assert.ok(far > p.sep * outerLimit(Math.min(p.a.s.m, p.b.s.m) / m, p.e), `${b.id} perto demais das duas`); else assert.ok(far < p.sep * innerLimit((key ? p.a : p.b).s.m / m, p.e), `${b.id} longe demais de ${key || 'A'}`);
      const r = Math.hypot(...b.d.map((x, i) => x - d[i])) * AU; assert.ok(r > far * (1 - b.orbit.e) * 0.999 && r < far * (1 + b.orbit.e) * 1.001, b.id); assert.equal(bodyById(b.id, starFor), b);
      if (b.kind === 'planet') assert.match(b.name, key === 'AB' ? / AB [a-z]$/ : key ? / B [a-z]$/ : / A [a-z]$/);
    }
  }
  assert.ok(n > 5000 && Object.values(seen).every((x) => x > 60), JSON.stringify(seen));
});
test('duplas reais: Kepler-16 b gira em torno das duas, e Sirius B está no lugar certo', () => {
  for (const [id, planets] of [['kepler16', 1], ['kepler34', 1], ['kepler35', 1], ['kepler47', 3], ['toi1338', 1], ['nnser', 2]]) { const sys = systemOf(starFor(`0.0.0.0.0*${id}`)); assert.equal(sys.planets.length, planets, id); for (const b of sys.planets) { assert.equal(b.h.key, 'AB', b.name); assert.ok(b.orbit.a > sys.pair.sep * 2.2, b.name); } }
  const s = starFor('0.0.0.0.0*sirius'), p = pairOf(s), au = Math.hypot(...relative(p.b.pos, s.pos)) * AU; assert.equal(p.b.name, 'Sirius B'); assert.ok(au > 8 && au < 32); assert.equal(starFor('0.0.0.0.0*siriusb'), p.b); assert.ok(s.pair && starFor('0.0.0.0.0*cygnusx1:b').s.kind === 'bh');
});
test('buracos negros: numeração própria, escuros, com planetas raros e gelados', () => {
  assert.ok(Math.abs(isco(0) - 3) < 1e-9 && isco(0.998) < 0.65); let all = 0, alone = 0, worlds = 0, coldest = 0, fed = 0;
  for (const id of ['0.0.0.0.0', '@m31', '@m87']) {
    const g = galaxyById(id), c = censusOf(g), total = holeCount(g); assert.ok(total > 1e6);
    for (let i = 0; i < 700; i++) {
      const n = 1 + Math.floor((total - 1) * i / 699), s = c.hole(n), d = describeStar(s); all++; assert.equal(s.number, n); assert.equal(starFor(s.id), s); assert.equal(s.s.kind, 'bh'); assert.ok(s.s.m >= 5 && s.s.m <= 45, String(s.s.m)); assert.ok(d.hole.since > 0 && s.age < 13.8);
      assert.equal(c.byCode(d.name), s); if (s.s.acc) { fed++; assert.ok(pairOf(s)); } const p = pairOf(s), sys = systemOf(s);
      for (const b of sys.bodies) { sound(b); assert.deepEqual(contradictions(b), [], `${b.id} ${b.cls}`); } if (p) continue; alone++; if (!sys.bodies.length) continue; worlds++;
      for (const b of sys.bodies) { coldest = Math.max(coldest, b.parent || b.gas ? 0 : b.T); assert.ok(b.light === 0 || b.light < 1e-9); assert.ok(b.T < (b.gas ? 240 : 90) || b.tidal > 0.3, `${b.id} ${b.cls} ${b.T}`); assert.ok(b.age < s.age - (s.age - d.hole.since) + 1e-9, 'mais velho que o colapso'); }
    }
  }
  assert.ok(worlds > alone * 0.02 && worlds < alone * 0.16, `${worlds} de ${alone}`); assert.ok(fed > 20 && fed < all * 0.2, String(fed));
  const mw = censusOf(galaxyById('0.0.0.0.0')), near = mw.nearest([20000, 0, 0], 40, true); assert.equal(near.length, 40); assert.deepEqual(near.map((s) => s.id), mw.nearest([20000, 0, 0], 4000, true).slice(0, 40).map((s) => s.id)); for (let i = 1; i < 40; i++) assert.ok(len(near[i].rel.map((x, k) => x - [20000, 0, 0][k])) >= len(near[i - 1].rel.map((x, k) => x - [20000, 0, 0][k])));
});
test('calor e aparência: rocha derretida só com vapor, planeta pequeno e jovem já tem crosta', () => {
  const c = starFor('0.0.0.0.0*1997181996') && bodyById('0.0.0.0.0*1997181996/c', starFor); assert.notEqual(c.cls, 'molten'); assert.ok(!(c.P > 0.01)); assert.ok(Math.abs(c.T - 278.5 * (c.light * (1 - c.A)) ** 0.25) < 25, String(c.T)); assert.ok(c.T > 900 && c.T < 1000, String(c.T));
  const census = censusOf(galaxyById('0.0.0.0.0')); let molten = 0, belts = 0;
  for (let i = 1; i < 6000; i++) { const s = census.byNumber(i % 2 ? i * 9973 : i * 22222221); if (!s || s.real) continue; const sys = systemOf(s); belts += sys.belts.length;
    for (const b of sys.planets) if (b.cls === 'molten') { molten++; assert.ok(b.P > 10 && b.T > 1350, `${b.id} ${b.P} ${b.T}`); } }
  assert.ok(molten > 5 && belts > 500, `${molten} ${belts}`);
});
test('acelerador: sobe aos poucos, desce na hora e nunca arremessa a nave', () => {
  const dt = 1 / 60; let p = null, t = 0; for (; t < 60 && !(p >= 3); t += dt) { const q = pace(p, 3, dt); if (p !== null) assert.ok(q - p < 0.03, 'salto'); p = q; } assert.ok(t < 1.5, 'demora demais para partir'); // do repouso ao pedido
  p = -9; t = 0; while (p < 3) { p = pace(p, 3, dt); t += dt; } assert.ok(t > 8, `doze ordens de grandeza em ${t} s`); assert.equal(pace(3, -9, dt), -9);
  let throttle = -8, speed = -10; for (let i = 0; i < 240; i++) { if (i % 6 === 0) throttle = clampThrottle(throttle + wheelStep(-100)); speed = pace(speed, throttle, dt); if (speed > -10) { speed = -10; throttle = follow(throttle, -10, dt); } } // 4 s de roda contra o limite
  assert.ok(throttle < -9.7, `acelerador escondido em ${throttle}`); for (let i = 0; i < 600; i++) speed = pace(speed, throttle, dt); assert.ok(speed < -9.7, 'arremessada ao sair do limite');
  assert.equal(follow(-12, -10, dt), -12); assert.ok(Math.abs(10 * NOTCH - 1) < 1e-9); assert.equal(wheelStep(-100), NOTCH); assert.equal(wheelStep(3, 1) < 0, true); assert.equal(wheelStep(0), 0); assert.ok(Math.abs(wheelStep(-5000)) <= NOTCH);
  for (let i = 1; i < TICKS.length; i++) { const d = TICKS[i].at - TICKS[i - 1].at; assert.ok(d > 0.1 && d < 1.3, `vão de ${d} na régua`); }
});
test('brilho de referência: nunca é infinito, nem com o céu ainda vazio', () => {
  const f = new Float32Array(100); assert.equal(ranked(f, 0, 0), 0); assert.equal(ranked(f, 100, 70), 0); f[3] = 2; f[4] = Infinity; f[5] = NaN; const one = ranked(f, 100, 70); assert.ok(one > 1.9 && one <= 2, String(one));
  for (let i = 0; i < 100; i++) f[i] = i + 1; const mid = ranked(f, 100, 50); assert.ok(mid > 48 && mid < 53, String(mid)); assert.ok(ranked(f, 100, 1) >= 99); assert.ok(Number.isFinite(ranked(f, 100, 1e9)));
});
test('estrelas: o hidrogênio diminui com a idade, e as anãs pequenas são misturadas por inteiro', () => {
  const sun = describeStar(starFor('0.0.0.0.0*sol')), get = (l, n) => l.find((x) => x[0] === n)?.[1] ?? 0; assert.ok(burnt(1, 4.57) > 0.03 && burnt(1, 4.57) < 0.055, String(burnt(1, 4.57))); assert.ok(get(sun.chem.all, 'Hidrogênio') > 0.66 && get(sun.chem.all, 'Hidrogênio') < 0.71);
  const byKind = {}, metals = [[], []];
  for (const id of ['0.0.0.0.0', '@m31', '@lmc']) { const g = galaxyById(id), c = censusOf(g), oldest = describe(g).age;
    for (let i = 1; i <= 1500; i++) { const s = c.byNumber(Math.max(1, Math.floor(c.total * (i - 0.5) / 1500))); if (!s || s.real) continue; const d = describeStar(s), { all, surface, core, mixed } = d.chem; assert.ok(s.age <= oldest + 1e-6, `${s.id} é mais velha que a galáxia`); if (!all) continue;
      assert.ok(Math.abs(all.reduce((a, x) => a + x[1], 0) - 1) < 1e-6 && all.every((x) => x[1] >= 0), s.id); const h = all[0][1]; if (s.s.kind === 'ms') assert.ok(h <= d.chem.birth + 1e-9 && h > 0.2, s.id); if (mixed) assert.equal(get(surface, 'Hidrogênio'), get(core, 'Hidrogênio'));
      if (s.s.kind === 'ms') assert.equal(d.stage === 'Pré-sequência principal', s.age < settling(s.s.m)); if (s.M0 > 0.8 && s.M0 < 1.8) (byKind[s.s.kind === 'ms' || s.s.kind === 'wd' ? s.s.kind : 'giant'] ??= []).push(h); if (id === '0.0.0.0.0' && s.region === 'old') metals[+(s.age > 9)].push(s.feh); } }
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length; assert.ok(mean(byKind.ms) > mean(byKind.giant) && mean(byKind.giant) > mean(byKind.wd), JSON.stringify(Object.entries(byKind).map(([k, l]) => [k, mean(l)]))); assert.ok(mean(byKind.wd) < 0.03);
  assert.ok(mean(metals[0]) > mean(metals[1]) + 0.15, 'as mais velhas do disco nasceram com menos metais'); for (const s of starCompass()) assert.ok(STAR_GROUPS[s.group], `${s.id} sem grupo na Bússola`);
});
test('mundos: órbitas estáveis, luas no lugar, matéria que fecha com a densidade e vida que depende do tempo', () => {
  const life = [[0, 0], [0, 0]], AUKM = 1.495979e8; assert.ok(Math.abs(solidRadius(0.0708, 'terra') / solidRadius(0.071, 'terra') - 1) < 0.01, 'degrau no raio'); assert.ok(Math.abs(solidRadius(0.0123, 'terra') - 0.2727) < 0.01, 'a Lua tem 0,27 Terra');
  for (const id of ['0.0.0.0.0', '@m31', '@m87', '@lmc']) { const c = censusOf(galaxyById(id));
    for (let i = 1; i <= 2200; i++) { const s = c.byNumber(Math.max(1, Math.floor(c.total * (i - 0.5) / 2200))); if (!s || s.real) continue; const sys = systemOf(s);
      for (const h of sys.hosts) { const l = sys.planets.filter((b) => b.h === h).sort((a, b) => a.orbit.a - b.orbit.a); for (let k = 1; k < l.length; k++) { const [a, b] = [l[k - 1], l[k]], hill = Math.cbrt((a.M + b.M) * 3.003e-6 / (3 * h.s.m)) * (a.orbit.a + b.orbit.a) / 2; assert.ok(b.orbit.a - a.orbit.a > 3.46 * hill, `${b.id}: instável`); assert.ok(a.orbit.a * (1 + a.orbit.e) < b.orbit.a * (1 - b.orbit.e), `${b.id}: órbitas se cruzam`); } }
      for (const b of sys.bodies) { const p = b.parent; if (b.gas && b.M < 100) assert.ok(b.r > solidRadius(b.M, 'terra') * 1.15, `${b.id}: gasoso compacto demais`);
        if (p) { const rAu = p.km / AUKM, hill = p.orbit.a * (1 - p.orbit.e) * Math.cbrt(p.M * 3.003e-6 / (3 * p.h.s.m)), { a, e, i: tip } = b.orbit; assert.ok(a / rAu > (b.round ? 2.44 : 1.26) * Math.cbrt(p.density / b.density), `${b.id}: dentro do limite de Roche`); assert.ok(a < hill * (tip > Math.PI / 2 ? 0.94 * (1 - 0.98 * e) : 0.49 * (1 - 0.27 * e)), `${b.id}: escaparia do planeta`); }
        else if (b.kind === 'planet' && h0(b)) assert.ok(b.orbit.a * (1 - b.orbit.e) > 2.44 * b.h.s.R * 0.00465 * Math.cbrt(1.41 * b.h.s.m / b.h.s.R ** 3 / b.density), `${b.id}: a estrela o despedaçaria`);
        if (!b.gas && b.core?.length && b.kind !== 'asteroid' && b.kind !== 'comet') { const f = (r) => b.core.reduce((t, x) => t + (r.test(x[0]) ? x[1] : 0), 0), ice = f(/Gelo|Água/), iron = f(/Ferro/), solid = 1 / (ice + iron / 7.9 + (1 - ice - iron) / (b.bulk === 'carbonia' ? 2.73 : 3.3)); assert.ok(b.density > solid * (b.M < 4e-6 ? 0.3 : 0.78), `${b.id}: ${b.density} contra ${solid}`); }
        if (b.kind === 'planet' && ['terra', 'ocean'].includes(b.cls) && b.age >= 3.8) { const k = +(b.age > 7); life[k][0]++; life[k][1] += b.bio === 2; } } } }
  const [young, old] = life.map(([n, x]) => x / n); assert.ok(old > young * 1.4, `complexa: ${young} antes e ${old} depois de 7 bilhões de anos`);
});
test('vida: abundante, mas só onde a física permite, e sem apagar a de antes', () => {
  const at = (o) => lifeOdds({ T: 288, P: 1, age: 4.5, water: 0.7, sunT: 5772, ...o }), E = at(); assert.ok(E.complex > 0.3 && E.complex < 0.9 && E.microbes >= E.complex, JSON.stringify(E));
  for (const o of [{ age: 3 }, { T: 250 }, { T: 345 }, { P: 40 }]) assert.ok(at(o).complex < 0.02, JSON.stringify(o)); assert.equal(at({ age: 1 }).microbes, 0); for (const o of [{ T: 265 }, { P: 0.1 }, { sunT: 2600 }, { sunT: 8000 }, { water: 1 }]) assert.ok(at(o).complex < E.complex, JSON.stringify(o)); assert.ok(at({ age: 8.5 }).complex > E.complex);
  const part = (b, gas) => (b.air?.find(([n]) => n === gas)?.[1] ?? 0) * b.P, breathes = (b) => part(b, 'Oxigênio') > 0.1 && part(b, 'Oxigênio') < 0.5 && part(b, 'Dióxido de carbono') < 0.03, c = censusOf(galaxyById('0.0.0.0.0')); let land = 0, green = 0, air = 0;
  for (let i = 1; i <= 3000; i++) { const s = c.byNumber(Math.floor(c.total * (i - 0.5) / 3000)); if (!s || s.real) continue; for (const b of systemOf(s).bodies) { if (b.gas) continue; assert.ok((b.bio ?? 0) >= (b.bio0 ?? 0), `${b.id}: perdeu a vida`); if (breathes(b)) { air++; assert.equal(b.bio, 2, `${b.id}: respirável sem plantas`); } if (b.cls === 'terra') { land++; green += b.bio === 2; } if (b.bio === 2) assert.ok(lookOf(b).veg > 0, `${b.id}: plantas sem cor`); } }
  assert.ok(air > 10 && green / land > 0.25 && green / land < 0.5, `${green} de ${land} com plantas, ${air} respiráveis`);
  for (const id of ['ross128/b', 'trappist1/e']) { const b = bodyById(`0.0.0.0.0*${id}`, starFor); assert.equal(b.bio, 2, id); assert.ok(lookOf(b).veg > 0, id); } // reais: se o ar se respira, há plantas
});
const h0 = (b) => b.h.s.kind !== 'bh';
test('fichas do Sistema Solar não mostram números inválidos', () => {
  const bad = (v) => (typeof v === 'number' ? Number.isNaN(v) : Array.isArray(v) && v.some(bad)); for (const b of systemOf(starFor('0.0.0.0.0*sol')).bodies) for (const [k, v] of Object.entries(describeBody(b))) assert.ok(!bad(v), `${b.id}: ${k}`);
});
test('alta velocidade: só riscam os objetos próximos, que estão passando pela nave', () => {
  const n = 1000, inverse = Float32Array.from({ length: n }, (_, i) => 1 / (i + 1)); // distâncias de 1 a 1000
  assert.equal(closeBy(inverse, 0, 0.1, 1e9), 0); assert.ok(Math.abs(closeBy(inverse, n, 0.1, 20) - 20 * PASSING) < 1e-9, 'devagar, só o que a nave alcança logo');
  for (const v of [1e3, 1e6, 1e12]) { const d = closeBy(inverse, n, 0.1, v); assert.ok(d > 95 && d < 105, `a ${v} por segundo, o alcance é ${d}`); } // por mais rápida que seja, os distantes ficam parados
});

// ---- Configurações ----
import { DETAIL, OPTIONS, PRESETS, SETTINGS_KEY, Settings, advised, clean, defaults, lighter, presetOf } from '../js/game/settings.js';
const BUDGET = +/BUDGET = (\d+)/.exec(readFileSync('js/render/stars.js', 'utf8'))[1];
const shelf = (text = null) => ({ text, getItem() { return this.text; }, setItem(k, v) { assert.equal(k, SETTINGS_KEY); this.text = v; } });
test('configurações: predefinições válidas, com "Alto" igual ao jogo original', () => {
  for (const [name, p] of Object.entries(PRESETS)) { for (const [k, v] of Object.entries(p)) assert.equal(clean(k, v), v, `${name}.${k}`); assert.equal(presetOf({ ...defaults('unknown'), ...p }), name); assert.deepEqual(Object.keys(p), Object.keys(PRESETS.high)); }
  assert.equal(presetOf(defaults('dedicated')), 'high'); assert.equal(advised('entry'), 'mid'); assert.equal(advised('integrated'), 'low'); assert.equal(advised('software'), 'low'); assert.equal(defaults('x').scale, 100);
  assert.equal(DETAIL.stars.high, BUDGET); assert.equal(DETAIL.volumes.high.steps, 1); assert.equal(DETAIL.planets.high, 1); assert.equal(DETAIL.glow.normal, 1);
  for (const k of ['stars', 'volumes', 'planets', 'glow']) assert.deepEqual(Object.keys(DETAIL[k]).sort(), [...OPTIONS[k].of].sort());
});
test('configurações: gravam, voltam, recusam lixo e só avisam do que mudou', () => {
  const s = shelf(), a = new Settings('dedicated', s), seen = []; a.on((d, keys) => seen.push(keys)); a.set({ stars: 'low' }); a.set({ stars: 'low' }); a.set({ scale: 1e9, nada: 1 }); assert.deepEqual(seen.slice(1), [['stars'], ['scale']]); assert.equal(a.data.scale, 200); assert.equal(a.preset, null);
  assert.deepEqual(new Settings('dedicated', s).data, a.data); a.use('ultra'); assert.equal(a.preset, 'ultra'); a.set({ fov: 80 }); assert.equal(a.preset, 'ultra', 'preferências não desfazem a predefinição'); a.reset(); assert.deepEqual(a.data, defaults('dedicated'));
  for (const bad of ['{quebrado', 'null', '7', '[]']) assert.deepEqual(new Settings('dedicated', shelf(bad)).data, defaults('dedicated')); const odd = new Settings('dedicated', shelf('{"scale":"x","stars":"__proto__","auto":1,"fps":61,"lang":"en","ui":103}')).data; assert.deepEqual({ ...odd, ui: 0 }, { ...defaults('dedicated'), ui: 0 }); assert.equal(odd.ui, 105);
  const blocked = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } }, b = new Settings('integrated', blocked); b.set({ ui: 120 }); assert.equal(b.data.ui, 120); assert.equal(b.data.stars, 'low');
});
test('ajuste automático: respeita o teto escolhido, o limite de quadros e a pausa após carregar', () => {
  const q = new Governor(); q.restart(NATIVE); for (let t = 0; t < 60; t += 1 / 144) q.tick(1 / 144, 2 * q.scale ** 2); assert.equal(q.step, NATIVE, 'abaixo de 100% a imagem não é ampliada');
  q.restart(NATIVE, 30); for (let t = 0; t < 30; t += 1 / 30) q.tick(1 / 30, 20); assert.equal(q.step, NATIVE, '30 quadros por escolha não são lentidão'); for (let t = 0; t < 5; t += 1 / 15) q.tick(1 / 15, 60); assert.ok(q.step < NATIVE);
  const r = new Governor(); r.rest(2); for (let i = 0; i < 11; i++) r.tick(0.15, 40); assert.equal(r.step, NATIVE, 'engasgo durante a pausa não conta');
});
