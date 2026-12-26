// Modelos da nave, do veículo e do astronauta, montados com formas simples. x: direita, y: para cima, z: para trás. Em metros, com a origem no chão.
import * as THREE from 'three';
import { WHEEL, WHEELS } from '../flight/outing.js';

const WHITE = 0xb4b8b6, GREY = 0x7d8488, DARK = 0x24282b, BLACK = 0x0c0d0e, ORANGE = 0xd9571c, GOLD = 0xc98f2e, GLASS = 0x0b1a24;
/** Junta peças em uma malha só. Peça: [geometria, cor, brilho, luz própria, { p: lugar, r: giro, s: escala }] */
function build(parts) {
  const P = [], N = [], C = [], M = [], I = [], c = new THREE.Color(), m = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [g, color, gloss = 0.2, glow = 0, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}] of parts) {
    m.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), new THREE.Vector3(...s)); n3.getNormalMatrix(m); c.set(color); const o = P.length / 3, a = g.attributes, flip = s[0] * s[1] * s[2] < 0;
    for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z); C.push(c.r, c.g, c.b); M.push(gloss, glow); }
    const x = g.index ? [...g.index.array] : Array.from({ length: a.position.count }, (_, i) => i); for (let i = 0; i < x.length; i += 3) I.push(o + x[i], o + x[i + (flip ? 2 : 1)], o + x[i + (flip ? 1 : 2)]);
  }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['aCol', C, 3], ['aMat', M, 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n)); g.setIndex(I); return g;
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), tube = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), orb = (r, n = 20) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7)), H = Math.PI / 2;
/** Cano entre dois pontos. */
const pipe = (a, b, r, color, gloss = 0.35) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), e = new THREE.Euler().setFromQuaternion(q); return [tube(r, r, d.length(), 10), color, gloss, 0, { p: A.add(B).multiplyScalar(0.5).toArray(), r: [e.x, e.y, e.z] }]; };
/** Corpo de revolução deitado ao longo de z. pts: [z, raio] */
const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(r, z)), n);
const both = (f) => [-1, 1].flatMap(f);

