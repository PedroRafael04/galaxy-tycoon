// Formatação de números gigantes em português (escala curta, usada no Brasil).

const SCALE = ['', 'mil', 'milhão', 'bilhão', 'trilhão', 'quatrilhão', 'quintilhão', 'sextilhão',
  'septilhão', 'octilhão', 'nonilhão', 'decilhão', 'undecilhão', 'duodecilhão', 'tredecilhão',
  'quattuordecilhão', 'quindecilhão', 'sexdecilhão', 'septendecilhão', 'octodecilhão',
  'novendecilhão', 'vigintilhão', 'unvigintilhão', 'duovigintilhão', 'trevigintilhão'];

const nf = {};
export const num = (x, digits = 2) =>
  (nf[digits] ??= new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits })).format(x);

/** 3 algarismos significativos dentro da casa de milhar. */
const short = (m) => num(m, m >= 100 ? 0 : m >= 10 ? 1 : 2);

export function split(x) {
  if (!isFinite(x) || x === 0) return ['0', ''];
  const sign = x < 0 ? '-' : '';
  let v = Math.abs(x), i = 0;
  if (v < 1) return [sign + (v < 0.001 ? sci(v) : num(v, 3)), ''];
  i = Math.floor(Math.log10(v) / 3 + 1e-12);
  let m = v / 10 ** (3 * i);
  if (m >= 999.5) { m /= 1000; i++; }
  if (i >= SCALE.length) return [sign + sci(v), ''];
  const word = i > 1 && +m.toFixed(2) >= 2 ? SCALE[i].replace('ão', 'ões') : SCALE[i];
  return [sign + short(m), word];
}

export const big = (x) => split(x).filter(Boolean).join(' ');
export const money = (x) => 'US$ ' + big(x);
/** "3 bilhões de anos", mas "3 mil anos". */
export const bigOf = (x, unit) => {
  const [n, w] = split(x);
  return w && w !== 'mil' ? `${n} ${w} de ${unit}` : `${n}${w ? ' ' + w : ''} ${unit}`;
};

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n) => String(n).replace(/-/, '⁻').replace(/\d/g, (d) => SUP[d]);
export function sci(x, unit = '') {
  if (!x) return '0' + (unit && ' ' + unit);
  let e = Math.floor(Math.log10(Math.abs(x)));
  let m = x / 10 ** e;
  if (Math.abs(m) >= 9.995) { m /= 10; e++; }
  return `${num(m, 2)} × 10${sup(e)}${unit && ' ' + unit}`;
}

/** Distância em anos-luz, descendo para UA e km quando fica pequena. */
export function dist(ly) {
  const a = Math.abs(ly);
  if (a >= 0.1) return bigOf(ly, 'anos-luz');
  const au = ly * 63241.1;
  if (Math.abs(au) >= 0.1) return bigOf(au, 'UA');
  return bigOf(ly * 9.4607e12, 'km');
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
