// Geometria das órbitas: planos de referência, pontos da elipse e a equação de Kepler. Serve a planetas, luas e estrelas duplas.
import { add, cross } from '../universe/sky.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
/** Base ortonormal com z dado e x o mais perto possível de `ref`. */
export function basis(z, ref = [1, 0, 0]) { z = unit(z); if (Math.abs(z[0] * ref[0] + z[1] * ref[1] + z[2] * ref[2]) > 0.98) ref = [0, 1, 0]; const y = unit(cross(z, ref)); return { x: cross(y, z), y, z }; }
export const inFrame = (f, x, y, z) => add([x, f.x], [y, f.y], [z, f.z]);
/** Ponto da órbita (anomalia excêntrica E) no referencial f, em unidades do semieixo, relativo ao foco. */
export function orbitPoint(o, E) {
  const x = Math.cos(E) - o.e, y = Math.sqrt(1 - o.e * o.e) * Math.sin(E), cw = Math.cos(o.w), sw = Math.sin(o.w), ci = Math.cos(o.i), si = Math.sin(o.i), cn = Math.cos(o.node), sn = Math.sin(o.node), u = x * cw - y * sw, v = x * sw + y * cw;
  return inFrame(o.frame, u * cn - v * ci * sn, u * sn + v * ci * cn, v * si);
}
export function kepler(M, e) { M = ((M % TAU) + TAU) % TAU; let E = e > 0.8 ? Math.PI : M; for (let k = 0; k < 40; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; } return E; }
export const orbit = (rng, a, e, inc) => ({ a, e: Math.min(0.92, Math.abs(e)), i: Math.abs(inc) * RAD, node: rng() * TAU, w: rng() * TAU, M: rng() * TAU });
