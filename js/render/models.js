// Nave e veículo: lê os arquivos GLB de assets/models/ e junta cada um em uma malha só, desenhada de uma vez. x: direita, y: para cima, z: para trás.
// As peças móveis (pernas, rampa, braços e rodas) levam o número delas em `aPart`, e a placa gira cada uma com a pose que `propsOf` calcula.
import * as THREE from 'three';
import { ARMS, BELLY, LEGS, PARTS, RAMP, reach, ROVER_PARTS, SHIP_PARTS, swing, WHEELS } from '../flight/hull.js';

/** Brilho do material e luz própria, pelo nome da peça. O que não está aqui segue a cor. */
const LOOK = [
  [/^ponte_vidro|^cabine_vidro/, 1, 0], [/^farois/, 0.6, 3], [/^luz_(bom|esti)bordo/, 0.2, 2.6], [/^luz_popa/, 0.3, 1.6], [/^janelas/, 0.6, 1.3], [/^nucleo_luz/, 0.3, 1.8], [/^anel_luz/, 0.3, 1.3], [/^bocal_luz/, 0.3, 1.2],
  [/^celulas/, 0.6, 0.5], [/^sensores|^vigias/, 0.9, 0.35], [/^pneu/, 0.05, 0], [/^bocal|^motores|^perna|^roda|^cobre|^tubos|^guindaste|^braco/, 0.28, 0], [/^radiadores|^grade/, 0.06, 0],
];
const lookOf = (name, [r, g, b]) => { const f = LOOK.find(([k]) => k.test(name)); return f ? [f[1], f[2]] : [r + g + b > 1.4 || r > g * 2 ? 0.16 : 0.08, 0]; };
/** A que peça móvel pertence um nó do arquivo. Pneu, aro e calota giram juntos. */
const partOf = (name, parts) => Math.max(0, parts.indexOf(name.replace(/^(pneu|calota)_/, 'roda_')));

/** Um arquivo GLB em uma malha só. @param data o arquivo @param parts nomes das peças móveis */
export function assemble(data, parts) {
  const view = new DataView(data), size = view.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, size))), start = 28 + size; if (view.getUint32(0, true) !== 0x46546c67) throw new Error('arquivo de modelo inválido');
  const read = (i) => { const a = j.accessors[i], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], n = a.count * (a.type === 'VEC3' ? 3 : 1), at = start + (j.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(data.slice(at, at + n * T.BYTES_PER_ELEMENT)); };
  const count = (k) => j.nodes.reduce((s, n) => s + (n.mesh === undefined ? 0 : j.meshes[n.mesh].primitives.reduce((t, p) => t + j.accessors[k(p)].count, 0)), 0), V = count((p) => p.attributes.POSITION), out = { position: [3], normal: [3], aCol: [3], aMat: [2], aPart: [1] }, index = new Uint32Array(count((p) => p.indices)); for (const a of Object.values(out)) a.push(new Float32Array(V * a[0]));
  const v = new THREE.Vector3(), whole = new THREE.Matrix4(), m = new THREE.Matrix4(), turn = new THREE.Matrix3(), own = (n) => (n.matrix ? m.fromArray(n.matrix) : m.identity()); let o = 0, w = 0;
  const visit = (id, from) => { const n = j.nodes[id], part = partOf(n.name ?? '', parts), all = from.clone(); if (part) { whole.copy(from).setPosition(0, 0, 0); } else { all.multiply(own(n)); whole.copy(all); } /* a peça móvel fica com a origem no eixo dela, sem o giro que tinha no arquivo */ turn.getNormalMatrix(whole);
    for (const p of n.mesh === undefined ? [] : j.meshes[n.mesh].primitives) {
      const P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL), I = read(p.indices), hue = j.materials[p.material].pbrMetallicRoughness.baseColorFactor.slice(0, 3), look = lookOf(n.name, hue), dim = look[1] ? 1 : 1 - 0.55 * (hue[0] * 0.3 + hue[1] * 0.6 + hue[2] * 0.1), c = hue.map((x) => x * dim); // sob o Sol do jogo, o branco do arquivo estouraria
      for (let i = 0; i < I.length; i++) index[w++] = o + I[i]; for (let i = 0; i < P.length; i += 3, o++) { v.fromArray(P, i).applyMatrix4(whole).toArray(out.position[1], o * 3); v.fromArray(N, i).applyMatrix3(turn).normalize().toArray(out.normal[1], o * 3); out.aCol[1].set(c, o * 3); out.aMat[1].set(look, o * 2); out.aPart[1][o] = part; }
    } for (const k of n.children ?? []) visit(k, all); };
  for (const id of j.scenes[j.scene ?? 0].nodes) visit(id, new THREE.Matrix4());
  const g = new THREE.BufferGeometry(); for (const [k, [n, a]] of Object.entries(out)) g.setAttribute(k, new THREE.BufferAttribute(a, n)); g.setIndex(new THREE.BufferAttribute(index, 1)); return g;
}

