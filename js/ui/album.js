// Fotos em miniatura de uma lista: as já feitas voltam na hora, e as outras são pintadas aos poucos, só quando aparecem na tela.
import { esc } from '../core/format.js';

/** Cartão de um objeto: foto, três linhas e o botão que leva até ele. */
export const card = ({ id, name, line, where, mark }) => `<button class="card" type="button" data-id="${id}" data-act="select"><canvas width="96" height="96" data-thumb="${id}"></canvas>
  <span><b>${esc(name)}</b><small>${esc(line)}</small><small class="far">${esc(where)}</small><em>${esc(mark)}</em></span></button><button class="go" type="button" data-id="${id}" data-act="visit">Viajar</button>`;

export class Album {
  constructor(list, root, act, byId) {
    this.list = list; this.act = act; this.byId = byId; this.queue = new Set();
    this.watch = new IntersectionObserver((seen) => { for (const e of seen) if (e.isIntersecting) { this.queue.add(e.target); this.watch.unobserve(e.target); } }, { root, rootMargin: '300px' });
    list.addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'), o = b && byId(b.dataset.id); if (o) act[b.dataset.act](o); });
  }
  /** Um cartão que acabou de entrar na lista. */
  add(el) { for (const c of el.querySelectorAll('[data-thumb]')) if (!this.act.recall(c)) this.watch.observe(c); }
  /** A lista inteira foi refeita. */
  refresh() { this.queue.clear(); this.watch.disconnect(); this.add(this.list); }
  tick() { if (this.queue.size) this.act.thumbs(this.queue, this.byId); }
}
