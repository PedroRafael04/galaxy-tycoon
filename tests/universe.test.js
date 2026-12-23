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
