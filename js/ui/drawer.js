// Gaveta esquerda, com dois usos: a Bússola Cósmica (compass.js) e o catálogo das galáxias do jogador, que está aqui.
import { describe } from '../universe/galaxy.js';
import { galaxyById } from '../universe/cells.js';
import { dist, money } from '../core/format.js';
import { fold } from '../compass/kinds.js';
import { Album, card } from './album.js';
import { Compass } from './compass.js';

const $ = (s) => document.querySelector(s);
const FILTERS = {
  all: ['Todas', () => true], real: ['Objetos reais', (e) => e.d.real], active: ['Núcleo ativo', (e) => e.d.bh.active], jets: ['Com jatos', (e) => e.d.bh.jets], ring: ['Anelares', (e) => e.g.family === 'R'],
  spiral: ['Espirais', (e) => e.g.family[0] === 'S' && e.g.family !== 'S0'], ell: ['Elípticas', (e) => e.g.family === 'E'], irr: ['Irregulares', (e) => e.g.family === 'Irr'], len: ['Lenticulares', (e) => e.g.family === 'S0'],
};
const SORT = { recent: ['Compra mais recente', (a, b) => (b.at ?? 0) - (a.at ?? 0)], rich: ['Mais valiosas', (a, b) => b.price - a.price], near: ['Mais próximas', (a, b) => a.ly - b.ly], hole: ['Maior buraco negro', (a, b) => (b.d.bh.none ? 0 : b.d.bh.mass) - (a.d.bh.none ? 0 : a.d.bh.mass)] };
const options = (list) => Object.entries(list).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');

export class Drawer {
  constructor(game, act, byId) {
    this.game = game; this.act = act; this.el = $('#drawer'); this.mode = null; this.compass = new Compass(game, act, byId); this.album = new Album($('#w-list'), $('#w-list'), act, byId);
    $('#w-filter').innerHTML = options(FILTERS); $('#w-sort').innerHTML = options(SORT);
    for (const id of ['#w-filter', '#w-sort', '#w-search']) $(id).addEventListener('input', () => { this.render(); $('#w-list').scrollTop = 0; });
    $('#w-close').addEventListener('click', () => this.show(null));
    game.on(() => (this.mode === 'catalog' ? this.render() : this.mode && this.compass.paid()));
  }

  /** Abre um dos usos, ou fecha a gaveta se ele já estava aberto. @param mode 'compass' | 'catalog' */
  open(mode) { this.show(this.mode === mode ? null : mode); }
  show(mode) {
    const was = this.mode; this.mode = mode; this.el.hidden = !mode; for (const m of ['compass', 'catalog']) $(`#b-${m}`).setAttribute('aria-pressed', mode === m); if (was === 'compass' && mode !== was) this.compass.close();
    if (!mode) return; this.act.opened?.(); $('#w-title').textContent = mode === 'compass' ? 'Bússola Cósmica' : 'Propriedades'; $('#w').hidden = mode !== 'catalog'; $('#k').hidden = mode !== 'compass';
    if (mode === 'compass') return this.compass.open(); $('#w-search').value = ''; $('#w-filter').value = 'all'; $('#w-sort').value = 'recent'; this.render(); $('#w-list').scrollTop = 0;
  }

  render() {
    const { game } = this, q = fold($('#w-search').value), own = game.owned.map((o) => { const g = galaxyById(o.id); return g && { g, d: describe(g), ly: this.act.distance(g), name: o.name, price: o.price, at: o.at }; }).filter(Boolean), total = own.length;
    const list = own.filter((e) => FILTERS[$('#w-filter').value][1](e) && (!q || fold(`${e.name} ${e.d.code} ${e.d.alias} ${e.d.hubble} ${e.d.family} ${e.d.con ?? ''}`).includes(q))).sort(SORT[$('#w-sort').value][1]);
    $('#w-sum').textContent = total ? `${total} ${total === 1 ? 'galáxia' : 'galáxias'}, patrimônio de ${money(game.patrimony)}` : 'Nenhuma galáxia no seu nome ainda.';
    $('#w-list').innerHTML = list.map(({ g, d, ly, name, price }) => `<li>${card({ id: g.id, name, line: `${d.family}${d.real ? '' : ` ${d.hubble}`}${d.bh.none ? '' : d.bh.jets ? ', jatos' : d.bh.active ? ', núcleo ativo' : ''}`, where: `a ${dist(ly)}`, mark: money(price) })}</li>`).join('')
      || `<li class="none">${total ? 'Nada corresponde a este filtro. Troque o filtro ou apague a busca.' : 'Abra a Bússola Cósmica, escolha uma galáxia e assine seu primeiro contrato.'}</li>`;
    this.album.refresh();
  }

  /** Uma vez por quadro. */
  tick() { if (this.mode === 'compass') this.compass.tick(); else if (this.mode) this.album.tick(); }
}
