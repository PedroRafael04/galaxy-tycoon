// Ficha técnica de uma nebulosa ou supernova, em três abas: dados, composição e origem.
import { bigOf, dist, esc, num, sci } from '../core/format.js';
import { describe } from '../universe/galaxy.js';
import { describeNebula } from '../nebula/describe.js';

const M = 'M<sub>☉</sub>';
const row = (d, list) => `<dl>${list.filter(Boolean).map(([k, v, key]) => `<div><dt>${k}</dt><dd>${v}${key && d.est.has(key) ? '<small>estimado</small>' : ''}</dd></div>`).join('')}</dl>`;
const span = (y) => (y < 2 ? `${num(y * 365.25, 0)} dias` : bigOf(y, 'anos')), pct = (x) => `${num(x * 100, x >= 0.01 ? 1 : 2)}%`;
const mass = (m) => (m >= 1000 ? bigOf(m, M) : `${num(m, m < 10 ? 2 : 0)} ${M}`);

export function nebulaHead(n) { const d = describeNebula(n); return { name: d.name, kind: d.sn && n.type === 'sn' ? `${d.kind}, tipo ${d.sn}` : d.kind, code: d.real ? `Objeto real, constelação: ${d.con}` : `${d.code === d.name ? '' : `${d.code}, `}${describe(n.g).name}` }; }
export const liveNebula = (n, ly) => describeNebula(n).mag + 5 * Math.log10(Math.max(ly, 1e-9) / 32.6156);
export const NEBULA_TABS = {
  neb(n) {
    const d = describeNebula(n), sn = n.type === 'sn', cloud = n.type === 'hii' || n.type === 'refl' || n.type === 'dark';
    return `<p class="note">${esc(d.note)}</p>` + row(d, [
      ['Tipo', d.kind], d.alias && ['Outros nomes', esc(d.alias)], !d.real && d.code !== d.name && ['Designação', esc(d.code)], d.year && ['Vista da Terra em', String(d.year)], d.sn && ['Tipo da supernova', esc(d.sn)],
      ['Diâmetro', dist(d.diameter)], ['Massa do gás', mass(d.mass), 'mass'], [sn ? 'Dias desde a explosão' : 'Idade', span(sn && d.real ? 18 / 365.25 : d.age), 'age'], d.v > 0.5 && [sn ? 'Velocidade dos destroços' : 'Velocidade de expansão', `${num(d.v, 0)} km/s`, 'v'],
      [sn ? 'Temperatura da superfície' : 'Temperatura do gás', d.Tg >= 1e5 ? bigOf(d.Tg, 'K') : `${num(d.Tg < 100 ? d.Tg : Math.round(d.Tg / 100) * 100, 0)} K`], !sn && [cloud && n.type !== 'hii' ? 'Densidade' : 'Densidade de elétrons', `${d.density >= 1e4 ? sci(d.density) : num(d.density, d.density < 10 ? 1 : 0)} por cm³`],
      d.mag != null && ['Magnitude absoluta no auge', num(d.mag, 1)], d.mag != null && ['Magnitude vista daqui', '<span data-live="mag"></span>'], d.lum && ['Luminosidade', bigOf(d.lum, 'L<sub>☉</sub>')],
      ['Distância até a Terra', dist(d.fromEarth)], ['Distância até o centro da galáxia', dist(d.fromCore)], d.form && ['Forma no jogo', d.form],
    ]) + (d.real ? '<p class="note">Fontes: OpenNGC (CC BY-SA 4.0), Digitized Sky Survey 2 e literatura. Densidade e temperatura do gás vêm do modelo do jogo.</p>' : '');
  },
  gas(n) {
    const d = describeNebula(n);
    return `<div class="mix"><h3>Composição, em massa</h3><ul>${d.mix.map(([k, x]) => `<li><span>${k}</span><span>${pct(x)}</span><i style="width:${Math.max(0.4, 100 * Math.sqrt(x)).toFixed(1)}%"></i></li>`).join('')}</ul></div>` + row(d, [['Luz que emite', d.lines]]) + '<p class="note">Composição típica deste tipo de objeto, segundo o modelo do jogo.</p>';
  },
  origin(n) {
    const d = describeNebula(n), who = { hii: 'Acesa por', refl: 'Iluminada por', wind: 'Soprada por', pn: 'Estrela central', snr: 'O que restou da estrela', sn: 'Estrela que explodiu' }[n.type];
    return `<p class="note">${esc(d.about)}</p>` + row(d, [d.star && [who, esc(d.star)], d.starT && ['Temperatura da estrela central', `${num(Math.round(d.starT / 100) * 100, 0)} K`, 'T'], ['Destino', d.fate]])
      + (n.type === 'sn' ? `<p class="note">${d.real ? 'Esta supernova já se apagou. O jogo a mostra como foi no brilho máximo.' : 'Uma galáxia como a nossa tem uma ou duas supernovas por século. No jogo elas são mais frequentes, para que sempre haja alguma para visitar.'}</p>` : '');
  },
};