const kit = {}; let going = null, again = 0;
/** Baixa e monta os dois modelos. Pode ser chamada quantas vezes for preciso. */
export function loadModels() {
  return going ??= Promise.all([['ship', 'nave', SHIP_PARTS], ['rover', 'rover', ROVER_PARTS]].map(async ([k, file, parts]) => { if (kit[k]) return; const r = await fetch(`assets/models/${file}.glb`); if (!r.ok) throw new Error(`${file}.glb: ${r.status}`); kit[k] = assemble(await r.arrayBuffer(), parts); }))
    .then(() => true, (e) => { console.error('Os modelos da nave e do veículo não carregaram; nova tentativa em 5 segundos.', e); going = null; again = performance.now() + 5000; return false; });
}
/** Malhas prontas, para o ensaio do aquecimento. */
export const hulls = () => Object.values(kit);

const mul = (a, b) => [0, 3, 6].flatMap((r) => [0, 1, 2].map((c) => a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]));
const axes = (right, up, fwd) => [right[0], up[0], -fwd[0], right[1], up[1], -fwd[1], right[2], up[2], -fwd[2]], along = (m, v) => [0, 1, 2].map((i) => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
const aboutX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }, aboutY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
/** Pose de todas as peças de um modelo: um giro 3 × 3 e um lugar para cada uma. */
class Rig {
  constructor() { this.pose = new Float32Array(9 * PARTS); this.move = new Float32Array(3 * PARTS); }
  /** @param m giro, em linhas @param p lugar do eixo da peça */
  set(i, m, p = [0, 0, 0]) { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) this.pose[i * 9 + c * 3 + r] = m[r * 3 + c]; this.move.set(p, i * 3); }
}
const ship = new Rig(), rover = new Rig(); let moored = null;
/** Nave e veículo de um passeio (js/flight/outing.js), prontos para o desenho: { geometry, at: metros, pose e move: giro e lugar de cada peça, r: raio que ocupa }. @param core centro dos blocos do terreno */
export function propsOf(o, core) {
  if (!kit.ship || !kit.rover) { if (!going && performance.now() > again) loadModels(); return []; }
  const c = (p) => p.map((x, i) => x - core[i]), k = o.park; if (moored !== k) { // pousada, ela não se mexe. As sapatas afundam um pouco no chão
    moored = k; const S = axes(k.right, k.up, k.fwd); ship.set(0, S); LEGS.forEach(([x, f], i) => ship.set(1 + i, S, along(S, [x, k.feet[i] - 0.07, -f]))); ship.set(7, mul(S, aboutX(k.ramp)), along(S, [0, BELLY, -RAMP.f]));
  }
  const out = [{ geometry: kit.ship, at: c(k.base), pose: ship.pose, move: ship.move, r: 38 }], r = o.rover; if (!r) return out;
  const right = unit(cross(r.fwd, r.up)), R = axes(right, r.up, cross(r.up, right)); rover.set(0, R);
  WHEELS.forEach(([x, f], i) => {
    const arm = ARMS[i % 3], a = swing(r.hop[i]), [go, rise] = reach(a), s = f > 1 ? -r.steer * 0.42 : f < -1 ? r.steer * 0.25 : 0, T = mul(R, aboutY(s)), side = Math.sign(x), y = arm.y + rise, z = -(arm.f + arm.to * go), pin = side * 1.42, off = 0.3 * side;
    rover.set(1 + i, mul(R, aboutX(arm.to * a)), along(R, [0, arm.y, -arm.f])); rover.set(7 + i, T, along(R, [pin, y, z])); rover.set(13 + i, mul(T, aboutX(-r.roll)), along(R, [pin + off * Math.cos(s), y, z - off * Math.sin(s)]));
  });
  out.push({ geometry: kit.rover, at: c(r.p), pose: rover.pose, move: rover.move, r: 5.6 }); return out;
}