export function shipModel() {
  const hull = { p: [0, 2.35, 0], r: [H, 0, 0], s: [1.22, 1, 0.88] };
  return build([
    [lathe([[-3.9, 0.02], [-3.75, 0.24], [-3.2, 0.55], [-2.3, 0.93], [-1.2, 1.18], [0, 1.32], [1.5, 1.4], [3.4, 1.4]]), WHITE, 0.45, 0, hull], [lathe([[3.4, 1.4], [3.42, 1.44], [3.75, 1.44], [3.77, 1.4]]), ORANGE, 0.35, 0, hull], [lathe([[3.77, 1.4], [5.2, 1.33], [6.1, 1.08], [6.3, 0.9], [6.32, 0]]), GREY, 0.3, 0, hull], [lathe([[-1.28, 1.17], [-1.27, 1.2], [-1.12, 1.21], [-1.11, 1.19]]), ORANGE, 0.35, 0, hull],
    [orb(1, 28), GLASS, 1, 0, { p: [0, 2.98, -1.55], s: [0.78, 0.58, 1.45] }], [box(0.07, 0.07, 2.4), GREY, 0.3, 0, { p: [0, 3.52, -1.35], r: [-0.06, 0, 0] }], [box(1.6, 0.35, 5.6), DARK, 0.15, 0, { p: [0, 1.28, 1.9] }], [box(1.1, 0.3, 3.4), GREY, 0.2, 0, { p: [0, 3.5, 2.6] }], [box(0.16, 1.5, 1.7), WHITE, 0.4, 0, { p: [0, 4.05, 4.9], r: [-0.35, 0, 0] }], [box(0.18, 0.3, 1.5), ORANGE, 0.35, 0, { p: [0, 4.7, 5.15], r: [-0.35, 0, 0] }],
    ...both((x) => [
      [box(1.5, 0.22, 2.6), WHITE, 0.4, 0, { p: [x * 1.9, 2.3, 3.5] }], [lathe([[1.6, 0.36], [1.9, 0.62], [2.6, 0.72], [4.6, 0.7], [5.5, 0.56]]), WHITE, 0.45, 0, { p: [x * 2.65, 2.3, 0], r: [H, 0, 0] }], [tube(0.36, 0.36, 0.1), BLACK, 0.5, 0, { p: [x * 2.65, 2.3, 1.64], r: [H, 0, 0] }], [lathe([[5.45, 0.5], [6.1, 0.66], [6.12, 0.6], [5.6, 0.42]]), DARK, 0.5, 0, { p: [x * 2.65, 2.3, 0], r: [H, 0, 0] }], [tube(0.42, 0.42, 0.05), 0x2b6f8c, 0.2, 0.25, { p: [x * 2.65, 2.3, 5.66], r: [H, 0, 0] }], [lathe([[2.58, 0.73], [2.6, 0.75], [2.9, 0.755], [2.92, 0.73]]), ORANGE, 0.35, 0, { p: [x * 2.65, 2.3, 0], r: [H, 0, 0] }],
      [box(1.5, 0.1, 1.1), WHITE, 0.4, 0, { p: [x * 3.75, 2.35, 4.4], r: [0, x * -0.3, x * 0.12] }], [orb(0.09, 10), x < 0 ? 0xff2a18 : 0x18ff4a, 0.2, 2.5, { p: [x * 4.5, 2.45, 4.5] }], [orb(0.13, 12), 0xfff2d0, 0.6, 3, { p: [x * 0.55, 1.85, -2.75] }], [tube(0.17, 0.17, 0.9, 14), GREY, 0.35, 0, { p: [x * 1.75, 1.75, -1] }], [tube(0.17, 0.17, 0.9, 14), GREY, 0.35, 0, { p: [x * 1.9, 1.75, 4.7] }], pipe([x * 1, 2, -1], [x * 1.75, 1.95, -1], 0.13, GREY),
    ]),
    [box(0.06, 1.35, 0.95), GREY, 0.3, 0, { p: [-1.6, 2.35, 0.9], r: [0, 0, 0.02] }], [box(0.07, 0.45, 0.4), GLASS, 0.9, 0, { p: [-1.62, 2.65, 0.9] }], [box(0.08, 0.06, 0.95), ORANGE, 0.3, 0, { p: [-1.63, 1.72, 0.9] }], // porta e escada, do lado esquerdo
    pipe([-1.62, 1.75, 0.6], [-2.15, 0.12, 0.6], 0.035, ORANGE), pipe([-1.62, 1.75, 1.2], [-2.15, 0.12, 1.2], 0.035, ORANGE), ...[0.12, 0.31, 0.5, 0.69, 0.88].map((k) => pipe([-2.15 + 0.53 * k, 0.12 + 1.63 * k, 0.6], [-2.15 + 0.53 * k, 0.12 + 1.63 * k, 1.2], 0.03, GREY)),
    pipe([0.5, 3.6, 3.6], [0.5, 4.7, 3.7], 0.025, GREY), [orb(0.06, 8), 0xffffff, 0.2, 2, { p: [0.5, 4.72, 3.7] }],
  ]);
}
/** Perna da nave, com o pé no zero. */
export const legModel = () => build([[tube(0.09, 0.09, 1.9, 14), WHITE, 0.6, 0, { p: [0, 1, 0] }], [tube(0.2, 0.44, 0.14, 20), DARK, 0.2, 0, { p: [0, 0.07, 0] }], [tube(0.44, 0.44, 0.05, 20), GREY, 0.2, 0, { p: [0, 0, 0] }]]);
export function roverModel() {
  return build([
    [box(1.25, 0.22, 3.1), GREY, 0.3, 0, { p: [0, 0.62, 0] }], [box(1.42, 0.08, 1.5), DARK, 0.15, 0, { p: [0, 0.76, 0.1] }], [box(1.35, 0.34, 0.75), WHITE, 0.4, 0, { p: [0, 0.88, -1.25], r: [0.16, 0, 0] }], [box(1.36, 0.06, 0.2), ORANGE, 0.35, 0, { p: [0, 1.06, -1.2], r: [0.16, 0, 0] }], [box(1.3, 0.5, 0.8), WHITE, 0.4, 0, { p: [0, 1, 1.2] }], [box(1.32, 0.1, 0.82), GOLD, 0.7, 0, { p: [0, 1.28, 1.2] }],
    ...both((x) => [[box(0.52, 0.1, 0.5), BLACK, 0.15, 0, { p: [x * 0.34, 0.92, 0.2] }], [box(0.52, 0.62, 0.1), BLACK, 0.15, 0, { p: [x * 0.34, 1.24, 0.5], r: [-0.15, 0, 0] }], pipe([x * 0.7, 0.75, -0.72], [x * 0.62, 1.85, -0.3], 0.03, WHITE), pipe([x * 0.62, 1.85, -0.3], [x * 0.62, 1.9, 0.75], 0.03, WHITE), pipe([x * 0.62, 1.9, 0.75], [x * 0.68, 0.9, 0.95], 0.03, WHITE), [orb(0.09, 12), 0xfff2d0, 0.6, 3, { p: [x * 0.48, 0.9, -1.62] }], [box(0.16, 0.08, 0.04), 0xff2a18, 0.2, 1.6, { p: [x * 0.5, 1.08, 1.61] }], pipe([x * 0.6, 0.62, -1.3], [x * 0.86, WHEEL, -1.3], 0.05, GREY), pipe([x * 0.6, 0.62, 0], [x * 0.86, WHEEL, 0], 0.05, GREY), pipe([x * 0.6, 0.62, 1.3], [x * 0.86, WHEEL, 1.3], 0.05, GREY)]),
    pipe([-0.62, 1.85, -0.3], [0.62, 1.85, -0.3], 0.03, WHITE), pipe([-0.62, 1.9, 0.75], [0.62, 1.9, 0.75], 0.03, WHITE), pipe([0, 0.95, -0.85], [0, 1.18, -0.5], 0.03, GREY), [box(0.4, 0.22, 0.04), GLASS, 0.9, 0.05, { p: [0, 1.22, -0.55], r: [-0.5, 0, 0] }],
    pipe([0.5, 1.3, 1.4], [0.5, 2.35, 1.4], 0.022, GREY), [lathe([[0, 0], [0.03, 0.14], [0.1, 0.26], [0.105, 0.26], [0.02, 0]]), WHITE, 0.4, 0, { p: [0.5, 2.35, 1.4], r: [0.7, 0.3, 0] }], pipe([-0.5, 1.3, 1.5], [-0.5, 2.5, 1.55], 0.012, GREY), [orb(0.035, 8), 0xff5a18, 0.2, 2.5, { p: [-0.5, 2.5, 1.55] }],
  ]);
}
/** Roda, com o eixo ao longo de x. */
export const wheelModel = () => build([[lathe([[-0.15, 0.24], [-0.15, WHEEL - 0.05], [-0.1, WHEEL], [0.1, WHEEL], [0.15, WHEEL - 0.05], [0.15, 0.24], [0.06, 0.2], [-0.06, 0.2], [-0.15, 0.24]], 26), DARK, 0.1, 0, { r: [0, 0, H] }], [tube(0.09, 0.09, 0.26, 12), GREY, 0.5, 0, { r: [0, 0, H] }], ...Array.from({ length: 6 }, (_, i) => [box(0.05, 0.42, 0.05), GREY, 0.5, 0, { r: [i * Math.PI / 6 * 1.0001, 0, 0] }]), ...Array.from({ length: 18 }, (_, i) => [box(0.29, 0.035, 0.05), BLACK, 0.1, 0, { p: [0, Math.cos(i * Math.PI / 9) * WHEEL, Math.sin(i * Math.PI / 9) * WHEEL], r: [i * Math.PI / 9, 0, 0] }])]);
/** Astronauta sentado ao volante. */
export const driverModel = () => build([[tube(0.2, 0.23, 0.55, 16), WHITE, 0.2, 0, { p: [-0.34, 1.25, 0.24], r: [-0.1, 0, 0] }], [box(0.4, 0.5, 0.2), GREY, 0.2, 0, { p: [-0.34, 1.32, 0.45], r: [-0.1, 0, 0] }], [orb(0.19, 20), WHITE, 0.6, 0, { p: [-0.34, 1.68, 0.2] }], [orb(0.165, 20), GOLD, 1, 0, { p: [-0.34, 1.69, 0.145], s: [0.95, 0.8, 1] }], ...both((x) => [pipe([-0.34 + x * 0.24, 1.45, 0.22], [-0.34 + x * 0.27, 1.2, -0.05], 0.07, WHITE, 0.2), pipe([-0.34 + x * 0.27, 1.2, -0.05], [-0.34 + x * 0.12, 1.22, -0.42], 0.06, WHITE, 0.2), pipe([-0.34 + x * 0.11, 1.02, 0.18], [-0.34 + x * 0.13, 1.02, -0.32], 0.095, WHITE, 0.2), pipe([-0.34 + x * 0.13, 1.02, -0.32], [-0.34 + x * 0.13, 0.84, -0.6], 0.08, WHITE, 0.2)]), [box(0.42, 0.06, 0.02), ORANGE, 0.3, 0, { p: [-0.34, 1.5, 0.02] }]]);

