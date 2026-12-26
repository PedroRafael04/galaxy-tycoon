import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { galaxyById } from '../js/universe/cells.js';
import { starById } from '../js/stellar/census.js';
import { bodyById } from '../js/planet/system.js';
import { groundSpec, makeGround } from '../js/planet/ground.js';
import { deepest, GRID, Mason } from '../js/planet/chunk.js';
import { field, onGrid, scatter, stoneAt, stoneTop, STRIDE, tierLevel, TIERS } from '../js/planet/stones.js';
import { leap, Outing, pull, TALL } from '../js/flight/outing.js';
import { bumps, deck, gap, LEGS, PILOT, RAMP, reach, ROVER_PARTS, settle, SHIP_PARTS, sweep, swing, SWEEP, WHEEL, WHEELS } from '../js/flight/hull.js';
import { EYE } from '../js/flight/throttle.js';
import * as objects from '../js/render/glsl-scatter.js';
import * as terrain from '../js/render/glsl-terrain.js';

const find = (id) => starById(id, galaxyById), body = (id) => bodyById(`0.0.0.0.0*${id}`, find), len = (v) => Math.hypot(...v), V = GRID + 1;
const flat = { W: 4, H: 2, data: new Float32Array(8).fill(0.5) }, mason = (b) => { const s = groundSpec(b); return new Mason(makeGround(s, s.map ? flat : null)); };
/** Alguns blocos de cada faixa de pedras, espalhados pelo corpo. */
function* beds(id, count = 6) {
  const b = body(id), m = mason(b), deep = deepest(m.g.R);
  for (let t = 0; t < TIERS.length; t++) { const l = tierLevel(m.g.R, t), n = 2 ** l; if (l >= 0) for (let i = 0; i < count; i++) { const at = [i % 6, l, Math.floor(n * (0.11 + 0.137 * i) % n), Math.floor(n * (0.83 - 0.119 * i))], c = m.build(...at); yield { b, m, deep, t, at, c, A: scatter(m, c, ...at, deep) }; } }
}
const worlds = ['sol/marte', 'sol/terra-lua', 'sol/venus', 'sol/marte-fobos', 'sol/itokawa', '2916950428/e', '3087947521/b'];

