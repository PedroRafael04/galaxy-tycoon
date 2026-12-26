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
const airy = ['sol/terra', 'sol/marte', 'sol/venus', 'sol/saturno-tita', '3452000000/h', '2912000000/i', '102000000/h'].map(body);
const at = (c, k, from = 'pos') => [0, 1, 2].map((q) => c.origin[q] + c[from][k * 3 + q]), gap = (a, b) => len(a.map((x, i) => x - b[i]));

test('pouso: em todo corpo com superfície, com ou sem ar, e nunca em gigantes gasosos', () => {
  for (const b of [...worlds, ...airy, ...rocks]) assert.ok(landable(b), b.name); for (const b of rocks) assert.equal(b.round, false); assert.ok(landable(body('sol/terra-lua')));
  for (const n of ['jupiter', 'saturno', 'urano', 'netuno']) assert.ok(!landable(body(`sol/${n}`)), n);
});
test('terreno: o mesmo corpo tem sempre o mesmo relevo, em qualquer ordem', () => {
  for (const b of [...worlds.slice(0, 4), ...rocks.slice(0, 3)]) { const a = mason(b), c = mason(b); c.build(3, 12, 7, 9); assert.deepEqual(a.build(2, 13, 4001, 2222).pos, c.build(2, 13, 4001, 2222).pos); }
});
test('terreno: blocos vizinhos têm a borda no mesmo lugar, e o bloco maior continua nos menores', () => {
  for (const b of [...worlds, ...airy, ...rocks]) {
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
  for (const b of [...worlds, ...airy, ...rocks]) {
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
test('mar: liso no nível em que o mapa o pinta, e nenhum chão fica abaixo dele', () => {
  const wide = (b, W = 64, H = 32) => { const s = groundSpec(b), data = Float32Array.from({ length: W * H }, (_, i) => (i % W < W / 2 ? 0 : 0.6)); return new Mason(makeGround(s, s.map ? { W, H, data } : null)); }; let coast = 0;
  for (const b of airy) {
    const m = wide(b), { sea, R, tall } = m.g; if (sea === -Infinity) { assert.equal(b.id.includes('/marte') || b.id.includes('/venus'), true, b.name); continue; }
    for (const [f, level, x, y] of [[0, 2, 1, 2], [2, 3, 3, 4], [4, 9, 200, 301], [1, 12, 900, 2000]]) {
      const c = m.build(f, level, x, y); let wet = 0;
      for (let k = 0; k < V * V; k++) { const p = at(c, k), h = Math.hypot(p[0], p[1], p[2] / (1 - m.g.spec.flat)) - R, w = c.wet[k]; assert.ok(h > sea - 1, `${b.name}: ${h} m`); if (w > 0) { wet++; assert.ok(Math.abs(h - sea) < 1, `${b.name}: água a ${h - sea} m do nível do mar`); } else assert.ok(Math.abs(h - sea + w * tall) < 1); }
      if (wet && wet < V * V) coast++;
    }
  }
  assert.ok(coast > 0, 'algum bloco tem litoral');
});
test('Terra: a altitude é a do mapa real', () => {
  const s = groundSpec(body('sol/terra')), h = (e) => { const g = makeGround(s, { W: 4, H: 2, data: new Float32Array(8).fill(e) }); let t = 0; for (let i = 0; i < 60; i++) { const a = i * 2.4, z = (i + 0.5) / 60; t += g.height(Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z) / 60; } return t * g.tall; };
  assert.ok(h(0) < -300, 'mar'); for (const [e, m, tol] of [[0.17, 40, 60], [0.46, 1400, 500], [0.82, 6200, 900], [0.95, 8848, 700]]) assert.ok(Math.abs(h(e) - m) < tol, `${e}: ${h(e)} m`);
});
test('ar: planeta, chão e céu usam a mesma conta, e os shaders são textos inteiros', async () => {
  const [air, planet, ground] = await Promise.all(['air', 'planet', 'terrain'].map((n) => import(`../js/render/glsl-${n}.js`)));
  for (const s of [planet.planetFrag, ground.terrainFrag, ground.coverFrag]) assert.ok(s.includes(air.AIR)); for (const s of [ground.terrainFrag, ground.coverFrag]) assert.ok(s.includes(air.DECK));
  for (const m of [air, planet, ground]) for (const [k, s] of Object.entries(m)) { assert.equal(typeof s, 'string', k); assert.ok(!s.includes('undefined'), k); for (const [a, b] of ['()', '{}', '[]']) assert.equal(s.split(a).length, s.split(b).length, `${k}: ${a}${b}`); }
});

test('a Terra não tem crateras como as da Lua, nem no mapa nem no detalhe do chão', () => {
  const spec = groundSpec(body('sol/terra')), image = { W: 4, H: 2, data: new Float32Array(8).fill(0.4) }, now = makeGround(spec, image), old = makeGround({ ...spec, look: { ...spec.look, crater: 0.5 } }, image);
  assert.equal(spec.look.crater, 0); assert.ok(groundSpec(body('sol/terra-lua')).look.crater > 0.4);
  let deep = 0; for (let i = 0; i < 4000; i++) { const x = 4e6 + i * 37, a = now.detail(x, 3e6, 3.9e6, 0).h, b = old.detail(x, 3e6, 3.9e6, 0).h; deep = Math.max(deep, a - b); }
  assert.ok(deep > 20, `sem o ajuste, haveria buracos de ${deep.toFixed(0)} m`);
});

test('o brilho entra aos poucos, sem recortar o céu do poente', () => {
  const src = readFileSync(new URL('../js/render/engine.js', import.meta.url), 'utf8'), low = +src.match(/new UnrealBloomPass\(.*?, GLOW, [\d.]+, ([\d.]+)\)/)[1], wide = +src.match(/smoothWidth\.value = ([\d.]+)/)[1];
  assert.ok(wide >= 0.4, `transição de ${wide}`); assert.ok(Math.abs(low + wide / 2 - 0.7) < 0.03, 'o meio da transição fica em 0,7: o brilho das galáxias e das estrelas é o de sempre');
});

test('visto do alto, o grão do chão da Terra não se repete a cada 1.024 metros', async () => {
  const { terrainFrag: f, rockGroundFrag: g } = await import('../js/render/glsl-terrain.js'), m = f.match(/TURN=mat3\(([^)]*)\)/)[1].split(',').map(Number), [, from, per] = f.match(/big=uReal>\.5&&s>=(\d+)\..*?if\(big\) per=(\d+)\./);
  assert.ok(from * per > 1e5, 'só se repete além do horizonte'); assert.ok(g.includes('#define uReal 0.'));
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const dot = m[a * 3] * m[b * 3] + m[a * 3 + 1] * m[b * 3 + 1] + m[a * 3 + 2] * m[b * 3 + 2]; assert.ok(Math.abs(dot - (a === b ? 1 : 0)) < 1e-9, 'TURN só gira, sem esticar'); }
});