const mul = (a, b) => [0, 3, 6].flatMap((r) => [0, 1, 2].map((c) => a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]));
const axes = (right, up, fwd) => [right[0], up[0], -fwd[0], right[1], up[1], -fwd[1], right[2], up[2], -fwd[2]], at = (p, m, v) => [0, 1, 2].map((i) => p[i] + m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
let kit = null; const LEGS = [[-1.75, -1], [1.75, -1], [-1.9, 4.7], [1.9, 4.7]];
/** Peças de um passeio (js/flight/outing.js), prontas para o desenho: { geometry, at: metros, pose: giro 3 × 3, r: raio que ocupa }. @param core centro dos blocos do terreno */
export function propsOf(o, core) {
  kit ??= { ship: shipModel(), leg: legModel(), rover: roverModel(), wheel: wheelModel(), driver: driverModel() }; const c = (p) => p.map((x, i) => x - core[i]), S = axes(o.park.right, o.park.up, o.park.fwd), out = [{ geometry: kit.ship, at: c(o.park.base), pose: S, r: 7.5 }];
  LEGS.forEach(([x, z], i) => out.push({ geometry: kit.leg, at: c(at(o.park.base, S, [x, o.park.feet[i], z])), pose: S, r: 1.6 })); const r = o.rover; if (!r) return out;
  const right = unit(cross(r.fwd, r.up)), R = axes(right, r.up, cross(r.up, right)), body = { at: c(r.p), pose: R, r: 2.6 }; out.push({ geometry: kit.rover, ...body }); if (o.mode === 'rover') out.push({ geometry: kit.driver, ...body });
  WHEELS.forEach(([x, z], i) => { const a = r.roll, s = z > 1 ? -r.steer * 0.42 : z < -1 ? r.steer * 0.25 : 0, turn = [Math.cos(s), 0, Math.sin(s), 0, 1, 0, -Math.sin(s), 0, Math.cos(s)], roll = [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)]; out.push({ geometry: kit.wheel, at: c(at(r.p, R, [x, WHEEL + r.hop[i], -z])), pose: mul(R, mul(turn, roll)), r: 0.6 }); }); return out;
}
