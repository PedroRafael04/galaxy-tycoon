// Gaveta esquerda, com três usos: Bússola Estelar (objetos reais), radar (vizinhança) e catálogo de propriedades.
import { describe } from '../universe/galaxy.js';
import { galaxyById } from '../universe/cells.js';
import { COMPASS, GROUPS } from '../universe/atlas.js';
import { dist, esc, money } from '../core/format.js';

const $ = (s) => document.querySelector(s);
const FILTERS = {
  all: ['Todas', () => true], fit: ['Cabem no caixa', (e, game) => e.d.price <= game.balance && !game.deed(e.g.id)],
  real: ['Objetos reais', (e) => e.d.real], active: ['Núcleo ativo', (e) => e.d.bh.active], jets: ['Com jatos', (e) => e.d.bh.jets], ring: ['Anelares', (e) => e.g.family === 'R'],
  spiral: ['Espirais', (e) => e.g.family[0] === 'S' && e.g.family !== 'S0'], ell: ['Elípticas', (e) => e.g.family === 'E'], irr: ['Irregulares', (e) => e.g.family === 'Irr'], len: ['Lenticulares', (e) => e.g.family === 'S0'],
};
const GROUP_FILTERS = { all: ['Todos os grupos', () => true], ...Object.fromEntries(Object.entries(GROUPS).map(([k, name]) => [k, [name, (e) => e.group === k]])),
  holes: ['Com buraco negro conhecido', (e) => !e.d.bh.none && !e.d.est.has('bh')], fit: FILTERS.fit };
const SORT = { atlas: ['Por grupo', () => 0], near: ['Mais próximas', (a, b) => a.ly - b.ly], cheap: ['Mais baratas', (a, b) => a.price - b.price], rich: ['Mais valiosas', (a, b) => b.price - a.price],
  size: ['Maior diâmetro', (a, b) => b.d.diameter - a.d.diameter], hole: ['Maior buraco negro', (a, b) => (b.d.bh.none ? 0 : b.d.bh.mass) - (a.d.bh.none ? 0 : a.d.bh.mass)], recent: ['Compra mais recente', (a, b) => (b.at ?? 0) - (a.at ?? 0)] };
const MODES = {
  compass: { title: 'Bússola Estelar', sorts: ['atlas', 'near', 'size', 'hole', 'rich', 'cheap'], filters: GROUP_FILTERS },
  radar: { title: 'Radar', sorts: ['near', 'cheap', 'rich', 'hole'], filters: FILTERS },
  catalog: { title: 'Propriedades', sorts: ['recent', 'rich', 'near', 'hole'], filters: FILTERS },
};
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[−–]/g, '-');

/** Na busca, os objetos célebres vêm antes das anãs de nome parecido. */
const famous = (e) => (e.d.real && !/^Local Volume/.test(e.d.source) ? 1 : 0);

