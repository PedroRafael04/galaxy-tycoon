// Ficha técnica da galáxia selecionada.
import { describe, apparentMag } from '../universe/galaxy.js';
import { lookFrom } from '../universe/reddening.js';
import { redshift, lightTravel } from '../universe/cosmology.js';
import { AU_PER_LY, MSUN_KG } from '../config.js';
import { big, bigOf, dist, esc, money, num, sci } from '../core/format.js';
import { NEBULA_TABS, liveNebula, nebulaHead } from './nebula-sheet.js';
import { BODY_TABS, bodyHead, systemTab } from './planet-sheet.js';
import { haloCount } from '../stellar/census.js';
import { gapTo } from './hud.js';
import { systemOf } from '../planet/system.js';
import { STAR_TABS, liveStar, starHead } from './star-sheet.js';

const $ = (s) => document.querySelector(s);
const M = 'M<sub>☉</sub>';

/** Linhas [rótulo, valor, chave]: em objetos reais, a chave diz se o valor é observado ou estimado. */
export const rows = (d, list) => `<dl>${list.filter(Boolean).map(([k, v, key]) => `<div><dt>${k}</dt><dd>${v}${d.est?.has(key) ? '<small>estimado</small>' : ''}</dd></div>`).join('')}</dl>`;

const TABS = {
  galaxy(d, g) {
    const halo = haloCount(g), z = d.zMeasured ?? redshift(d.earthDistance);
    return (d.note ? `<p class="note">${esc(d.note)}</p>` : '') + rows(d, [
      ['Classe de Hubble', esc(d.hubble)], ['Tipo', esc(d.family)], d.con && ['Constelação', esc(d.con)], d.alias && ['Outros nomes', esc(d.alias)],
      ['Distância até a Terra', dist(d.earthDistance)], ['A luz que vemos partiu há', bigOf(lightTravel(d.earthDistance), 'anos')],
      ['Desvio visto da Terra', d.earthDistance > 4.4e10 ? 'no horizonte observável' : `z = ${num(z, z < 0.1 ? 5 : 3)}`], ['Desvio visto daqui', '<span data-live="z"></span>'],
      ['Diâmetro', dist(d.diameter), 'diameter'], d.half && ['Raio de meia-luz', dist(d.half)], ['Idade', bigOf(d.age * 1e9, 'anos'), 'age'],
      ['Massa total', bigOf(d.total, M), 'total'], ['Halo de matéria escura', bigOf(d.halo, M), 'halo'], ['Massa em estrelas', bigOf(d.stars, M), 'stars'],
      ['Gás interestelar', d.gas ? bigOf(d.gas, M) : 'não detectado', 'gas'], d.dust && ['Poeira', bigOf(d.dust, M), 'dust'], ['Estrelas', num(d.starCount, 0), 'starCount'], halo > 0 && ['Estrelas do halo, além dessas', num(halo, 0)],
      ['Formação estelar', d.sfr ? `${num(d.sfr, d.sfr < 0.01 ? 4 : 2)} ${M}/ano` : 'encerrada', 'sfr'], ['Metalicidade', `${num(d.z, d.z < 0.1 ? 4 : 2)} × solar`, 'z'],
      !d.hideLight && ['Luminosidade', bigOf(d.lum, 'L<sub>☉</sub>'), 'lum'], !d.hideLight && ['Magnitude absoluta', num(d.absMag, 2), 'lum'], !d.hideLight && ['Magnitude aparente daqui', '<span data-live="mag"></span>'],
      ['Índice de cor B−V', num(d.bv, 2), 'bv'], [d.dispersion ? 'Dispersão de velocidades' : 'Velocidade de rotação', `${num(d.velocity, 1)} km/s`, 'velocity'],
    ]) + (d.source ? `<p class="note">Fonte: ${esc(d.source)}</p>` : '');
  },
  hole(d) {
    const b = d.bh, au = b.rs * AU_PER_LY, note = b.note ? `<p class="note">${esc(b.note)}</p>` : '';
    if (b.none) return `<p class="lead"><b>Nenhum buraco negro central conhecido</b></p>${note || '<p class="note">Até hoje, as observações não revelaram um buraco negro supermassivo nesta galáxia. Dá para visitar o centro dela, mas lá só há estrelas.</p>'}`;
    return `<p class="lead"><b>${esc(b.status)}</b>${b.jets ? ', com jatos relativísticos' : b.active ? ', sem jatos' : ', sem jatos nem brilho relevante'}</p>${note}` + rows(d, [
      ['Massa', bigOf(b.mass, M), 'bh'], ['Raio do horizonte', dist(b.rs), 'bh'], ['Spin (a*)', num(b.spin, 3), 'spin'],
      ['Esfera de fótons', dist(b.rs * 1.5), 'bh'], ['Órbita estável mais interna', dist(b.rs * b.iscoRs), 'spin'], ['Sombra aparente', `${num(au * 5.196, au < 1 ? 2 : 0)} UA`, 'bh'],
      ['Taxa de Eddington', b.edd >= 0.001 ? `${num(b.edd * 100, 1)}%` : sci(b.edd), 'edd'], ['Consumo de matéria', `${b.accretion >= 0.001 ? num(b.accretion, 3) : sci(b.accretion)} ${M}/ano`, 'accretion'],
      ['Luminosidade do disco', bigOf(b.lum, 'L<sub>☉</sub>'), 'edd'], ['Temperatura de pico do disco', `${big(b.diskTemp)} K`, 'diskTemp'],
      b.jets && ['Alcance dos jatos', dist(b.jetLen * d.diameter / 2)], b.jets && ['Velocidade dos jatos', `${num(b.jetSpeed * 100, 2)}% da luz`, 'jetSpeed'],
      ['Densidade média', `${big(b.density)} kg/m³`, 'bh'], ['Temperatura de Hawking', sci(b.hawking, 'K'), 'bh'], ['Evaporação de Hawking', sci(b.lifetime, 'anos'), 'bh'],
    ]);
  },
  resources(d) {
    const list = d.resources.filter((r) => r.kg > 0).sort((a, b) => b.value - a.value), top = list[0].value;
    return `<p class="lead">Avaliação sobre ${sci(d.baryons * MSUN_KG, 'kg')} de matéria comum. Matéria escura${d.bh.none ? '' : ' e buraco negro'} acompanha${d.bh.none ? '' : 'm'} sem custo.</p><ul class="ores">${list.map((r) => `<li>
      <b>${r.name}</b><span>${money(r.value)}</span><i style="width:${Math.max(0.4, 100 * Math.sqrt(r.value / top)).toFixed(1)}%"></i>
      <small>${sci(r.kg, 'kg')}</small><small>US$ ${num(r.usd, r.usd < 10 ? 3 : 0)}/kg</small></li>`).join('')}</ul>`;
  },
};