test('pedras: o mesmo bloco tem sempre as mesmas pedras, das maiores para as menores e dentro da faixa', () => {
  let total = 0; for (const id of worlds) for (const { m, deep, t, at, c, A } of beds(id, 3)) {
    assert.deepEqual(scatter(m, c, ...at, deep), A, id); if (!A) continue; total += A.length / STRIDE; assert.ok(A.every(Number.isFinite), id);
    for (let i = 0; i < A.length; i += STRIDE) { const size = A[i + 11]; assert.ok(size >= TIERS[t].from - 1e-3 && size <= TIERS[t].to + 1e-3, `${id}: ${size} m`); if (i) assert.ok(size <= A[i - 1] + 1e-6); assert.ok(Math.abs(len(A.slice(i + 3, i + 7)) - 1) < 1e-5); assert.ok(len(A.slice(i, i + 3)) < c.rad * 1.2 + size); }
  } assert.ok(total > 1000, `${total} pedras`);
});
test('pedras: assentam no chão, com uma parte enterrada', () => {
  for (const id of ['sol/marte', 'sol/terra-lua', '2916950428/e']) for (const { m, t, c, A } of beds(id, 3)) {
    if (t || !A) continue; const up = c.origin.map((x) => x / len(c.origin)); // só no último nível a malha do bloco é o chão da tela
    for (let i = 0; i < Math.min(A.length / STRIDE, 40); i++) { const p = [A[i * STRIDE], A[i * STRIDE + 1], A[i * STRIDE + 2]], size = A[i * STRIDE + 11]; let near = Infinity; for (let k = 0; k < V * V; k++) { const d = [0, 1, 2].map((q) => c.pos[k * 3 + q] - p[q]), h = d[0] * up[0] + d[1] * up[1] + d[2] * up[2], e = Math.sqrt(Math.max(0, len(d) ** 2 - h * h)); if (e < m.g.R * 2 / 2 ** deepest(m.g.R) / GRID) near = Math.min(near, Math.abs(h)); } assert.ok(near < size + 1.5, `${id}: ${near} m do chão`); }
  }
});
test('pedras e grama: nada nasce dentro da água, e a grama só existe onde há vida', () => {
  let green = 0, dry = 0; for (const id of ['2916950428/e', '3087947521/b', 'sol/marte', 'sol/venus', 'sol/terra-lua', 'sol/saturno-tita', '3452000000/h']) for (const { b, m, deep, t, at, c, A } of beds(id, 24)) {
    const { g } = m, squash = 1 - g.spec.flat; if (A && g.sea > -Infinity) for (let i = 0; i < A.length; i += STRIDE) { const w = [0, 1, 2].map((q) => A[i + q] + c.origin[q]); assert.ok(len([w[0], w[1], w[2] / squash]) - g.R > g.sea - A[i + 11], `${id}: pedra no fundo do mar`); }
    if (t) continue; const F = field(m, c, ...at, deep); if (!F) continue; for (let k = 0; k < V * V; k++) { const w = Math.floor(F[k * 4 + 3]), over = -c.wet[k] * g.tall; assert.ok(w >= 0 && w <= 255 && Number.isFinite(F[k * 4 + 3])); if (w > 0) { green++; assert.ok(b.bio === 2, `${id}: grama sem vida`); assert.ok(over > 1, `${id}: grama na água`); } else dry++; }
  } assert.ok(green > 500 && dry > 500, `${green} com grama, ${dry} sem`);
});
test('pedras: o topo em que se pisa é a superfície da forma desenhada', () => {
  const { A } = [...beds('sol/marte', 2)].find((x) => x.A?.length > 20 * STRIDE), up = [0, 0, 1]; let hits = 0; for (let i = 0; i < 20; i++) {
    const o = i * STRIDE, p = [A[o] + 0.05 * A[o + 11], A[o + 1], A[o + 2] - 3], h = stoneTop(A, i, p, up, 12); if (h === null) continue; hits++;
    const [x, y, z, w] = A.slice(o + 3, o + 7), v = [p[0] - A[o], p[1] - A[o + 1], p[2] + h - A[o + 2]], q = [-x, -y, -z], T = [2 * (q[1] * v[2] - q[2] * v[1]), 2 * (q[2] * v[0] - q[0] * v[2]), 2 * (q[0] * v[1] - q[1] * v[0])], s = [v[0] + w * T[0] + q[1] * T[2] - q[2] * T[1], v[1] + w * T[1] + q[2] * T[0] - q[0] * T[2], v[2] + w * T[2] + q[0] * T[1] - q[1] * T[0]].map((e, k) => e / A[o + 7 + k]);
    assert.ok(Math.abs(stoneAt(...s, A[o + 10], 12) - 1) < 0.02);
  } assert.ok(hits > 15); assert.equal(stoneTop(A, 0, [A[0] + 50, A[1], A[2]], up, 12), null);
});
test('cascalho e grama: a placa lê os mesmos triângulos da colisão', () => { const { m, deep, at, c } = beds('sol/marte', 1).next().value, F = field(m, c, ...at, deep); for (const [x, y] of [[0, 0], [5, 9], [31, 31]]) assert.ok(len(onGrid(c, x, y).map((v, q) => v - F[(y * V + x) * 4 + q])) < 1e-3); });

