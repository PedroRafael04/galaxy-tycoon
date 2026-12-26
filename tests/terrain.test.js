import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { galaxyById } from '../js/universe/cells.js';
import { starById } from '../js/stellar/census.js';
import { bodyById } from '../js/planet/system.js';
import { groundSpec, landable, makeGround } from '../js/planet/ground.js';
import { rockShape, rockSpec, rockUp } from '../js/planet/rock.js';
import { deepest, faceDir, faceOf, GRID, hitGrid, Mason, sideOf } from '../js/planet/chunk.js';
import { angleOf, axesOf, setAngle, SPIN, toBody, toSpace, turnOf } from '../js/planet/spin.js';
import { EYE, groundCap, LIFT, sinkRate } from '../js/flight/throttle.js';
import { LY_M, SPEED_MIN } from '../js/config.js';

const find = (id) => starById(id, galaxyById), body = (id) => bodyById(`0.0.0.0.0*${id}`, find), len = (v) => Math.hypot(...v), V = GRID + 1;
const flat = { W: 4, H: 2, data: new Float32Array(8).fill(0.5) }, mason = (b) => { const s = groundSpec(b); return new Mason(makeGround(s, s.map ? flat : null)); };
const worlds = ['sol/mercurio', 'sol/ceres', 'sol/plutao', '252000000/d', '6252000000/d', '16252000000/d-1', '1452000000/h-2'].map(body);
const rocks = ['sol/marte-fobos', 'sol/itokawa', 'sol/kleopatra', 'sol/eros', '1452000000/h-7', '2252000000/hb329'].map(body);
const at = (c, k, from = 'pos') => [0, 1, 2].map((q) => c.origin[q] + c[from][k * 3 + q]), gap = (a, b) => len(a.map((x, i) => x - b[i]));