/** Foto do objeto no alto da primeira aba, feita com os mesmos shaders do voo. */
const photo = (g) => { const k = Math.min(2, Math.max(1, devicePixelRatio || 1)); return `<canvas class="photo${g.central ? ' full' : ''}" width="${Math.round(368 * k)}" height="${Math.round(207 * k)}" data-thumb="${g.id}" role="img" aria-label="Foto do objeto"></canvas>`; };
const FRONT = ['core', 'galaxy', 'star', 'neb', 'body'];

/** O buraco negro central tem ficha própria, com os mesmos dados da aba da galáxia. */
const coreHead = (o) => { const d = describe(o.g); return { name: o.name, kind: d.bh.mass < 1e5 ? 'Buraco negro central' : 'Buraco negro supermassivo', code: `Centro da galáxia ${d.name}` }; };

export class Dossier {
  constructor(game, act) {
    this.game = game; this.act = act; this.tab = 'galaxy'; this.starTab = 'star'; this.nebTab = 'neb'; this.bodyTab = 'body'; this.g = null; this.paint = []; this.el = $('#dossier');
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tab) { this[this.g.body ? 'bodyTab' : this.g.neb ? 'nebTab' : this.g.star ? 'starTab' : 'tab'] = b.dataset.tab; this.body(); }
      else if (b.dataset.body) act.visit(act.byId(b.dataset.body));
      else if (b.dataset.act) act[b.dataset.act](this.g);
    });
    game.on(() => this.g && !this.small(this.g) && this.foot());
  }
  small(g) { return !!(g.star || g.neb || g.body || g.central); }
  show(g) {
    this.g = g; this.el.hidden = !g; if (!g) return;
    const small = this.small(g); for (const id of ['#d-tabs', '#d-foot']) $(id).hidden = small; $('#s-foot').hidden = !small; $('#s-tabs').hidden = g.star !== true; $('#s-tabs').firstChild.textContent = g.s?.kind === 'bh' ? 'Dados' : 'Estrela'; $('#n-tabs').hidden = !g.neb; $('#p-tabs').hidden = !g.body;
    if (small) { // a estrela abre na aba do sistema quando é nele que a pessoa está interessada
      $('#s-visit').textContent = (g.body && g.kind !== 'moon') || g.central || g.s?.kind === 'bh' ? 'Viajar até ele' : 'Viajar até ela'; $('#s-system').hidden = !(g.star && systemOf(g.body ? g.star : g).alive); $('#s-host').textContent = g.body ? (g.parent ? `Ver ${g.parent.name}` : g.star.s.kind === 'bh' ? 'Ver o buraco negro' : 'Ver a estrela') : 'Ver a galáxia'; $('#s-visit').style.gridColumn = $('#s-system').hidden ? 'auto' : '';
      const h = g.central ? coreHead(g) : g.body ? bodyHead(g) : g.neb ? nebulaHead(g) : starHead(g); $('#d-name').textContent = h.name; $('#d-kind').textContent = h.kind; $('#d-code').textContent = h.code; return this.body(); }
    const d = describe(g);
    $('#d-name').textContent = d.name; $('#d-code').textContent = d.real ? `Objeto real, constelação: ${d.con}` : d.code; $('#d-kind').textContent = d.real ? d.family : `${d.family} ${d.hubble}`;
    $('#d-dive').disabled = d.bh.none; $('#d-dive').textContent = d.bh.none ? 'Sem buraco negro' : 'Ir ao buraco negro';
    this.body(); this.foot();
  }
  body() {
    const { star, neb, body, central } = this.g, tab = central ? 'core' : body ? this.bodyTab : neb ? this.nebTab : star ? this.starTab : this.tab;
    for (const b of this.el.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === tab);
    $('#d-body').innerHTML = (FRONT.includes(tab) ? photo(this.g) : '') + (central ? TABS.hole(describe(this.g.g)) : body ? BODY_TABS[tab](this.g) : star && tab === 'system' ? systemTab(this.g) : neb ? NEBULA_TABS[tab](this.g) : star ? STAR_TABS[tab](this.g) : TABS[tab](describe(this.g), this.g)); $('#d-body').scrollTop = 0; this.paint = [...$('#d-body').querySelectorAll('[data-thumb]')].filter((c) => !this.act.recall(c));
  }
  foot() {
    const d = describe(this.g), deed = this.game.deed(this.g.id), short = d.price - this.game.balance;
    $('#d-price').textContent = money(deed ? deed.price : d.price);
    $('#d-note').textContent = deed ? `Sua desde ${new Date(deed.at).toLocaleDateString('pt-BR')}` : short > 0 ? `Faltam ${money(short)}` : 'Cabe no seu caixa';
    const b = $('#d-buy'); b.textContent = deed ? 'Ver contrato' : 'Comprar'; b.classList.toggle('owned', !!deed);
  }
  live(ly) {
    if (!this.g) return;
    $('#d-dist').textContent = `a ${gapTo(this.g, ly)} de você`;
    const c = this.paint[0]; if (c && this.act.thumb(this.act.byId(c.dataset.thumb), c) !== false) this.paint.shift(); // um retrato por quadro
    const far = this.el.querySelector('[data-live=far]'); if (far) far.textContent = gapTo(this.g, ly);
    const shift = this.el.querySelector('[data-live=z]'); if (shift) { const z = redshift(ly); shift.textContent = z < 5e-6 ? 'nenhum, cor original' : `z = ${num(z, z < 0.1 ? 5 : 3)}, ${lookFrom(ly)}`; }
    const el = this.el.querySelector('[data-live=mag]'); if (el) el.textContent = num(this.g.neb ? liveNebula(this.g, ly) : this.g.star ? liveStar(this.g, ly) : apparentMag(describe(this.g), ly), 1);
  }
}
