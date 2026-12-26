// O que mantém o jogo de pé em uma placa de vídeo fraca: shaders que o compilador aguenta, leituras que não esperam e a qualidade certa para cada placa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Governor, NATIVE, readLater, tierOf } from '../js/render/gpu.js';
import { PRESETS, defaults, lighter, presetOf } from '../js/game/settings.js';
import * as planet from '../js/render/glsl-planet.js';

const file = (p) => readFileSync(new URL(`../js/${p}`, import.meta.url), 'utf8');

test('placas de entrada são reconhecidas e começam no Médio; as de jogo continuam no Alto', () => {
  const tier = (name, kind = 'dedicated') => tierOf({ name, kind });
  for (const n of ['NVIDIA GeForce MX450', 'NVIDIA GeForce MX150', 'NVIDIA GeForce GT 1030', 'NVIDIA GeForce GTX 1050 Ti', 'NVIDIA T500']) assert.equal(tier(n), 'entry', n);
  for (const n of ['NVIDIA GeForce RTX 4060 Ti', 'AMD Radeon RX 7600', 'NVIDIA GeForce GTX 1660', 'NVIDIA GeForce GTX 1080', 'AMD Radeon RX 6700 XT', 'Intel Arc A770 Graphics', 'NVIDIA GeForce RTX 5050']) assert.equal(tier(n), 'dedicated', n);
  assert.equal(tier('Intel Iris Xe Graphics', 'integrated'), 'integrated'); assert.equal(presetOf(defaults(tier('NVIDIA GeForce MX450'))), 'mid'); assert.equal(presetOf(defaults(tier('AMD Radeon RX 7600'))), 'high');
});
test('depois de uma queda do WebGL, a qualidade desce um nível por vez, até o Baixo', () => {
  const of = (p) => ({ ...defaults('dedicated'), ...PRESETS[p] }); assert.equal(lighter(of('ultra')), 'high'); assert.equal(lighter(of('high')), 'mid'); assert.equal(lighter(of('mid')), 'low'); assert.equal(lighter(of('low')), null); assert.equal(lighter({ ...of('high'), scale: 95 }), 'low');
});
test('ajuste automático: com a placa muito acima do tempo, desce dois degraus de uma vez', () => {
  const drop = (gpu) => { const q = new Governor(); for (let i = 0; i < 200 && !q.tick(1 / 20, gpu); i++); return NATIVE - q.step; }; assert.equal(drop(50), 2); assert.equal(drop(20), 1);
});
test('os mapas de planetas saem em uma imagem só; quem separa em três não calcula nada', () => {
  const outs = (s) => s.match(/\bout\s+u?vec4\b/g)?.length ?? 0; for (const k of ['solidFrag', 'deckFrag', 'gasFrag']) assert.equal(outs(planet[k]), 1, k); // com mais de uma saída, o navegador compila tudo de novo no primeiro uso, e a placa trava
  assert.equal(outs(planet.joinFrag), 3); assert.ok(!/\bfor\b|fbm|n3\(/.test(planet.joinFrag));
});
test('laços dos shaders pesados têm limite que o compilador não conhece, para não serem desenrolados', () => {
  for (const k of ['solidFrag', 'deckFrag', 'gasFrag']) { const loops = planet[k].match(/for\(int [^{]*?\)/g) ?? []; assert.ok(loops.length, k); assert.ok(loops.filter((l) => l.includes('uNil')).length >= 3, k); }
  const all = readdirSync(new URL('../js/render', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => file(`render/${f}`)).join('\n'); assert.ok(!/uNil\s*[:.]/.test(all), 'uNil vale sempre 0: ninguém pode defini-lo');
});
test('nenhuma leitura da placa espera por ela', () => { for (const f of readdirSync(new URL('../js/render', import.meta.url)).filter((x) => x.endsWith('.js') && x !== 'terrain-worker.js')) assert.ok(!/readRenderTargetPixels|getImageData/.test(file(`render/${f}`)), f); });

/** Placa de mentira: `state` diz como está a cerca de sincronismo. */
const fake = (box) => ({ log: [], createBuffer() { return {}; }, bindBuffer(t, b) { this.bound = b; }, bufferData() {}, readPixels() {}, fenceSync: () => ({}), flush() {}, isContextLost: () => box.lost ?? false, clientWaitSync: () => box.state, deleteSync() {}, deleteBuffer() { box.freed = true; }, getBufferSubData(t, o, out) { out.fill(7); }, TIMEOUT_EXPIRED: 1, WAIT_FAILED: 2, PIXEL_PACK_BUFFER: 3 });
test('leitura sem espera: entrega quando a placa termina, falha se o WebGL cair e não deixa nada ligado', async () => {
  const box = { state: 1 }, gl = fake(box), p = readLater(gl, 1, 1, 0, new Uint8Array(4)); assert.equal(gl.bound, null); let done = false; p.then(() => { done = true; }); await new Promise((r) => setTimeout(r, 40)); assert.equal(done, false); box.state = 0; assert.deepEqual([...await p], [7, 7, 7, 7]); assert.equal(gl.bound, null); assert.ok(box.freed);
  const bad = { state: 1 }, q = readLater(fake(bad), 1, 1, 0, new Uint8Array(4)); bad.lost = true; await assert.rejects(q);
});
