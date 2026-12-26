// Medidas da nave e do veículo, usadas pelo pouso, pela colisão e pelo desenho. Em metros. x: direita, f: para a frente, y: para cima.
// A origem da nave fica no chão, no meio dela. Sem Three.js nem DOM.

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// ---- Nave: 60 m de comprimento, 39 de largura e 19 de altura ----
export const PILOT = 15.5;           // o piloto fica na ponte, este tanto à frente do meio
export const BELLY = 4;              // do chão à barriga
const HOLD = 6.5, DECK = 14.5;       // teto do porão e altura do casco
/** Lugar das pernas. A ordem é a de `LEG_NAMES`, e a direita da nave é o x positivo. */
export const LEGS = [[-4.4, 17.5], [4.4, 17.5], [-7.2, -11], [7.2, -11], [-15.5, -23], [15.5, -23]];
export const LEG_NAMES = ['frente', 'meio', 'popa'].flatMap((n) => [`perna_${n}_esq`, `perna_${n}_dir`]);
/** Pontos da barriga comparados com o relevo. */
export const KEEL = [[0, 29], [-7, 18], [7, 18], [-9, 4], [9, 4], [0, 8], [0, -10], [-9, -24], [9, -24], [0, -29], [-15, -9], [15, -9], [-19, -20], [19, -20], [-15, -30], [15, -30]];
const DOWN = -1.9, UP = 1.6;         // curso das pernas: além disto elas sairiam das luvas
export const RAMP = { f: -17.5, long: 10.85, half: 2.95, thick: 0.3 }; // dobradiça na barriga; a rampa desce para a popa
/** Terreno varrido pelo jato: um retângulo de cantos redondos. `at` é o centro, contado para a frente. */
export const SWEEP = { at: -1, f: 17, x: 9, r: 12 };

const wide = (f) => (f > 19.6 ? 7.4 - (f - 19.6) * 0.173 : f > 2 ? 10.6 - (f - 2) * 0.182 : 10.6);
/** Distância, na planta, até a nave. Zero embaixo dela. */
export function gap(x, f) { x = Math.abs(x); const a = clamp(f, -29.5, 30), b = clamp(f, -31, -7); return Math.min(Math.hypot(Math.max(0, x - wide(a)), f - a), Math.hypot(Math.max(0, x - 19.6, 10.4 - x), f - b)); }
/** Embaixo da abertura do porão, onde a rampa sobe. */
const inHold = (x, f, r = 0) => Math.abs(x) < RAMP.half - r && f < RAMP.f - r && f > -28.4;
/** Uma pessoa com os pés em (x, y, f) encosta na nave? Por baixo dela dá para andar, entre as pernas. */
export const bumps = (x, y, f, r) => (y > -3 && y < 3.2 && LEGS.some(([a, b]) => Math.hypot(x - a, f - b) < 1.5 + r)) || (y > BELLY - 1.9 && y < DECK && gap(x, f) < r && !inHold(x, f, r * 0.5));
/** Altura do teto sobre (x, f), ou infinito fora da nave. */
export const roof = (x, y, f) => (gap(x, f) > 0 || y > HOLD ? Infinity : (inHold(x, f) ? HOLD : BELLY) - y);
/** A câmera entraria no casco? */
export const inside = (x, y, f) => y > 2.6 && y < DECK + 1 && gap(x, f) < 0.7;
/** Altura do piso da rampa em (x, f), ou null fora dela. @param a inclinação */
export function deck(x, f, a) { const far = RAMP.f - f; return Math.abs(x) > RAMP.half || far < 0 || far > RAMP.long * Math.cos(a) ? null : BELLY - far * Math.tan(a) + RAMP.thick / Math.cos(a); }

/** Assenta a nave sobre o chão medido embaixo de cada perna. O casco acompanha a ladeira até uns 12 graus, e as pernas fazem o resto.
 * @param h alturas do chão, na ordem de LEGS @param under as mesmas alturas nos pontos de KEEL @returns plano y = lift + pitch·f + roll·x, quanto cada perna sobe (`feet`), a diferença que elas precisam vencer (`spread`) e quanto o chão sobe em direção à barriga (`bump`) */
