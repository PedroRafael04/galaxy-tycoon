// Cartões com foto das listas da ficha: planetas, luas e estrelas companheiras. O clique viaja até o objeto.
import { esc } from '../core/format.js';
import { describeStar } from '../stellar/star.js';
import { classTitle } from '../planet/physics.js';

const label = (o) => (o.star === true ? [describeStar(o).name, describeStar(o).title] : [o.name, classTitle(o)]);
export const cards = (list) => `<ul class="worlds">${list.map((o) => { const [name, kind] = label(o); return `<li><button type="button" data-body="${o.id}"><canvas width="72" height="72" data-thumb="${o.id}"></canvas><span><b>${esc(name)}</b><small>${esc(kind)}</small></span></button></li>`; }).join('')}</ul>`;
