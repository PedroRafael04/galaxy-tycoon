// Estrelas que nasceram (ou morreram) com uma nebulosa: o aglomerado de um berçário, a anã branca de uma planetária, o pulsar de
// um resto de supernova. São estrelas do censo, com número, ficha e sistema próprios, somadas às do disco que já passam por ali.
import { hash, makeRng } from '../core/rng.js';
import { turn } from '../universe/sky.js';
import { evolve, lifeMS, lifePost, M_WD, starColor, visible } from './evolution.js';

export const SLOTS = 512; // números reservados para cada nebulosa

/** Quantas estrelas acompanham a nebulosa. */
export function nurseryCount(n, look) {
  const R = n.R, clamp = (x, a, b) => Math.round(Math.max(a, Math.min(b, x)));
  if (n.type === 'hii') return clamp(30 + R * 3.2, 40, 440); if (n.type === 'refl') return clamp(8 + R * 1.6, 10, 120); if (n.type === 'dark') return clamp(6 + R, 6, 90);
  if (n.type === 'wind') return clamp(1 + R * 0.6, 8, 40); if (n.type === 'pn') return 1; if (n.type === 'snr') return n.real || n.sn === 'Ia' || look.mode === 3 ? 0 : 1; return 0;
}
/** Massa sorteada pela função de Kroupa, entre 0,1 e `top` sóis. */
function birthMass(r, top) { const u = r(); if (u < 0.7) return 0.1 * (1 - (u / 0.7) * (1 - 5 ** -0.3)) ** (-1 / 0.3); return Math.min(top, 0.5 * (1 - (u - 0.7) / 0.3 * (1 - (top / 0.5) ** -1.3)) ** (-1 / 1.3)); }

/**
 * @param n nebulosa @param look aparência dela @param feh metalicidade da galáxia @param limit luz máxima no visível, para não criar no céu da Terra uma estrela que não existe
 * @returns {{pos: Float64Array, gen: Float64Array, look: Float32Array, k: number}} no mesmo formato das caixas do censo
 */
export function nursery(n, look, feh, limit = Infinity) {
  const k = nurseryCount(n, look), r = makeRng(hash(n.seed, 0x9e57)), pos = new Float64Array(k * 3), gen = new Float64Array(k * 4), out = new Float32Array(k * 5), lights = n.real ? [] : look.stars;
  const age = Math.max(1e-4, (n.age ?? 3e6) / 1e9), top = n.real ? 2.5 : { hii: 9, refl: 3, dark: 1.6, wind: 6 }[n.type] ?? 1;
  for (let i = 0; i < k; i++) {
    const kk = r(), f = feh + r.gauss() * 0.08; let M, t, at;
    if (n.type === 'pn') { M = r.range(1.1, 3.2); t = lifeMS(M) + lifePost(M) + age; at = [0, 0, 0]; }
    else if (n.type === 'snr') { M = r.range(M_WD + 1.5, 19); t = lifeMS(M) + lifePost(M) + age; at = [0, 0, 0]; }
    else if (n.type === 'wind' && !i) { M = r.range(36, 60); t = lifeMS(M) + lifePost(M) * 0.75; at = [0, 0, 0]; }
    else if (lights[i]) { const [x, y, w, z] = lights[i]; M = n.type === 'hii' ? 11 + 38 * w * w : 2.6 + 5 * w; t = Math.min(age, lifeMS(M) * 0.6); at = [x, y, z ?? 0]; } // as que acendem o gás
    else {
      M = birthMass(r, top); t = Math.min(Math.max(1e-4, age * r.range(0.3, 1)), lifeMS(M) * 0.8);
      const tight = r() < 0.45 ? 0.16 : 0.36; do at = [r.gauss() * tight, r.gauss() * tight, r.gauss() * tight]; while (Math.hypot(...at) > 0.86); // miolo denso e um entorno espalhado
    }
    let s = evolve(M, t, feh, kk); if (visible(s.L, s.T) > limit) { M = 1; t = Math.min(age, 1); s = evolve(M, t, feh, kk); }
    const p = turn(n.quat, at); for (let j = 0; j < 3; j++) pos[i * 3 + j] = n.rel[j] + p[j] * n.R;
    gen.set([M, t, f, kk], i * 4); out.set([...starColor(s.T, s.kind), visible(s.L, s.T), s.R], i * 5);
  }
  return { pos, gen, look: out, k };
}