export function settle(h, under = []) {
  const n = LEGS.length, f0 = LEGS.reduce((s, l) => s + l[1], 0) / n; let a = 0, b = 0, c = 0, d = 0; LEGS.forEach(([x, f], i) => { a += (f - f0) * h[i]; b += (f - f0) ** 2; c += x * h[i]; d += x * x; });
  let pitch = a / b, roll = c / d; const k = Math.min(1, 0.21 / Math.max(1e-9, Math.hypot(pitch, roll))); pitch *= k; roll *= k;
  const rest = h.map((v, i) => v - pitch * LEGS[i][1] - roll * LEGS[i][0]), hi = Math.max(...rest), lo = Math.min(...rest), high = Math.max(-Infinity, ...under.map((v, i) => v - pitch * KEEL[i][1] - roll * KEEL[i][0])), stand = Math.max(hi - UP, Math.min(lo - DOWN, (hi + lo) / 2)), lift = Math.max(stand, high - BELLY + 0.6); // nenhuma ponta do relevo fura o casco
  return { pitch, roll, lift, feet: rest.map((v) => clamp(v - lift, DOWN, UP)), spread: hi - lo, bump: high - stand };
}
/** Altura do chão na vertical `up` que passa por `p`. Em um asteroide, cada ponto do chão tem a sua vertical, e uma medida só erraria. @param ground stand(p) → { alt } */
export function plumb(ground, p, up) { let h = 0; for (let i = 0; i < 4; i++) { const a = ground.stand([p[0] + up[0] * h, p[1] + up[1] * h, p[2] + up[2] * h], false).alt; h -= a; if (Math.abs(a) < 0.25) break; } return h; }
/** Inclinação da rampa para a ponta tocar o chão. @param floor altura do chão a `f` metros do meio */
export function lower(floor) { let a = 0.377; for (let i = 0; i < 3; i++) a = Math.asin(clamp((BELLY - floor(RAMP.f - RAMP.long * Math.cos(a))) / RAMP.long, 0.05, 0.6)); return a; }
/** Quão longe da área varrida está um ponto. @param q do centro dela ao ponto @param ahead para onde a nave aponta @param r raio atual dos cantos */
export function sweep(q, ahead, r) { const k = r / SWEEP.r, a = q[0] * ahead[0] + q[1] * ahead[1] + q[2] * ahead[2], s = Math.hypot(q[0] - ahead[0] * a, q[1] - ahead[1] * a, q[2] - ahead[2] * a); return Math.hypot(Math.max(0, Math.abs(a) - SWEEP.f * k), Math.max(0, s - SWEEP.x * k)); }

// ---- Veículo: 7,7 m de comprimento, 3,9 de largura e 3,9 até o teto ----
export const WHEEL = 0.747, AXLE = 2.45, TRACK = 1.72; // raio da roda; distância do meio aos eixos e às rodas
/** Lugar das rodas, na ordem de `WHEEL_NAMES`. */
export const WHEELS = [-1, 1].flatMap((x) => [-1, 0, 1].map((f) => [x * TRACK, f * AXLE]));
export const WHEEL_NAMES = ['esq', 'dir'].flatMap((x) => ['tras', 'meio', 'frente'].map((f) => `${f}_${x}`));
export const BODY = { side: 1.97, long: 3.85, tall: 3.8 }; // metades da largura e do comprimento, e a altura
/** Braço da suspensão de cada eixo: onde ele gira (para a frente e para cima), e para que lado a roda fica. */
export const ARMS = [{ f: -1.45, to: -1 }, { f: 1, to: -1 }, { f: 1.45, to: 1 }].map((a) => ({ ...a, y: 1.1 }));
const ARM = 1, DROP = 0.35, PHI = Math.atan(DROP / ARM), LONG = Math.hypot(ARM, DROP);
/** Quanto o braço gira para a roda subir `h` metros. */
export const swing = (h) => PHI + Math.asin(clamp((h - DROP) / LONG, -1, 1));
/** Onde fica o meio da roda com o braço girado: [para fora do eixo de giro, para cima dele]. */
export const reach = (a) => [ARM * Math.cos(a) + DROP * Math.sin(a), ARM * Math.sin(a) - DROP * Math.cos(a)];

/** Peças móveis em cada malha. A zero é o corpo; as outras acompanham as pernas, a rampa, os braços e as rodas. */
export const SHIP_PARTS = ['', ...LEG_NAMES, 'rampa'], ROVER_PARTS = ['', ...['braco', 'manga', 'roda'].flatMap((k) => WHEEL_NAMES.map((n) => `${k}_${n}`))];
export const PARTS = Math.max(SHIP_PARTS.length, ROVER_PARTS.length);
