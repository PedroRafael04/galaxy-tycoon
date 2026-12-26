import test from 'node:test';
import assert from 'node:assert/strict';
import { galaxyById } from '../js/universe/cells.js';
import { starById } from '../js/stellar/census.js';
import { bodyById } from '../js/planet/system.js';
import { ALL, MOST, swell, wavesAt } from '../js/planet/waves.js';
import { airTemp, BROKEN, fallSpeed, FULL, GAS, hoverOf, layerOf, snowAt, THIN, weatherOf } from '../js/planet/weather.js';
import { LY_M } from '../js/config.js';
import { readFileSync } from 'node:fs';
import { deckFrag, joinFrag, planetFrag } from '../js/render/glsl-planet.js';
import * as clouds from '../js/render/glsl-clouds.js';
import * as terrain from '../js/render/glsl-terrain.js';

const body = (id) => bodyById(`0.0.0.0.0*${id}`, (s) => starById(s, galaxyById)), unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const spots = Array.from({ length: 200 }, (_, i) => { const z = 1 - (i + 0.5) / 100, a = i * 2.39996, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; });

test('mar: as ondas se repetem sem emenda a cada 1.024 metros, em qualquer lugar do mundo', () => {
  for (const up of spots.slice(0, 40)) { const l = wavesAt(up, 1234.5, 9.81, 1), p = up.map((x) => x * 6371e3), a = swell(l, p).h; for (let i = 0; i < 3; i++) { const q = [...p]; q[i] += 1024 * 3; assert.ok(Math.abs(swell(l, q).h - a) < 1e-6); } }
});
test('mar: há ondas em todo lugar, sem passar do limite da placa, e nenhuma some de repente', () => {
  for (const up of spots) {
    const l = wavesAt(up, 50, 9.81, 1); assert.ok(l.length >= 12 && l.length <= MOST, `${l.length} ondas`); const high = Math.sqrt(l.reduce((s, w) => s + w.a ** 2, 0)); assert.ok(high > 0.5 && high < 3.5, `altura ${high}`);
    const next = wavesAt(unit([up[0] + 1e-4, up[1], up[2] - 1e-4]), 50, 9.81, 1), key = (w) => w.k.join(); // 600 metros adiante, na Terra
    for (const w of l) assert.ok(Math.abs((next.find((x) => key(x) === key(w))?.a ?? 0) - w.a) < 0.01);
  }
  assert.equal(new Set(ALL.map((w) => w.k.join())).size, ALL.length);
});
test('mar: a inclinação é a derivada da altura, e tempestades levantam ondas maiores', () => {
  const up = unit([0.3, -0.5, 0.8]), l = wavesAt(up, 9, 9.81, 1), p = up.map((x) => x * 1000), { h, g } = swell(l, p), e = 1e-3; for (let i = 0; i < 3; i++) { const q = [...p]; q[i] += e; assert.ok(Math.abs((swell(l, q).h - h) / e - g[i]) < 1e-3); }
  const size = (f) => Math.max(...wavesAt(up, 9, 9.81, f).map((w) => w.a)); assert.ok(size(2) > size(1) * 1.8 && size(0.3) < size(1) * 0.5);
});
test('nuvens: a camada de cada mundo cabe no ar dele, e só existe onde há ar', () => {
  for (const id of ['sol/terra-lua', 'sol/mercurio', 'sol/itokawa', 'sol/plutao']) assert.equal(weatherOf(body(id)), null, id);
  const E = layerOf(body('sol/terra')); assert.ok(E.base > 1000 && E.base < 3000 && E.top > 9000 && E.top < 16000); assert.equal(layerOf(body('sol/venus')).kind, FULL); assert.equal(layerOf(body('sol/marte')).kind, THIN);
  for (const n of ['sol/terra', 'sol/venus', 'sol/marte', 'sol/saturno-tita', 'sol/jupiter', 'sol/netuno', '3452000000/h', '681000000/f', '16252000000/d']) { const l = layerOf(body(n)); assert.ok(l.top > l.base && l.range > 0 && l.range <= body(n).R * LY_M * 0.3 && l.sigma > 0, n); }
});
test('gigantes gasosos: a nave flutua dentro da camada, acima do ponto mais baixo a que chega', () => {
  for (const n of ['jupiter', 'saturno', 'urano', 'netuno']) { const b = body(`sol/${n}`), l = layerOf(b), h = hoverOf(b); assert.equal(l.kind, GAS); assert.ok(h.floor > 0 && h.rest > h.floor && h.rest < l.top, n); }
});
test('tempo: cada mundo recebe o que o ar e a temperatura dele permitem', () => {
  const kind = (n) => weatherOf(body(n))?.fall; assert.equal(kind('sol/terra'), 'water'); assert.equal(kind('sol/marte'), 'dust'); assert.equal(kind('sol/venus'), 'acid'); assert.equal(kind('sol/saturno-tita'), 'methane'); assert.equal(kind('681000000/f'), 'ash'); assert.equal(weatherOf(body('sol/marte')).bolts, 0);
  const T = body('sol/terra'); assert.ok(snowAt(T, 0, 0) < 0.01 && snowAt(T, 0.98, 0) > 0.9 && snowAt(T, 0, 7000) > 0.9); assert.ok(airTemp(T, 0) > 290 && airTemp(T, 1) < 270); assert.ok(fallSpeed(T, 'water', 0) > 5 && fallSpeed(T, 'water', 1) < 2);
  assert.ok(fallSpeed(body('sol/saturno-tita'), 'methane') < 3); // gravidade fraca e ar denso: as gotas caem devagar
});
test('nuvens: três alturas só onde elas são separadas, e o mapa a mais chega a todos os shaders que o leem', () => {
  for (const [id, kind] of [['sol/terra', BROKEN], ['sol/marte', THIN], ['sol/venus', FULL], ['sol/jupiter', GAS]]) assert.equal(layerOf(body(id)).kind, kind, id);
  assert.match(joinFrag, /layout\(location=2\) out vec4 o2/); assert.match(deckFrag, /raw=uvec4\(byte4\(vec4\(tiers,cl\)\)/); for (const [k, s] of Object.entries({ planetFrag, coverFrag: terrain.coverFrag, weatherFrag: clouds.weatherFrag, cloudFrag: clouds.cloudFrag })) assert.match(s, /uniform sampler2D [^;]*\buT2\b/, k);
  for (const f of ['clouds', 'terrain', 'planets']) for (const u of ['uDeckH', 'uHighH', 'uT2']) assert.ok(readFileSync(new URL(`../js/render/${f}.js`, import.meta.url), 'utf8').includes(u), `${f}.js sem ${u}`);
});
test('nuvens: o véu alto é calculado fora de qualquer if, que derruba o compilador da placa', () => {
  const line = clouds.cloudFrag.split('\n').filter((l) => /=cirrus\(o,d,uAlt/.test(l)); assert.equal(line.length, 1); assert.match(line[0], /^\s*\{ float t; vec4 h=cirrus\(/);
});
test('nuvens e mar: os shaders chegam inteiros, sem sobras da montagem', () => { for (const m of [clouds, terrain]) for (const [k, s] of Object.entries(m)) { assert.ok(s.trimEnd().endsWith('}') && s.length > 60, k); assert.ok(!/undefined|\[object|\$\{/.test(s), k); assert.equal(s.split('{').length, s.split('}').length, k); } });
