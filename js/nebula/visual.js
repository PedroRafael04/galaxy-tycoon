// Aparência de cada nebulosa, em números que o shader entende (render/glsl-nebula.js). Não conhece Three.js.
import { SHAPES } from '../data/nebula-shapes.js';

/**
 * MODEL: modelo 3D de casca, usado em planetárias, bolhas e restos de supernova. 16 números, na ordem:
 *   raio, espessura, alongamento, lóbulos (0 elipsoide .. 1 dois lóbulos) · cintura, abertura dos lóbulos, equador (+) ou polos (-), miolo
 *   halo, anéis do halo, nós cometários, filamentos (>1: fios finos de choque) · casca interna: raio e brilho, ansas, assimetria
 */
const O3 = [0.16, 0.72, 0.68], HA = [1, 0.2, 0.17], N2 = [1, 0.34, 0.14], RB = [0.34, 0.55, 1];
/** Cores: [miolo, casca, borda]. Verde-azulado é oxigênio, vermelho é hidrogênio e nitrogênio, azul é luz refletida ou síncrotron. */
export const PALETTES = {
  hii: [[0.95, 0.5, 0.55], [1, 0.27, 0.27], [0.85, 0.13, 0.13]], orion: [[0.6, 0.78, 0.72], [1, 0.42, 0.42], [0.8, 0.14, 0.16]], red: [HA, HA, N2],
  // Berçários: a cor depende do gás que domina, da temperatura das estrelas e da poeira no caminho
  rose: [[1, 0.72, 0.8], [0.95, 0.35, 0.55], [0.6, 0.16, 0.42]], gold: [[0.55, 0.85, 0.85], [1, 0.72, 0.32], [0.8, 0.34, 0.1]], hubble: [[0.35, 0.75, 0.9], [0.85, 0.75, 0.35], [0.75, 0.32, 0.12]], lagoon: [[0.6, 0.9, 1], [0.35, 0.7, 0.8], [0.85, 0.3, 0.35]],
  jade: [[0.7, 1, 0.8], [0.25, 0.8, 0.55], [0.1, 0.4, 0.45]], violet: [[0.8, 0.75, 1], [0.6, 0.38, 0.95], [0.85, 0.22, 0.5]], ember: [[1, 0.85, 0.5], [1, 0.45, 0.12], [0.55, 0.12, 0.05]], ice: [[0.9, 0.97, 1], [0.4, 0.75, 1], [0.2, 0.35, 0.8]], trifid: [[1, 0.45, 0.5], [0.95, 0.28, 0.35], [0.3, 0.5, 1]], copper: [[0.95, 0.8, 0.65], [0.8, 0.5, 0.35], [0.4, 0.22, 0.2]],
  refl: [[0.72, 0.84, 1], RB, [0.17, 0.33, 0.85]], amber: [[1, 0.9, 0.65], [0.95, 0.65, 0.3], [0.5, 0.28, 0.12]], dusk: [[0.95, 0.85, 1], [0.6, 0.5, 0.95], [0.3, 0.2, 0.6]], aqua: [[0.85, 1, 1], [0.35, 0.75, 0.85], [0.12, 0.35, 0.55]], dust: [[0.05, 0.035, 0.03], [0.05, 0.035, 0.03], [0.07, 0.04, 0.025]],
  ring: [[0.12, 0.45, 0.72], [0.45, 0.85, 0.45], [1, 0.3, 0.12]], teal: [O3, [0.35, 0.8, 0.66], HA], helix: [[0.14, 0.5, 0.75], [0.7, 0.62, 0.5], [1, 0.26, 0.15]], cat: [[0.25, 0.6, 0.9], [0.25, 0.85, 0.72], [1, 0.36, 0.22]],
  eskimo: [[0.5, 0.75, 0.55], [0.55, 0.72, 0.4], [1, 0.5, 0.2]], green: [[0.2, 0.6, 0.8], [0.3, 0.9, 0.55], [1, 0.4, 0.25]], south: [[0.2, 0.45, 0.95], [0.4, 0.75, 0.7], [1, 0.42, 0.16]], blue: [[0.2, 0.5, 1], [0.22, 0.68, 0.92], [0.5, 0.4, 0.8]],
  fire: [[0.75, 0.8, 0.65], [1, 0.62, 0.3], [1, 0.24, 0.12]], hourglass: [[0.3, 0.8, 0.7], [0.9, 0.6, 0.25], [1, 0.25, 0.1]], twin: [[0.6, 0.85, 1], [0.45, 0.6, 0.95], [1, 0.4, 0.25]], spiro: [[0.35, 0.55, 1], [0.9, 0.45, 0.6], [1, 0.4, 0.15]],
  lemon: [[0.75, 0.85, 0.35], [0.8, 0.8, 0.3], [0.5, 0.65, 0.25]], egg: [[0.85, 0.85, 0.75], [0.65, 0.72, 0.85], [0.35, 0.45, 0.6]], rust: [[1, 0.75, 0.45], [1, 0.5, 0.25], [0.75, 0.25, 0.12]], bubble: [[0.25, 0.45, 0.85], [0.45, 0.75, 0.95], [0.95, 0.4, 0.3]],
  homunculus: [[1, 0.85, 0.75], [0.85, 0.7, 0.72], [0.9, 0.3, 0.2]], crab: [[0.4, 0.62, 1], [1, 0.4, 0.16], [0.75, 0.42, 0.3]], veil: [[0.1, 0.3, 0.35], [0.15, 0.72, 0.78], [1, 0.22, 0.16]], casa: [[0.25, 0.4, 0.9], [1, 0.55, 0.2], [0.35, 0.85, 0.75]],
  xray: [[1, 0.42, 0.2], [0.95, 0.75, 0.35], [0.35, 0.5, 1]], cold: [[0.5, 0.25, 0.55], [0.35, 0.5, 1], [0.95, 0.3, 0.35]], hand: [[0.4, 0.55, 1], [0.35, 0.7, 0.9], [1, 0.3, 0.2]], spark: [[0.6, 0.9, 0.75], [1, 0.6, 0.35], [0.9, 0.4, 0.3]],
  rings: [[0.5, 0.25, 0.75], [1, 0.75, 0.6], [1, 0.3, 0.25]], ia: [[0.8, 0.9, 1], [1, 0.95, 0.85], [0.7, 0.75, 1]], ii: [[1, 0.9, 0.8], [1, 0.6, 0.35], [1, 0.3, 0.2]],
};
const PN_PAL = ['ring', 'ring', 'teal', 'helix', 'cat', 'green', 'south', 'blue', 'fire', 'hourglass', 'spiro', 'twin'], SNR_PAL = ['veil', 'veil', 'veil', 'red', 'casa', 'xray', 'cold'];
const HII_PAL = ['hii', 'gold', 'violet', 'lagoon', 'rose', 'jade', 'orion', 'hubble', 'ember', 'trifid', 'ice', 'copper', 'red'], REFL_PAL = ['refl', 'aqua', 'dusk', 'refl', 'amber'], FORMS = 9;
const WIND_PAL = ['bubble', 'ember', 'veil', 'violet', 'gold', 'ice', 'jade', 'rose'], SNR_ALL = ['veil', 'casa', 'cold', 'red', 'xray', 'aqua', 'hubble', 'violet'];
const SHAPE_ORDER = [0, 1, 3, 6, 2, 8, 4, 5, 7];
/** Família e cor pelo lugar, como em um mapa em que países vizinhos nunca têm a mesma cor: nebulosas próximas saem diferentes. */
function variety(n, count, stride, shift) { const [x, y, z] = n.rel.map((v) => Math.floor(v / 420)); return (((x * stride[0] + y * stride[1] + z * stride[2] + n.i * stride[3] + shift) % count) + count) % count; }
const NONE = [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

/** Modelo sorteado de uma planetária: redonda, elíptica, em anel ou de dois lóbulos, nas proporções observadas. */
function drawPN(r) {
  const kind = r(), bi = kind > 0.72, ring = kind > 0.42 && !bi, multi = r();
  return [bi ? r.range(0.78, 0.92) : r.range(0.45, 0.8), bi ? r.range(0.05, 0.14) : r.range(0.06, 0.17), bi ? 1.05 : r.range(1, kind < 0.2 ? 1.05 : 1.5), bi ? r.range(0.75, 1) : 0,
    r.range(0.05, 0.32), r.range(1.1, 3.2), ring ? r.range(0.4, 0.8) : 0, r.range(0.15, 0.65), r() < 0.6 ? r.range(0.04, 0.2) : 0, r() < 0.2 ? r.int(4, 8) : 0, r() < 0.25 ? r.range(0.3, 1) : 0, r.range(0.1, 0.95),
    multi < 0.35 ? r.range(0.4, 0.6) : 0, r.range(0.5, 1), r() < 0.15 ? r.range(0.4, 1.1) : 0, r() ** 2 * 0.7];
}
const drawSNR = (r, young) => [r.range(0.78, 0.88), r.range(0.05, 0.1), r.range(1, 1.15), 0, 0, 1, r() < 0.2 ? -0.7 : 0, young ? r.range(0.25, 0.5) : r.range(0.03, 0.15), 0, 0, 0, young ? r.range(1.2, 1.7) : r.range(1.6, 2), 0, 0, 0, r.range(0.05, 0.75)];

/** @param n nebulosa (nebula/catalog.js) @param r gerador próprio dela */
export function appearance(n, r) {
  const o = n.rec ?? {}, t = n.type, seed = r() * 50, shape = o.sh ? SHAPES[o.sh] : null;
  const v = { mode: 0, p: o.p ?? NONE, pal: null, gain: o.gain ?? 1, dust: 0.5, seed, shape, thin: o.thin ?? 0, blue: o.blue ?? 0, cs: o.cs ?? 0, stars: o.st ?? [], cloud: [1, 0, 0, 0], form: [0, 1, 1, 1] }; if (n.type === 'pn' || n.type === 'wind' || n.type === 'snr' || o.p || o.m) v.form = [0, 0, 0, 0];
  const real = !!n.rec;
  if (t === 'pn' || t === 'wind' || t === 'snr' || o.p || o.m) v.mode = 1;
  if (shape) v.mode = 0;
  if (t === 'pn') { if (!o.p) v.p = drawPN(r); if (!real) v.cs = r.range(0.25, 1); v.pal = o.pal ?? r.pick(PN_PAL); v.dust = 0.15; }
  else if (t === 'snr') { const young = (n.age ?? 9e3) < 4000, plerion = !real && young && r() < 0.35; if (plerion || o.m === 'crab') v.mode = 2; else if (!o.p && !shape) v.p = drawSNR(r, young); if (o.m === 'rings') v.mode = 3; if (o.m === 'firework') v.mode = 5; v.pal = o.pal ?? (plerion ? r.pick(['crab', 'cold', 'hand']) : young ? r.pick(SNR_PAL.slice(4)) : r.pick(SNR_PAL)); v.dust = 0.05; if (v.mode === 1 && !o.gain) v.gain = 0.8; }
  else if (t === 'wind') { if (!o.p) v.p = [r.range(0.65, 0.85), r.range(0.04, 0.1), r.range(1, 1.2), 0, 0, 1, 0, r.range(0.05, 0.25), r.range(0, 0.1), 0, 0, r.range(0.4, 1.2), 0, 0, 0, r.range(0.2, 0.8)]; if (!real) v.cs = 1; v.pal = o.pal ?? r.pick(['bubble', 'veil', 'fire', 'blue']); }
  else if (t === 'sn') { v.mode = 4; v.pal = /^Ia/.test(n.sn) ? 'ia' : 'ii'; v.dust = 0; }
  else if (t === 'dark') { v.pal = 'dust'; v.dust = 5.5; v.cloud = [r.range(0.8, 1.5), 0, r.range(0.15, 0.5), 1]; }
  else if (t === 'refl') { v.pal = o.pal ?? 'refl'; v.dust = 0.7; v.cloud = [r.range(0.9, 1.5), 0, r.range(0.2, 0.6), 2]; if (!real) v.stars = cluster(r, r.int(1, 3), 0.16); }
  else { v.pal = o.pal ?? (r() < 0.35 ? 'orion' : 'hii'); v.dust = r.range(0.6, 1.6); v.cloud = [r.range(0.8, 1.5), r.range(0.05, 0.4), r.range(0.2, 0.75), 0]; if (!real) v.stars = cluster(r, r.int(2, 6), 0.14); }
  if (!real && v.mode === 1 && (t === 'wind' || t === 'snr')) { // cascas: inteiras, rompidas, deformadas, alongadas ou de dois lóbulos
    const k = variety(n, 7, [1, 2, 3, 3], 2), wind = t === 'wind'; v.form = [r.range(0.1, 0.5), 0, 0, 0];
    if (k === 1 || k === 4) v.form[1] = r.range(0.44, 0.56); if (k === 2) v.form[0] = r.range(0.9, 1.5); if (k === 3) { v.p[0] = 0.5; v.p[2] = r.range(1.6, 1.95); }
    if (k === 5) { v.p[3] = 1; v.p[4] = r.range(0.12, 0.4); v.p[5] = r.range(1.2, 2.2); } if (k === 6) { v.p[6] = r.range(0.75, 0.95); v.p[2] = 1; } if (k === 4) v.p[15] = 1;
    v.p[8] = wind ? 0.16 + 0.2 * v.p[15] : 0.09; if (wind) { v.p[7] = r.range(0.01, 0.12); v.p[11] = r.range(0.7, 1); v.gain = 0.75; if (k === 0) { v.p[12] = r.range(0.4, 0.6); v.p[13] = 0.8; } }
    v.pal = wind ? WIND_PAL[variety(n, WIND_PAL.length, [1, 2, 3, 4], 3)] : SNR_ALL[variety(n, SNR_ALL.length, [1, 3, 4, 2], 5)];
  }
  if (!real && (t === 'hii' || t === 'refl' || t === 'dark')) {
    const f = SHAPE_ORDER[variety(n, FORMS, [1, 2, 4, 5], 0)]; v.form = [f, r.range(0.45, 1), r.range(0.5, 1), r.range(0.65, 1)]; if (f === 1 || f === 7) v.form = [f, r.range(0.75, 1), r.range(0.75, 1), 1]; v.cloud[0] = r.range(0.7, 1.45);
    if (t === 'hii') { v.pal = f === 8 ? r.pick(['trifid', 'lagoon', 'violet']) : HII_PAL[variety(n, HII_PAL.length, [1, 3, 5, 7], 4)]; if ([1, 3, 4, 6].includes(f)) v.cloud[1] = 0; if (r() < 0.3) v.stars = []; }
    if (t === 'refl') v.pal = REFL_PAL[variety(n, REFL_PAL.length, [1, 2, 3, 1], 1)];
  }
  if (o.form) v.form = o.form;
  v.colors = PALETTES[v.pal]; if (shape && o.pal == null && t !== 'dark') v.colors = PALETTES.hii;
  return v;
}
const cluster = (r, n, s) => Array.from({ length: n }, () => [r.gauss() * s, r.gauss() * s, r.range(0.35, 1), r.gauss() * s]);

// ---- Mapa medido: soma de gaussianas -> imagem [vermelho, azul, poeira] vista da Terra
const A64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_', L15 = Math.log(0.015), SPAN = [[-1.1, 2.2], [-1.1, 2.2], [L15, -L15], [L15, -L15], [0, Math.PI], [-1.55, 3.6]];
export const MAP = 144;
export function paintShape([red, blue]) {
  const S = MAP, f = [new Float32Array(S * S), new Float32Array(S * S), new Float32Array(S * S)];
  [red, blue].forEach((s, c) => {
    for (let i = 0; i < s.length; i += 12) {
      const [x, y, la, lb, th, h] = SPAN.map(([a, w], k) => a + w * (A64.indexOf(s[i + k * 2]) * 64 + A64.indexOf(s[i + k * 2 + 1])) / 4095), a = Math.exp(la), b = Math.exp(lb), C = Math.cos(th), D = Math.sin(th), m = Math.max(a, b) * 2.6;
      const px = (v) => Math.max(0, Math.min(S - 1, Math.round((v + 1) * S / 2 - 0.5)));
      for (let j = px(y - m); j <= px(y + m); j++) for (let k = px(x - m); k <= px(x + m); k++) {
        const dx = (k + 0.5) * 2 / S - 1 - x, dy = (j + 0.5) * 2 / S - 1 - y, u = (dx * C + dy * D) / a, w = (dy * C - dx * D) / b, e = u * u + w * w; if (e > 6.7) continue;
        const q = h * Math.exp(-e), at = j * S + k; f[c][at] += q; if (h < 0 && c === 0) f[2][at] -= q;
      }
    }
  });
  const out = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { for (let c = 0; c < 3; c++) out[i * 4 + c] = 255 * Math.max(0, Math.min(1, f[c][i])); out[i * 4 + 3] = 255; }
  return out;
}