export class Drawer {
  constructor(game, act) {
    this.game = game; this.act = act; this.el = $('#drawer'); this.mode = null;
    for (const id of ['#w-filter', '#w-sort', '#w-search']) $(id).addEventListener('input', () => { this.render(); $('#w-list').scrollTop = 0; });
    $('#w-close').addEventListener('click', () => this.open(null));
    $('#w-scan').addEventListener('click', () => { this.scan(); this.render(); });
    $('#w-list').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]'); if (!b) return;
      const g = galaxyById(b.dataset.id); if (g) act[b.dataset.act](g);
    });
    game.on(() => this.mode && this.render());
    // Miniaturas são pintadas só quando aparecem na lista
    this.queue = new Set();
    this.watch = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { this.queue.add(e.target); this.watch.unobserve(e.target); } }, { root: $('#w-list'), rootMargin: '300px' });
  }

  open(mode) {
    this.mode = this.mode === mode ? null : mode; this.el.hidden = !this.mode;
    for (const m of Object.keys(MODES)) $(`#b-${m}`).setAttribute('aria-pressed', this.mode === m);
    if (!this.mode) return;
    this.act.opened?.();
    const m = MODES[mode];
    $('#w-title').textContent = m.title; $('#w-scan').hidden = mode !== 'radar'; $('#w-search').value = '';
    $('#w-search').placeholder = mode === 'compass' ? 'Andrômeda, M87, TON 618…' : 'Nome ou classe';
    $('#w-filter').innerHTML = Object.entries(m.filters).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
    $('#w-sort').innerHTML = m.sorts.map((k) => `<option value="${k}">${SORT[k][0]}</option>`).join('');
    if (mode === 'radar') this.scan();
    this.render(); $('#w-list').scrollTop = 0;
  }

  scan() { this.found = this.act.scan().map(({ g, ly }) => { const d = describe(g); return { g, d, ly, name: d.name, price: d.price }; }); }

  entries() {
    const near = this.act.distance;
    if (this.mode === 'radar') return this.found;
    if (this.mode === 'compass') return COMPASS.map(({ g, group }) => { const d = describe(g); return { g, d, group, ly: near(g), name: d.name, price: d.price }; });
    return this.game.owned.map((o) => { const g = galaxyById(o.id); return g && { g, d: describe(g), ly: near(g), name: o.name, price: o.price, at: o.at }; }).filter(Boolean);
  }

  render() {
    const { mode, game } = this, q = fold($('#w-search').value.trim()), all = this.entries(), total = all.length, sort = $('#w-sort').value;
    const ok = MODES[mode].filters[$('#w-filter').value][1];
    const list = all.filter((e) => ok(e, game) && (!q || fold(`${e.name} ${e.d.code} ${e.d.alias} ${e.d.hubble} ${e.d.family} ${e.d.con ?? ''}`).includes(q))).sort((a, b) => (q ? famous(b) - famous(a) : 0) || SORT[sort][1](a, b)).slice(0, mode === 'compass' ? 400 : 80);
    $('#w-sum').textContent = mode === 'compass' ? `${total} galáxias e quasares reais, na posição verdadeira do céu` : mode === 'radar' ? `As ${total} galáxias mais próximas de você`
      : total ? `${total} ${total === 1 ? 'galáxia' : 'galáxias'}, patrimônio de ${money(game.patrimony)}` : 'Nenhuma galáxia no seu nome ainda.';
    let group = null;
    $('#w-list').innerHTML = list.map(({ g, d, ly, name, price, group: own }) => {
      const head = sort === 'atlas' && !q && own !== group ? `<li class="group">${GROUPS[group = own]}</li>` : '';
      const hole = d.bh.none ? '' : d.bh.jets ? ', jatos' : d.bh.active ? ', núcleo ativo' : '';
      return `${head}<li><button class="card" data-id="${g.id}" data-act="select"><canvas width="96" height="96" data-thumb="${g.id}"></canvas>
      <span><b>${esc(name)}</b><small>${esc(d.family)}${d.real ? '' : ' ' + esc(d.hubble)}${hole}</small><small>a ${dist(ly)}</small>
      <em>${money(price)}${mode !== 'catalog' && game.deed(g.id) ? ' (sua)' : ''}</em></span></button>
      <button class="go" data-id="${g.id}" data-act="visit">Viajar</button></li>`;
    }).join('') || `<li class="none">${mode === 'catalog' && !total ? 'Abra a bússola ou o radar, escolha uma galáxia e assine seu primeiro contrato.' : mode === 'compass' ? 'Nenhum objeto real com esse nome no banco. Tente o número de catálogo, como M31 ou NGC 1300.' : 'Nada corresponde a este filtro. Troque o filtro ou voe até outra região.'}</li>`;
    this.queue.clear(); this.watch.disconnect();
    for (const c of $('#w-list').querySelectorAll('[data-thumb]')) this.watch.observe(c);
  }

  /** Pinta uma miniatura por quadro para não travar a cena. */
  tick() {
    if (!this.mode) return;
    const c = this.queue.values().next().value; if (!c) return;
    this.queue.delete(c); const g = galaxyById(c.dataset.thumb); if (g && c.isConnected) this.act.thumb(g, c);
  }
}
