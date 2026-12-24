// Ficha técnica de uma estrela, em três abas: dados físicos, composição e vida.
import { big, bigOf, dist, esc, num, sci } from '../core/format.js';
import { describe } from '../universe/galaxy.js';
import { describeNebula } from '../nebula/describe.js';
import { describeStar, starMag } from '../stellar/star.js';

const M = 'M<sub>☉</sub>', R = 'R<sub>☉</sub>', L = 'L<sub>☉</sub>';
const row = (d, list) => `<dl>${list.filter(Boolean).map(([k, v, key]) => `<div><dt>${k}</dt><dd>${v}${key && d.est.has(key) ? '<small>estimado</small>' : ''}</dd></div>`).join('')}</dl>`;
/** Número curto com casas decimais que combinam com a grandeza. */
const fit = (x) => (x >= 1e4 ? big(x) : x >= 100 ? num(x, 0) : x >= 10 ? num(x, 1) : x >= 0.1 ? num(x, 3) : x >= 1e-3 ? num(x, 5) : sci(x));
const years = (gyr) => (gyr >= 1e-6 ? bigOf(gyr * 1e9, 'anos') : `${num(gyr * 1e9, 0)} anos`);
const wave = (nm) => (nm < 0.1 ? `${num(nm * 1000, 1)} pm` : nm < 10 ? `${num(nm, 2)} nm` : `${num(nm, 0)} nm`);
const rot = (d) => (d < 1e-5 ? `${num(d * 86400e3, 3)} ms` : d < 1 / 1440 ? `${num(d * 86400, 3)} s` : d < 2 ? `${num(d * 24, 1)} horas` : d < 700 ? `${num(d, 1)} dias` : `${num(d / 365.25, 1)} anos`);
const css = (c) => `rgb(${c.map((x) => Math.round(255 * Math.min(1, x) ** 0.55)).join()})`;
const pct = (x) => (x >= 0.9995 ? '99,99%' : x >= 0.01 ? `${num(x * 100, 1)}%` : `${num(x * 100, x > 1e-4 ? 3 : 5)}%`);

export const liveStar = (s, ly) => starMag(describeStar(s), ly);
export function starHead(s) { const d = describeStar(s); return { name: d.name, kind: d.title, code: `${d.real ? `Estrela real${s.con ? `, constelação: ${s.con}` : ''}, nº` : 'Nº'} ${num(s.number, 0)} de ${num(describe(s.g).starCount, 0)}, ${describe(s.g).name}`, ...where(s) }; }
/** Estrelas do halo e dos aglomerados têm numeração própria, fora do total do disco. */
function where(s) {
  if (s.region === 'halo') return { code: `Estrela do halo, ${describe(s.g).name}` };
  return s.nest ? { code: `${{ hii: 'Nasceu em', refl: 'Nasceu em', dark: 'Nasce em', wind: s.number % 512 === 1 ? 'Sopra a' : 'Vizinha de', pn: 'Centro de', snr: 'Restou da explosão de' }[s.nest.type]} ${describeNebula(s.nest).name}, ${describe(s.g).name}` } : {};
}

