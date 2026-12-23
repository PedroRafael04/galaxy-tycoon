// Recursos naturais e avaliação de mercado.
//
// frac: fração em massa na composição solar (H + He + metais).
// usd:  preço por kg. Ouro, prata, platina, paládio e cobre: fechamento de 17/12/2026 (MetalCharts).
//       Demais: preços médios de atacado da tabela "Prices of chemical elements" (Wikipédia), arredondados.
// São cotações fixas de referência; para atualizar o mercado, basta editar esta tabela.
export const ELEMENTS = [
  { id: 'H', name: 'Hidrogênio', frac: 0.7381, usd: 1.39, kind: 'gas' },
  { id: 'He', name: 'Hélio', frac: 0.2485, usd: 24, kind: 'gas' },
  { id: 'O', name: 'Oxigênio', frac: 5.73e-3, usd: 0.154, kind: 'alpha' },
  { id: 'C', name: 'Carbono', frac: 2.36e-3, usd: 0.122, kind: 'alpha' },
  { id: 'Fe', name: 'Ferro', frac: 1.29e-3, usd: 0.424, kind: 'iron' },
  { id: 'Ne', name: 'Neônio', frac: 1.26e-3, usd: 240, kind: 'alpha' },
  { id: 'Mg', name: 'Magnésio', frac: 7.1e-4, usd: 2.32, kind: 'alpha' },
  { id: 'N', name: 'Nitrogênio', frac: 6.9e-4, usd: 0.14, kind: 'alpha' },
  { id: 'Si', name: 'Silício', frac: 6.7e-4, usd: 1.7, kind: 'alpha' },
  { id: 'S', name: 'Enxofre', frac: 3.1e-4, usd: 0.093, kind: 'alpha' },
  { id: 'Ni', name: 'Níquel', frac: 7.1e-5, usd: 13.9, kind: 'iron' },
  { id: 'Ca', name: 'Cálcio', frac: 6.4e-5, usd: 2.3, kind: 'alpha' },
  { id: 'Al', name: 'Alumínio', frac: 5.6e-5, usd: 1.79, kind: 'alpha' },
  { id: 'Na', name: 'Sódio', frac: 2.9e-5, usd: 3, kind: 'alpha' },
  { id: 'Cr', name: 'Cromo', frac: 1.7e-5, usd: 9.4, kind: 'iron' },
  { id: 'Ti', name: 'Titânio', frac: 3.1e-6, usd: 11.4, kind: 'iron' },
  { id: 'Cu', name: 'Cobre', frac: 7e-7, usd: 12.1, kind: 'iron' },
  { id: 'Li', name: 'Lítio', frac: 9e-9, usd: 83, kind: 'heavy' },
  { id: 'Pt', name: 'Platina', frac: 5.7e-9, usd: 42643, kind: 'heavy' },
  { id: 'Pd', name: 'Paládio', frac: 2.9e-9, usd: 29572, kind: 'heavy' },
  { id: 'Ag', name: 'Prata', frac: 1.26e-9, usd: 1396, kind: 'heavy' },
  { id: 'Au', name: 'Ouro', frac: 1.2e-9, usd: 118797, kind: 'heavy' },
  { id: 'U', name: 'Urânio', frac: 5.5e-11, usd: 101, kind: 'heavy' },
];

/**
 * Inventário da galáxia.
 * @param {number} kg massa bariônica (estrelas + gás + poeira) em kg
 * @param {number} z  metalicidade em relação ao Sol
 * @param rng gerador da galáxia: define o quanto ela é rica em cada família de elementos
 */
export function inventory(kg, z, rng) {
  const family = {
    alpha: Math.exp(rng.gauss() * 0.25),
    iron: Math.exp(rng.gauss() * 0.3),
    heavy: Math.exp(rng.gauss() * 1.1), // processo-r: fusões de estrelas de nêutrons são loteria
  };
  let metals = 0;
  const list = ELEMENTS.map((e) => {
    if (e.kind === 'gas') return { ...e, kg: 0 };
    const f = e.frac * z * family[e.kind] * Math.exp(rng.gauss() * 0.15);
    metals += f;
    return { ...e, kg: f * kg };
  });
  // Estrelas convertem hidrogênio em hélio: galáxias mais evoluídas têm mais hélio.
  const he = Math.min(0.32, 0.245 + 0.008 * z + rng() * 0.02);
  list[1].kg = he * kg;
  list[0].kg = (1 - he - metals) * kg;
  for (const e of list) e.value = e.kg * e.usd;
  return { list, total: list.reduce((s, e) => s + e.value, 0) };
}