test('pouso: só em corpos sólidos e sem ar, redondos ou irregulares', () => {
  for (const b of [...worlds, ...rocks]) assert.ok(landable(b), b.name); for (const b of rocks) assert.equal(b.round, false); assert.ok(landable(body('sol/terra-lua')));
  for (const n of ['terra', 'venus', 'marte', 'jupiter', 'saturno-tita']) assert.ok(!landable(body(`sol/${n}`)), n);
});
test('terreno: o mesmo corpo tem sempre o mesmo relevo, em qualquer ordem', () => {
  for (const b of [...worlds.slice(0, 4), ...rocks.slice(0, 3)]) { const a = mason(b), c = mason(b); c.build(3, 12, 7, 9); assert.deepEqual(a.build(2, 13, 4001, 2222).pos, c.build(2, 13, 4001, 2222).pos); }
});
test('terreno: blocos vizinhos têm a borda no mesmo lugar, e o bloco maior continua nos menores', () => {
  for (const b of [...worlds, ...rocks]) {
    const m = mason(b), deep = deepest(m.g.R); for (const level of [3, 9, deep].filter((l) => l <= Math.max(3, deep))) {
      const n = 2 ** level, x = Math.floor(n * 0.37), y = Math.floor(n * 0.61), a = m.build(2, level, x, y), r = m.build(2, level, x + 1, y), tol = Math.max(2e-3, sideOf(m.g.R, level) * 1e-6);
      for (let j = 0; j < V; j++) for (const from of ['pos', 'low']) assert.ok(gap(at(a, j * V + GRID, from), at(r, j * V, from)) < tol, `${b.name}, nível ${level}: borda aberta`);
      const p = m.build(2, level - 1, x >> 1, y >> 1), ox = (x & 1) * GRID / 2, oy = (y & 1) * GRID / 2; // a malha de transição do bloco é a do bloco maior
      for (let j = 0; j < V; j += 2) for (let i = 0; i < V; i += 2) assert.ok(gap(at(a, j * V + i, 'low'), at(p, (oy + j / 2) * V + ox + i / 2)) < tol, `${b.name}, nível ${level}: salto ao trocar de nível`);
    }
  }
});
test('terreno: a face e a posição de uma direção voltam a ela', () => {
  for (let f = 0; f < 6; f++) for (const [u, v] of [[0.3, -0.8], [-0.99, 0.5], [0, 0]]) { const s = faceOf(faceDir(f, u, v)); assert.equal(s.f, f); assert.ok(Math.abs(s.u - u) < 1e-9 && Math.abs(s.v - v) < 1e-9); }
});
test('colisão: usa os mesmos triângulos que estão na tela', () => {
  for (const b of [...worlds, ...rocks]) {
    const m = mason(b), level = deepest(m.g.R), n = 2 ** level, c = m.build(0, level, n >> 1, n >> 2);
    for (const [i, j, s, t] of [[3, 5, 0.6, 0.2], [20, 9, 0.1, 0.7], [31, 31, 0.5, 0.4]]) for (const mix of [0, 0.4, 1]) {
      const k = j * V + i, P = (o) => at(c, o).map((x, q) => x + (c.low[o * 3 + q] - c.pos[o * 3 + q]) * mix), A = P(k), D = P(k + V + 1), B = s > t ? P(k + 1) : P(k + V), [wb, wd] = s > t ? [s - t, t] : [t - s, s], p = A.map((x, q) => x * (1 - wb - wd) + B[q] * wb + D[q] * wd), l = len(p), h = hitGrid(c, i, j, p.map((x) => x / l), mix);
      assert.ok(Math.abs(h.r - l) < 2e-3, `${b.name}: ${h.r - l} m`); assert.ok(h.n.reduce((e, x, q) => e + x * p[q] / l, 0) > (b.round === false ? 0 : 0.3), 'a normal aponta para fora');
    }
  }
});
test('rochas: o chão fica na superfície da forma desenhada pela placa, e em todas as direções há chão', () => {
  for (const b of rocks) {
    const { rock, spec: { rock: s } } = mason(b).g; let off = 0; const N = 400;
    for (let i = 0; i < N; i++) { const z = 1 - 2 * (i + 0.5) / N, a = i * 2.399963, q = Math.sqrt(1 - z * z), d = [q * Math.cos(a), q * Math.sin(a), z], r = rock.reach(...d), p = d.map((x, k) => s.C[k] + x * r); assert.ok(r > 0.03 && r < 1.4, `${b.name}: raio ${r}`); if (Math.abs(rock.rock(...p, 3)) > 0.03) off++; }
    assert.ok(off < N * 0.02, `${b.name}: ${off} pontos fora da forma`); assert.ok(rockShape(s)(...s.C) <= 0, `${b.name}: o ponto de onde se mede o chão está dentro`);
  }
});
test('rochas: "para cima" sai do chão, inclusive nas pontas de um corpo comprido', () => {
  for (const b of rocks) { const s = rockSpec(b), up = rockUp(s), shape = rockShape(s); for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0, 0.8]]) { let t = 1.6, p; do { t -= 0.005; p = d.map((x, i) => s.C[i] + x * t); } while (shape(...p) > 0); const u = up(...p); assert.ok(Math.abs(len(u) - 1) < 1e-9); assert.ok(shape(...p.map((x, i) => x + u[i] * 0.02)) > shape(...p), b.name); } }
});
test('rochas: as contas da forma são as mesmas no processador e na placa', () => {
  const gpu = readFileSync(new URL('../js/render/glsl-planet.js', import.meta.url), 'utf8'); // quem mudar uma precisa mudar a outra
  for (const k of ['.62-.1*uBilobe', '.43*uAx.z*smoothstep(.7,.95,uBilobe)', '(fbm(q,3)-.5)*.42*uRough', '(fbm(q*4.3,oct)-.5)*.09*(.4+uRough)', 'f=2.1;', 'f*=2.05', 'min(.85,.5*uCrater)', 'p*17.+uSeed']) assert.ok(gpu.includes(k), k);
});
test('rotação: 60 vezes mais rápida no alto, real perto do chão, e o ponto pousado volta ao mesmo lugar', () => {
  const b = worlds[0], v = [0.3, -0.5, 0.8]; assert.ok(Math.abs(turnOf(b, 1) / turnOf(b, 1, 1) - SPIN) < 1e-6);
  setAngle(b, 1.234); const m = axesOf(b); assert.equal(angleOf(b), 1.234); assert.ok(gap(toSpace(m, toBody(m, v)), v) < 1e-12); setAngle(b, NaN); assert.equal(angleOf(b), 1.234, 'save estragado não gira o mundo'); setAngle(b, 0);
});
test('perto do chão: a descida desacelera, a nave para no toque e consegue sair', () => {
  let alt = 5e5, t = 0; while (alt > EYE + 0.5 && t < 60) { alt -= groundCap(alt, 1) / 120; t += 1 / 120; assert.ok(alt > EYE, 'atravessou o chão'); } assert.ok(t < 20, `${t} s`);
  let gap = 5e4; t = 0; while (gap > 0.02 && t < 60) { gap -= Math.min(gap, sinkRate(gap) / 120); t += 1 / 120; } assert.ok(t < 20, `pouso em ${t} s`);
  assert.ok(groundCap(EYE, -1) >= 50, 'decolar não é preso pelo limite'); assert.ok(10 ** SPEED_MIN * LY_M <= 1.001 && LIFT * LY_M > 10);
});