const mix = (title, list) => `<h3>${title}</h3><ul>${list.map(([n, x]) => `<li><span>${n}</span><span>${pct(x)}</span><i style="width:${Math.max(0.4, 100 * Math.sqrt(x)).toFixed(1)}%"></i></li>`).join('')}</ul>`;
export const STAR_TABS = {
  star(s) {
    const d = describeStar(s), ns = s.s.kind === 'ns', tiny = d.km < 3e4;
    return `<p class="note">${esc(s.note ?? d.about)}</p>` + row(d, [
      ['Classe espectral', esc(d.cls)], ['Fase', d.stage], s.alias && ['Outros nomes', esc(s.alias)], d.catalog && ['Catálogo', d.catalog], s.uf && ['Na bandeira do Brasil', esc(s.uf)],
      ['Massa', `${fit(d.mass)} ${M}`, 'M'], ['Raio', ns ? `${num(d.km, 1)} km` : tiny ? `${num(d.km, 0)} km` : `${fit(d.radius)} ${R}`, 'R'], !ns && ['Diâmetro', bigOf(d.km * 2, 'km'), 'R'],
      ['Temperatura da superfície', d.T >= 1e5 ? bigOf(d.T, 'K') : `${num(Math.round(d.T / 10) * 10, 0)} K`, 'T'], ['Cor', `<i class="swatch" style="background:${css(d.color)}"></i>${d.hue}`], ['Luminosidade', `${fit(d.L)} ${L}`, 'L'],
      ['Idade', years(d.age), 'age'], ['Rotação', rot(d.rotation)], d.oblate > 0.02 && ['Achatamento nos polos', `${num(d.oblate * 100, 0)}%`],
      ['Gravidade na superfície', `${d.gravity >= 1e5 ? big(d.gravity) : num(d.gravity, d.gravity < 1 ? 5 : 1)} × a da Terra`, 'R'], ['Velocidade de escape', `${num(d.escape, 0)} km/s`, 'R'], ['Densidade média', `${fit(d.density)} g/cm³`, 'R'],
      d.field && ['Campo magnético', sci(d.field, 'tesla')], ['Pico de emissão', `${wave(d.peak)}, ${d.band}`], d.bv != null && ['Índice de cor B−V', num(d.bv, 2)],
      ['Magnitude absoluta', num(d.Mv, 2)], ['Magnitude vista daqui', '<span data-live="mag"></span>'], ['Magnitude vista da Terra', d.fromEarth < 1e-4 ? '−26,7' : num(s.mag ?? starMag(d, d.fromEarth), 1)],
      ['Distância até a Terra', d.fromEarth < 1e-4 ? '1 UA' : dist(d.fromEarth)], ['Distância até o centro da galáxia', dist(d.fromCore)],
      d.zone && ['Zona habitável', `${num(d.zone[0], d.zone[0] < 1 ? 3 : 1)} a ${num(d.zone[1], d.zone[1] < 1 ? 3 : 1)} UA`, 'L'],
    ]) + (d.real ? '<p class="note">Fonte: HYG Database v4.1 (CC BY-SA 4.0) e literatura. O que não foi medido vem do modelo do jogo e aparece como estimado.</p>' : '');
  },
  matter(s) {
    const d = describeStar(s);
    return `<div class="mix">${mix(s.s.kind === 'ns' ? 'Superfície' : 'Atmosfera, em massa', d.chem.surface)}${mix(s.s.kind === 'ns' ? 'Interior' : 'Núcleo, em massa', d.chem.core)}</div>` + row(d, [
      !d.dead && ['Metalicidade [Fe/H]', `${d.feh > 0 ? '+' : ''}${num(d.feh, 2)}`, 'feh'], !d.dead && ['Metais em relação ao Sol', `${num(10 ** d.feh, d.feh < -1 ? 5 : 2)} ×`, 'feh'], ['Combustível', d.fuel], ['Temperatura do núcleo', bigOf(d.coreT, 'K')],
    ]) + '<p class="note">Composição calculada pelo modelo do jogo a partir da massa, da idade e da metalicidade.</p>';
  },
  life(s) {
    const d = describeStar(s), whole = d.age + d.left;
    return `<p class="lead"><b>${d.stage}</b></p><p class="note">${d.about}</p>` + (d.dead ? '' : `<div class="arc"><i style="width:${Math.max(0.5, 100 * d.age / whole).toFixed(1)}%"></i></div><p class="lead">${num(100 * d.age / whole, d.age / whole < 0.01 ? 3 : 0)}% da vida como estrela já passou</p>`) + row(d, [
      ['Idade', years(d.age), 'age'], !d.dead && ['Vida total prevista', years(whole), 'age'], !d.dead && ['Tempo restante', d.left < 1e-7 ? 'fim iminente' : years(d.left), 'age'], ['Massa ao nascer', `${fit(s.M0)} ${M}`, 'M'], ['Destino', d.fate],
    ]);
  },
};
