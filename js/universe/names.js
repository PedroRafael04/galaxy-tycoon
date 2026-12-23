// Nomes procedurais, com sonoridade latina e grega, pensados para ler bem em português.
const A = ['Au', 'Va', 'Ce', 'Or', 'Ly', 'Ne', 'Ar', 'Ta', 'Sol', 'Mir', 'Ka', 'El', 'Os', 'Phe', 'Dra', 'Ily',
  'Hel', 'Bo', 'Cy', 'Um', 'Per', 'Se', 'Thal', 'Zor', 'Ju', 'Quin', 'Ra', 'Eri', 'Mo', 'Ves', 'Xan', 'Gal'];
const B = ['re', 'la', 'ni', 'ra', 'the', 'mo', 'li', 'do', 'ri', 'sa', 'ne', 'va', 'ta', 'lo', 'mi', 'ca', 'phi', 'be', 'zu', 'ge'];
const C = ['lion', 'dria', 'mar', 'ris', 'thys', 'nor', 'via', 'dra', 'x', 'nia', 'tis', 'ron', 'lis', 'dor', 'ra',
  'mede', 'stra', 'phon', 'ce', 'rus', 'gard', 'na', 'theia', 'quor', 'bel'];
const EPITHET = ['Maior', 'Menor', 'Austral', 'Boreal', 'Profunda', 'Antiga', 'Prima', 'Ulterior', 'Serena', 'Velada'];
const PREFIX = { S: ['Espiral de', 'Roda de', 'Véu de'], SB: ['Barra de', 'Âncora de', 'Espiral de'], E: ['Coroa de', 'Farol de', 'Domo de'],
  S0: ['Lente de', 'Disco de', 'Escudo de'], Irr: ['Nuvem de', 'Fragmento de', 'Brasa de'], R: ['Anel de', 'Halo de', 'Aro de'] };

export function makeName(rng, family) {
  const root = rng.pick(A) + rng.pick(B) + (rng() < 0.35 ? rng.pick(B) : '') + rng.pick(C);
  const style = rng();
  if (style < 0.55) return root;
  if (style < 0.8) return `${rng.pick(PREFIX[family])} ${root}`;
  return `${root} ${rng.pick(EPITHET)}`;
}

/** Designação de catálogo a partir da direção vista da Terra (ascensão reta e declinação). */
export function designation(v, seed) {
  const d = Math.hypot(...v) || 1;
  const ra = ((Math.atan2(v[1], v[0]) / (2 * Math.PI) + 1) % 1) * 24;
  const dec = Math.asin(v[2] / d) * 180 / Math.PI;
  const p2 = (n) => String(Math.floor(n)).padStart(2, '0');
  const ad = Math.abs(dec);
  return `GT J${p2(ra)}${p2((ra % 1) * 60)}${dec < 0 ? '−' : '+'}${p2(ad)}${p2((ad % 1) * 60)}-${(seed & 0xffff).toString(16).padStart(4, '0').toUpperCase()}`;
}
