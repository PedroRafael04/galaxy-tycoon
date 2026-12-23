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
import { frame, sky } from '../js/universe/sky.js';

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