// ---- A pé e no veículo, sobre um chão de mentira, que o teste desenha ----
const still = { x: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, R = 1e6;
/** Mundo esférico com altura h(x, z), em metros, em volta do polo. */
const ground = (h, more = () => ({})) => ({ stand: (p) => { const l = len(p), up = p.map((v) => v / l), e = 0.05, H = h(p[0], p[1]), a = (h(p[0] + e, p[1]) - H) / e, b = (h(p[0], p[1] + e) - H) / e, n = [up[0] - a, up[1] - b, up[2]], k = len(n); return { alt: l - R - H, up, normal: n.map((v) => v / k), deep: 0, stone: false, ...more(p) }; } });
const land = (g = 1, h = () => 0, more) => { const G = ground(h, more), o = new Outing({ gravity: g }, [0, 0, R + EYE + h(0, 0)], [0, 1, 0], G); return { G, o, run(s, input) { for (let t = 0; t < s; t += 1 / 60) o.step(1 / 60, { ...still, ...input }, G); return o; } }; };

test('a pé: sai em pé ao lado da nave, com o veículo perto, e volta quando está ao alcance', () => {
  const { o, G, run } = land(); assert.equal(o.mode, 'foot'); assert.ok(Math.abs(G.stand(o.p).alt) < 1e-3); assert.ok(o.toShip > 1 && o.toShip < 6); assert.ok(o.rover && o.toRover > 3 && o.toRover < 12); assert.ok(Math.abs(G.stand(o.eye).alt - TALL) < 0.03); assert.equal(o.choice, 'board');
  const [x, , f] = o.local(o.rover.p); assert.ok(gap(x, f) > 3, 'o veículo não nasce dentro da nave'); assert.ok(o.beside(o.p)[0] < 0, 'a porta do veículo fica virada para a rampa'); o.rover = null; run(9, { z: 1, boost: true }); assert.ok(o.toShip > 30, `${o.toShip}`); assert.equal(o.choice, null);
});
test('a pé: anda, corre e para no lugar', () => { for (const g of [0.0006, 0.38, 1, 2]) { const { o, run } = land(g), a = [...o.p]; run(3, { z: 1 }); const d = len(o.p.map((x, i) => x - a[i])); assert.ok(d > 6.5 && d < 8, `${d} m`); run(1, {}); const b = [...o.p]; run(1, {}); assert.ok(len(o.p.map((x, i) => x - b[i])) < 1e-2); } });
test('a pé: o pulo segue a gravidade do mundo, e ninguém entra em órbita', () => {
  for (const g of [0.0006, 0.165, 0.38, 1, 2.5]) { const { o, G, run } = land(g); let top = 0; run(1 / 60, { jump: true }); for (let i = 0; i < 1200 && o.air; i++) { run(1 / 60, {}); top = Math.max(top, G.stand(o.p).alt); } assert.ok(!o.air, `${g} g: não voltou`); assert.ok(Math.abs(top - leap(pull({ gravity: g })) ** 2 / 2 / pull({ gravity: g })) < 0.15); assert.ok(top < 6.2); }
  const high = (g) => leap(pull({ gravity: g })) ** 2 / 2 / pull({ gravity: g }); assert.ok(high(0.165) > high(0.38) && high(0.38) > high(1) && high(1) > high(2.5));
});
test('a pé: sobe degrau baixo, para no alto, não atravessa a nave e não entra em água funda', () => {
  const put = (w, x, y, fwd) => { w.o.rover = null; w.o.p = [x, y, R]; w.o.fwd = fwd; return w; }, N = [0, 1, 0], step = (h) => land(1, (x, y) => (y > 52 ? h : 0), (p) => ({ normal: p.map((v) => v / len(p)) }));
  let w = put(step(0.35), -4, 46, N); w.run(6, { z: 1 }); assert.ok(w.o.p[1] > 54); w = put(step(1.4), -4, 46, N); w.run(6, { z: 1 }); assert.ok(w.o.p[1] < 52.1);
  w = put(land(1, () => 0, (p) => ({ deep: Math.max(0, p[1] - 50) * 0.5 })), -4, 46, N); w.run(20, { z: 1 }); assert.ok(w.o.p[1] < 52.6 && w.o.p[1] > 50.5);
});
test('nave de 60 metros: passa-se por baixo do casco, e só as pernas param quem anda', () => {
  const at = (w, x, f, fwd) => { const { base, right } = w.o.park; w.o.rover = null; w.o.p = base.map((v, i) => v + right[i] * x + w.o.park.fwd[i] * f); w.o.fwd = fwd; return w; };
  let w = at(land(), -14, 5, [1, 0, 0]); w.run(12, { z: 1 }); assert.ok(w.o.local(w.o.p)[0] > 14, 'atravessa por baixo'); const [lx, lf] = LEGS[1]; w = at(land(), lx - 6, lf, [1, 0, 0]);
  for (let i = 0; i < 400; i++) { w.run(1 / 60, { z: 1 }); const [x, , f] = w.o.local(w.o.p); assert.ok(Math.hypot(x - lx, f - lf) > 1.7, 'entrou na perna'); }
  w = at(land(0.165), 0, 8, [0, 1, 0]); let top = 0; w.run(1 / 60, { jump: true }); for (let i = 0; i < 400; i++) { w.run(1 / 60, {}); top = Math.max(top, w.o.local(w.o.p)[1]); } assert.ok(top < 2.15 && top > 1, `bateu a cabeça a ${top} m`);
});
test('nave: a rampa toca o chão, e dá para subir por ela até o porão', () => {
  for (const slope of [0, 0.06, -0.06]) { const w = land(1, (x, y) => slope * (y + 15.5)), { o } = w, a = o.park.ramp, end = RAMP.f - RAMP.long * Math.cos(a) + 0.01; assert.ok(Math.abs(deck(0, end, a) - RAMP.thick) < 0.45, `ponta a ${deck(0, end, a)} m`);
    o.rover = null; o.fwd = [0, 1, 0]; w.run(9, { z: 1 }); const [x, y, f] = o.local(o.p); assert.ok(y > 3.2 && y < 4.6 && Math.abs(x) < 3 && f < RAMP.f, `parou a ${y} m`); assert.equal(o.choice, 'board'); }
});
test('nave: o casco acompanha a ladeira, e as pernas alcançam o chão', () => {
  for (const [h, name] of [[() => 0, 'plano'], [(x, y) => 0.1 * x - 0.08 * (y + 15.5), 'ladeira'], [(x, y) => Math.sin(x * 0.2) + 0.8 * Math.cos(y * 0.15), 'ondulado']]) {
    const { o, G } = land(1, h), k = o.park; LEGS.forEach(([x, f], i) => { const p = k.base.map((v, q) => v + k.right[q] * x + k.fwd[q] * f + k.up[q] * k.feet[i]); assert.ok(Math.abs(G.stand(p).alt) < 0.12, `${name}: pé a ${G.stand(p).alt} m do chão`); });
  }
  const steep = settle(LEGS.map(([x, f]) => 0.6 * f)); assert.ok(Math.hypot(steep.pitch, steep.roll) < 0.2101); assert.ok(steep.feet.every((v) => v >= -1.9 && v <= 1.6));
});
test('nave: o jato varre o lugar inteiro onde ela pousa, e nada além', () => { const F = [0, 1, 0], out = (x, f) => sweep([x, f - SWEEP.at, 0], F, SWEEP.r) > SWEEP.r; for (const [x, f] of LEGS) assert.ok(!out(x, f)); assert.ok(!out(0, -29)); assert.ok(out(40, 0) && out(0, 45)); assert.equal(bumps(0, 0, 3, 0.35), false); assert.equal(PILOT > 0, true); });
test('modelos: cada peça móvel tem a sua malha no arquivo', () => {
  for (const [file, parts] of [['nave', SHIP_PARTS], ['rover', ROVER_PARTS]]) { const b = readFileSync(new URL(`../assets/models/${file}.glb`, import.meta.url)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12))), names = new Set(j.nodes.map((n) => n.name)); for (const p of parts.slice(1)) assert.ok(names.has(p), `${file}: falta ${p}`); assert.equal(names.size, j.nodes.length);
    const mid = (n) => { const t = j.nodes.find((q) => q.name === n).matrix.slice(12, 15); return [-t[0] / 1000, -t[1] / 1000, t[2] / 1000]; }; if (file === 'nave') LEGS.forEach(([x, f], i) => { const p = mid(parts[1 + i]); assert.ok(Math.hypot(p[0] - x, p[1] - f, p[2]) < 1e-6, parts[1 + i]); }); else WHEELS.forEach(([x, f], i) => { const p = mid(parts[13 + i]); assert.ok(Math.hypot(p[0] - x, p[1] - f, p[2] - WHEEL) < 0.01, parts[13 + i]); }); }
  for (const h of [-0.2, 0, 0.26]) assert.ok(Math.abs(reach(swing(h))[1] - (h - 0.35)) < 1e-9);
});
test('veículo: dirige, freia, bate em pedra alta e só deixa sair parado', () => {
  const w = land(0.38), { o, G } = w; o.p = o.rover.p.map((x, i) => x + [0, 3, 0][i]); assert.equal(o.choice, 'drive'); assert.equal(o.act(G), 'drive'); w.run(5, { z: 1 }); assert.ok(o.speed > 11 && o.speed < 14); assert.equal(o.choice, null); assert.ok(Math.abs(G.stand(o.rover.p).alt) < 0.2);
  w.run(2, { jump: true }); assert.ok(o.speed < 0.1); assert.equal(o.act(G), 'leave'); assert.equal(o.mode, 'foot'); assert.ok(o.toRover > 0.5 && o.toRover < 2.5); assert.equal(o.choice, 'drive');
  const wall = land(1, (x) => (x > 50 ? 2 : 0), (p) => ({ stone: p[0] > 50 })); wall.o.mode = 'rover'; let far = 0; for (let i = 0; i < 480; i++) { wall.run(1 / 60, { z: 1 }); far = Math.max(far, wall.o.rover.p[0]); } assert.ok(far > 40 && far < 48, `${far}`);
});
test('veículo: não entra na nave, e a câmera dele também não', () => {
  for (const [x, f, dir] of [[0, -45, [0, 1, 0]], [-35, 0, [1, 0, 0]], [30, -20, [-1, 0, 0]], [3, 45, [0, -1, 0]]]) { const w = land(), { o } = w, { base, right, fwd } = o.park; o.rover.p = base.map((v, i) => v + right[i] * x + fwd[i] * f); o.rover.fwd = dir; o.mode = 'rover';
    for (let i = 0; i < 400; i++) { w.run(1 / 60, { z: 1 }); const [a, , b] = o.local(o.rover.p.map((v, q) => v + o.rover.fwd[q] * 3.5)); assert.ok(gap(a, b) > 0, `entrou no casco em ${a}, ${b}`); } }
  const w = land(), { o } = w, { base, right, fwd } = o.park; o.rover.p = base.map((v, i) => v + right[i] * 26); o.rover.fwd = right; o.mode = 'rover'; for (let i = 0; i < 60; i++) { w.run(1 / 60, {}); const [x, y, f] = o.local(o.eye); assert.ok(!(y > 2.6 && y < 14 && gap(x, f) === 0), 'câmera dentro do casco'); } assert.ok(fwd);
});
test('fora da nave: a gravação devolve o jogador e o veículo ao mesmo lugar, e dados estragados não quebram nada', () => {
  const w = land(), { o, G } = w, eye = land(), { base, right, fwd } = eye.o.park, old = (x, f) => base.map((v, i) => v + right[i] * x + fwd[i] * f); eye.o.restore({ mode: 'rover', p: old(6.6, 15.5), fwd: [0, 1, 0], rover: { p: old(6.6, 15.5), fwd: [0, 1, 0] } }, G); { const [x, , f] = eye.o.local(eye.o.rover.p); assert.ok(gap(x, f) > 3, 'partida antiga, com o veículo onde hoje está o casco'); } w.run(4, { z: 1, x: 0.3 }); const s = JSON.parse(JSON.stringify(o.save())), back = land().o.restore(s, G); assert.ok(len(back.p.map((x, i) => x - o.p[i])) < 0.01); assert.ok(len(back.rover.p.map((x, i) => x - o.rover.p[i])) < 0.01); assert.equal(back.mode, 'foot');
  for (const bad of [{}, { p: null, fwd: 3 }, { p: [NaN, 0, 0], fwd: [1, 0, 0] }, { mode: 'rover', p: [1, 2, 3], fwd: [0, 1, 0] }]) { const q = land().o.restore(bad, G); assert.ok(q.p.every(Number.isFinite) && q.eye.every(Number.isFinite)); }
});

