// Ficha técnica da galáxia selecionada.
import { describe, apparentMag } from '../universe/galaxy.js';
import { redshift } from '../universe/cosmology.js';
import { AU_PER_LY, MSUN_KG } from '../config.js';
import { big, bigOf, dist, esc, money, num, sci } from '../core/format.js';

const $ = (s) => document.querySelector(s);
const rows = (list) => `<dl>${list.filter(Boolean).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const M = 'M<sub>☉</sub>';

const TABS = {
  galaxy(d) {
    const z = redshift(d.earthDistance);
    return rows([
      ['Classe de Hubble', esc(d.hubble)], ['Tipo', d.family], ['Idade', bigOf(d.age * 1e9, 'anos')],
      ['Diâmetro', dist(d.diameter)], ['Massa total', bigOf(d.total, M)], ['Halo de matéria escura', bigOf(d.halo, M)],
      ['Massa em estrelas', bigOf(d.stars, M)], ['Gás interestelar', bigOf(d.gas, M)], ['Poeira', bigOf(d.dust, M)],
      ['Estrelas (estimativa)', big(d.starCount)], ['Formação estelar', `${num(d.sfr, 2)} ${M}/ano`], ['Metalicidade', `${num(d.z, 2)} × solar`],
      ['Luminosidade', bigOf(d.lum, 'L<sub>☉</sub>')], ['Magnitude absoluta', num(d.absMag, 2)], ['Magnitude aparente daqui', '<span data-live="mag"></span>'],
      ['Índice de cor B−V', num(d.bv, 2)], [d.family === 'Elíptica' ? 'Dispersão de velocidades' : 'Velocidade de rotação', `${num(d.velocity, 0)} km/s`],
      ['Distância até a Terra', d.earthDistance ? dist(d.earthDistance) : 'você está em casa'],
      ['Desvio para o vermelho', d.earthDistance > 4.4e10 ? 'no horizonte observável' : `z = ${num(z, z < 0.1 ? 5 : 2)}`],
    ]);
  },
  hole(d) {
    const b = d.bh, au = b.rs * AU_PER_LY;
    return `<p class="lead"><b>${esc(b.status)}</b>${b.jets ? ', com jatos relativísticos' : b.active ? ', sem jatos' : ', sem jatos nem brilho relevante'}</p>` + rows([
      ['Massa', bigOf(b.mass, M)], ['Raio do horizonte', `${dist(b.rs)}`], ['Spin (a*)', num(b.spin, 3)],
      ['Esfera de fótons', dist(b.rs * 1.5)], ['Órbita estável mais interna', dist(b.rs * b.iscoRs)], ['Sombra aparente', `${num(au * 5.196, au < 1 ? 2 : 0)} UA`],
      ['Taxa de Eddington', b.edd >= 0.001 ? `${num(b.edd * 100, 1)}%` : sci(b.edd)], ['Consumo de matéria', `${b.accretion >= 0.001 ? num(b.accretion, 3) : sci(b.accretion)} ${M}/ano`],
      ['Luminosidade do disco', bigOf(b.lum, 'L<sub>☉</sub>')], ['Temperatura de pico do disco', `${big(b.diskTemp)} K`],
      b.jets && ['Alcance dos jatos', dist(b.jetLen * d.diameter / 2)], b.jets && ['Velocidade dos jatos', `${num(b.jetSpeed * 100, 2)}% da luz`],
      ['Densidade média', `${big(b.density)} kg/m³`], ['Temperatura de Hawking', sci(b.hawking, 'K')], ['Evaporação de Hawking', sci(b.lifetime, 'anos')],
    ]);
  },
  resources(d) {
    const list = [...d.resources].sort((a, b) => b.value - a.value), top = list[0].value;
    return `<p class="lead">Avaliação sobre ${sci(d.baryons * MSUN_KG, 'kg')} de matéria comum. Matéria escura e buraco negro acompanham sem custo.</p><ul class="ores">${list.map((r) => `<li>
      <b>${r.name}</b><span>${money(r.value)}</span><i style="width:${Math.max(0.4, 100 * Math.sqrt(r.value / top)).toFixed(1)}%"></i>
      <small>${sci(r.kg, 'kg')}</small><small>US$ ${num(r.usd, r.usd < 10 ? 3 : 0)}/kg</small></li>`).join('')}</ul>`;
  },
};

export class Dossier {
  constructor(game, act) {
    this.game = game; this.act = act; this.tab = 'galaxy'; this.g = null; this.el = $('#dossier');
    this.el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tab) { this.tab = b.dataset.tab; this.body(); }
      else if (b.dataset.act) act[b.dataset.act](this.g);
    });
    game.on(() => this.g && this.foot());
  }
  show(g) {
    this.g = g; this.el.hidden = !g; if (!g) return;
    const d = describe(g);
    $('#d-name').textContent = d.name; $('#d-code').textContent = d.code; $('#d-kind').textContent = `${d.family} ${d.hubble}`;
    this.body(); this.foot();
  }
  body() {
    for (const b of this.el.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', b.dataset.tab === this.tab);
    $('#d-body').innerHTML = TABS[this.tab](describe(this.g)); $('#d-body').scrollTop = 0; this.lastMag = null;
  }
  foot() {
    const d = describe(this.g), deed = this.game.deed(this.g.id), short = d.price - this.game.balance;
    $('#d-price').textContent = money(deed ? deed.price : d.price);
    $('#d-note').textContent = deed ? `Sua desde ${new Date(deed.at).toLocaleDateString('pt-BR')}` : short > 0 ? `Faltam ${money(short)}` : 'Cabe no seu caixa';
    const b = $('#d-buy'); b.textContent = deed ? 'Ver contrato' : 'Comprar'; b.classList.toggle('owned', !!deed);
  }
  live(ly) {
    if (!this.g) return;
    $('#d-dist').textContent = `a ${dist(ly)} de você`;
    const el = this.el.querySelector('[data-live=mag]'); if (el) el.textContent = num(apparentMag(describe(this.g), ly), 1);
  }
}
