// Posições com precisão do universo inteiro até um horizonte de eventos.
//
// Um double tem ~16 dígitos e o jogo cobre ~18 ordens de grandeza. Por isso um ponto é
// { c: célula-base inteira, l: deslocamento local em anos-luz } e só diferenças viram número comum.
// Corpos de um sistema estelar repetem c e l da estrela e somam d, o vetor até ela: c e l se cancelam, e sobra precisão de centímetros.
import { CELL } from '../config.js';

const ZERO = [0, 0, 0];
/** Vetor a - b, em anos-luz. */
export const relative = (a, b) => {
  const p = a.d ?? ZERO, q = b.d ?? ZERO;
  return [
    (a.c[0] - b.c[0]) * CELL + (a.l[0] - b.l[0]) + (p[0] - q[0]),
    (a.c[1] - b.c[1]) * CELL + (a.l[1] - b.l[1]) + (p[1] - q[1]),
    (a.c[2] - b.c[2]) * CELL + (a.l[2] - b.l[2]) + (p[2] - q[2]),
  ];
};

export function offset(p, v) {
  const c = [0, 0, 0], l = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const s = p.l[i] + (p.d?.[i] ?? 0) + v[i], n = Math.floor(s / CELL);
    c[i] = p.c[i] + n;
    l[i] = s - n * CELL;
  }
  return { c, l };
}

export const len = (v) => Math.hypot(v[0], v[1], v[2]);

/** Centro do universo observável: por definição, onde estamos. */
export const EARTH = { c: [0, 0, 0], l: [CELL / 2, CELL / 2, CELL / 2] };