test('shaders: nenhum comentário esconde código, e nada sobra da montagem', () => {
  for (const f of readdirSync(new URL('../js/render/', import.meta.url)).filter((n) => /^glsl-.*\.js$/.test(n))) readFileSync(new URL(`../js/render/${f}`, import.meta.url), 'utf8').split(/\r?\n/).forEach((l, i) => { const at = l.search(/(^|[^:'"`])\/\//); if (at >= 0) assert.ok(!/[\w\])]\s*[-+*/]?=[^=;]+;|;\s*\}|\)\s*;/.test(l.slice(at + 2).replace(/^\/+/, '')), `${f}:${i + 1}: código depois de //`); }); // em uma linha só, o // engole o resto do shader
  const all = [...Object.values(objects.objectFrag).flatMap((o) => Object.values(o)), ...['ball', 'rock', 'cast'].flatMap((m) => [objects.stoneVert(m), objects.pebbleVert(m), objects.hullVert(m)]), objects.grassVert, objects.grassFrag, objects.castFrag];
  for (const s of all) { assert.ok(!/undefined|\[object|\$\{|\/\/@object/.test(s)); assert.equal(s.split('{').length, s.split('}').length); } for (const s of [objects.grassVert, ...['ball', 'rock', 'cast'].map(objects.stoneVert)]) assert.ok(!/shadowAt\(/.test(s)); // comparar o mapa de sombra no vértice derruba o driver no Direct3D
  assert.ok(terrain.SHADOW.includes('sampler2DShadow'));
});

test('relevo: nenhuma ponta fura a barriga da nave, e a altura é medida na vertical dela', async () => {
  const { BELLY, KEEL, LEGS, plumb, settle } = await import('../js/flight/hull.js');
  for (let i = 0; i < KEEL.length; i++) for (const top of [0, 2, 5, 9]) {
    const under = KEEL.map((_, j) => (j === i ? top : 0)), q = settle(LEGS.map(() => 0), under), gap = q.lift + q.pitch * KEEL[i][1] + q.roll * KEEL[i][0] + BELLY - top;
    assert.ok(gap >= 0.59, `sobra ${gap.toFixed(2)} m sobre uma ponta de ${top} m`);
  }
  const R = 80, ball = { stand: (p) => ({ alt: Math.hypot(...p) - R }) }; // asteroide redondo de 160 metros
  for (const x of [0, 10, 25]) { const h = plumb(ball, [x, R, 0], [0, 1, 0]); assert.ok(Math.abs(Math.hypot(x, R + h) - R) < 0.3, `a ${x} m do centro, errou ${(Math.hypot(x, R + h) - R).toFixed(2)} m`); }
});
