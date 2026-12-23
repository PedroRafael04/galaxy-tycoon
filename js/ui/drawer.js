// Gaveta esquerda: radar de galáxias próximas e catálogo de propriedades.
import { describe } from '../universe/galaxy.js';
import { galaxyById } from '../universe/cells.js';
import { dist, esc, money } from '../core/format.js';

const $ = (s) => document.querySelector(s);
const FILTERS = {
  all: ['Todas', () => true], fit: ['Cabem no caixa', (d, g, game) => d.price <= game.balance && !game.deed(g.id)],
  active: ['Núcleo ativo', (d) => d.bh.active], jets: ['Com jatos', (d) => d.bh.jets], ring: ['Anelares', (d) => d.family === 'Anelar'],
  spiral: ['Espirais', (d) => d.family.startsWith('Espiral')], ell: ['Elípticas', (d) => d.family === 'Elíptica'], irr: ['Irregulares', (d) => d.family === 'Irregular'], len: ['Lenticulares', (d) => d.family === 'Lenticular'],
};
const SORT = { near: ['Mais próximas', (a, b) => a.ly - b.ly], cheap: ['Mais baratas', (a, b) => a.price - b.price], rich: ['Mais valiosas', (a, b) => b.price - a.price],
  hole: ['Maior buraco negro', (a, b) => b.d.bh.mass - a.d.bh.mass], recent: ['Compra mais recente', (a, b) => (b.at ?? 0) - (a.at ?? 0)] };

export class Drawer {
  constructor(game, act) {
    this.game = game; this.act = act; this.el = $('#drawer'); this.mode = null;
    $('#w-filter').innerHTML = Object.entries(FILTERS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
    for (const id of ['#w-filter', '#w-sort', '#w-search']) $(id).addEventListener('input', () => this.render());
    $('#w-close').addEventListener('click', () => this.open(null));
    $('#w-scan').addEventListener('click', () => { this.scan(); this.render(); });
    $('#w-list').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]'); if (!b) return;
      const g = galaxyById(b.dataset.id); if (g) act[b.dataset.act](g);
    });
    game.on(() => this.mode && this.render());
  }

  open(mode) {
    this.mode = this.mode === mode ? null : mode; this.el.hidden = !this.mode;
    for (const m of ['radar', 'catalog']) $(`#b-${m}`).setAttribute('aria-pressed', this.mode === m);
    if (!this.mode) return;
    this.act.opened?.();
    const cat = this.mode === 'catalog';
    $('#w-title').textContent = cat ? 'Propriedades' : 'Radar';
    $('#w-scan').hidden = cat; $('#w-search').value = ''; $('#w-filter').value = 'all';
    const sorts = cat ? ['recent', 'rich', 'near', 'hole'] : ['near', 'cheap', 'rich', 'hole'];
    $('#w-sort').innerHTML = sorts.map((k) => `<option value="${k}">${SORT[k][0]}</option>`).join('');
    if (!cat) this.scan();
    this.render(); $('#w-list').scrollTop = 0;
  }

  scan() { this.found = this.act.scan().map(({ g, ly }) => { const d = describe(g); return { g, d, ly, name: d.name, price: d.price }; }); }

  render() {
    const cat = this.mode === 'catalog', game = this.game, q = $('#w-search').value.trim().toLowerCase();
    let list = cat ? game.owned.map((o) => { const g = galaxyById(o.id); return g && { g, d: describe(g), ly: this.act.distance(g), name: o.name, price: o.price, at: o.at }; }).filter(Boolean) : this.found;
    const total = list.length, ok = FILTERS[$('#w-filter').value][1];
    list = list.filter((e) => ok(e.d, e.g, game) && (!q || `${e.name} ${e.d.code} ${e.d.hubble}`.toLowerCase().includes(q))).sort(SORT[$('#w-sort').value][1]).slice(0, 80);
    $('#w-sum').textContent = cat ? (total ? `${total} ${total === 1 ? 'galáxia' : 'galáxias'}, patrimônio de ${money(game.patrimony)}` : 'Nenhuma galáxia no seu nome ainda.')
      : `As ${total} galáxias mais próximas de você`;
    $('#w-list').innerHTML = list.map(({ g, d, ly, name, price }) => `<li>
      <button class="card" data-id="${g.id}" data-act="select"><canvas width="96" height="96" data-thumb="${g.id}"></canvas>
      <span><b>${esc(name)}</b><small>${d.family} ${esc(d.hubble)}${d.bh.jets ? ', jatos' : d.bh.active ? ', núcleo ativo' : ''}</small><small>a ${dist(ly)}</small>
      <em>${money(price)}${!cat && game.deed(g.id) ? ' (sua)' : ''}</em></span></button>
      <button class="go" data-id="${g.id}" data-act="visit">Viajar</button></li>`).join('')
      || `<li class="none">${cat && !total ? 'Abra o radar, escolha uma galáxia e assine seu primeiro contrato.' : 'Nada corresponde a este filtro. Troque o filtro ou voe até outra região.'}</li>`;
    this.queue = [...$('#w-list').querySelectorAll('[data-thumb]')];
  }

  /** Pinta uma miniatura por quadro para não travar a cena. */
  tick() { if (this.mode && this.queue?.length) { const c = this.queue.shift(), g = galaxyById(c.dataset.thumb); if (g && c.isConnected) this.act.thumb(g, c); } }
}
