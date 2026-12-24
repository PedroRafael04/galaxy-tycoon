// Gaveta esquerda, com dois usos: Bússola Cósmica (objetos reais e a vizinhança da nave) e catálogo de propriedades.
import { describe } from '../universe/galaxy.js';
import { galaxyById } from '../universe/cells.js';
import { COMPASS, GROUPS } from '../universe/atlas.js';
import { dist, esc, money, num } from '../core/format.js';
import { STAR_GROUPS, starCompass } from '../stellar/famous.js';
import { describeStar, starMag } from '../stellar/star.js';
import { GROUPS_NEB } from '../data/nebulae.js';
import { nebulaCompass, TYPES } from '../nebula/catalog.js';
import { describeBody } from '../planet/describe.js';
import { GROUPS_WORLD, worldCompass } from '../planet/atlas.js';
import { isGas } from '../planet/physics.js';
import { describeNebula } from '../nebula/describe.js';

const $ = (s) => document.querySelector(s);
const FILTERS = {
  all: ['Todas', () => true], fit: ['Cabem no caixa', (e, game) => e.d.price <= game.balance && !game.deed(e.g.id)],
  real: ['Objetos reais', (e) => e.d.real], active: ['Núcleo ativo', (e) => e.d.bh.active], jets: ['Com jatos', (e) => e.d.bh.jets], ring: ['Anelares', (e) => e.g.family === 'R'],
  spiral: ['Espirais', (e) => e.g.family[0] === 'S' && e.g.family !== 'S0'], ell: ['Elípticas', (e) => e.g.family === 'E'], irr: ['Irregulares', (e) => e.g.family === 'Irr'], len: ['Lenticulares', (e) => e.g.family === 'S0'],
};
/** O terceiro item marca os filtros que olham as galáxias em volta da nave, e não o banco de objetos reais. */
const NEARBY = Object.fromEntries(Object.entries(FILTERS).filter(([k]) => k !== 'real').map(([k, [name, ok]]) => [`here-${k}`, [`Perto: ${name.toLowerCase()}`, ok, true]]));
const GROUP_FILTERS = { ...NEARBY, all: ['Todas as reais', () => true], ...Object.fromEntries(Object.entries(GROUPS).map(([k, name]) => [k, [name, (e) => e.group === k]])),
  holes: ['Com buraco negro conhecido', (e) => !e.d.bh.none && !e.d.est.has('bh')], fit: ['Reais que cabem no caixa', FILTERS.fit[1]] };
const SORT = { atlas: ['Por grupo', () => 0], near: ['Mais próximas', (a, b) => a.ly - b.ly], cheap: ['Mais baratas', (a, b) => a.price - b.price], rich: ['Mais valiosas', (a, b) => b.price - a.price],
  size: ['Maior diâmetro', (a, b) => b.d.diameter - a.d.diameter], hole: ['Maior buraco negro', (a, b) => (b.d.bh.none ? 0 : b.d.bh.mass) - (a.d.bh.none ? 0 : a.d.bh.mass)], recent: ['Compra mais recente', (a, b) => (b.at ?? 0) - (a.at ?? 0)] };
const STAR_FILTERS = { 'here-hole': ['Perto: buracos negros', () => true, 'hole'], 'here-pair': ['Perto: estrelas duplas', () => true, 'pair'], 'here-duo': ['Perto: planetas de duas estrelas', () => true, 'duo'], all: ['Todos os grupos', () => true], ...Object.fromEntries(Object.entries(STAR_GROUPS).map(([k, name]) => [k, [name, (e) => e.group === k]])),
  flag: ['Na bandeira do Brasil', (e) => e.g.uf], naked: ['Visíveis a olho nu da Terra', (e) => e.d.magEarth < 6], double: ['Estrelas duplas reais', (e) => e.g.pair], sunlike: ['Parecidas com o Sol', (e) => e.g.s.kind === 'ms' && e.d.T > 5300 && e.d.T < 6100] };
Object.assign(SORT, { sgroup: ['Por grupo', () => 0], snear: ['Mais próximas', (a, b) => a.ly - b.ly], sbright: ['Mais brilhantes vistas da Terra', (a, b) => a.d.magEarth - b.d.magEarth], slum: ['Mais luminosas', (a, b) => b.d.L - a.d.L],
  ssize: ['Maior raio', (a, b) => b.d.radius - a.d.radius], smass: ['Maior massa', (a, b) => b.d.mass - a.d.mass], shot: ['Mais quentes', (a, b) => b.d.T - a.d.T], sold: ['Mais antigas', (a, b) => b.d.age - a.d.age] });
const kinds = (t) => (e) => e.g.type === t;
const NEB_FILTERS = { here: ['Perto de você, nesta galáxia', () => true, () => true], ...Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [`here-${k}`, [`Perto de você: ${v.many}`, () => true, (t) => t === k]])),
  all: ['Todas as reais', () => true], ...Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [k, [`Reais: ${v.many}`, kinds(k)]])) };
Object.assign(SORT, { ngroup: ['Por grupo', () => 0], nnear: ['Mais próximas', (a, b) => a.ly - b.ly], nsize: ['Maiores', (a, b) => b.d.diameter - a.d.diameter], nyoung: ['Mais jovens', (a, b) => a.d.age - b.d.age], nearth: ['Mais próximas da Terra', (a, b) => a.d.fromEarth - b.d.fromEarth] });
const solar = (k) => (e) => e.group === k, exoplanet = (e) => ['famous', 'temperate', 'exo'].includes(e.group);
const WORLD_FILTERS = { here: ['Neste sistema', () => true], all: ['Todos os reais', () => true], planet: ['Planetas do Sistema Solar', solar('planet')], moon: ['Luas do Sistema Solar', solar('moon')], dwarf: ['Planetas anões', solar('dwarf')], small: ['Asteroides e cometas', (e) => e.group === 'asteroid' || e.group === 'comet'],
  exo: ['Exoplanetas', exoplanet], zone: ['Exoplanetas na zona habitável', (e) => exoplanet(e) && e.d.place?.startsWith('Na ')], rocky: ['Exoplanetas sólidos', (e) => exoplanet(e) && !e.g.gas], giant: ['Gigantes e mini-Netunos', (e) => exoplanet(e) && isGas(e.g.cls)], lava: ['Mundos de lava', (e) => e.g.cls === 'lava'], ringed: ['Com anéis', (e) => e.g.rings], many: ['Sistemas com 5 ou mais planetas', (e) => exoplanet(e) && e.g.system.bodies.length > 4] };
Object.assign(SORT, { wgroup: ['Por grupo', () => 0], wnear: ['Mais próximos', (a, b) => a.ly - b.ly], wearth: ['Mais próximos da Terra', (a, b) => a.d.fromEarth - b.d.fromEarth], wlike: ['Mais parecidos com a Terra', (a, b) => (b.d.esi ?? -1) - (a.d.esi ?? -1)], wsize: ['Maiores', (a, b) => b.g.km - a.g.km], wsmall: ['Menores', (a, b) => a.g.km - b.g.km], whot: ['Mais quentes', (a, b) => b.g.T - a.g.T], wcold: ['Mais frios', (a, b) => a.g.T - b.g.T], wyear: ['Ano mais curto', (a, b) => a.d.year - b.d.year] });
const WORLD_CAP = 160;
const MODES = {
  planets: { title: 'Bússola Cósmica', sorts: ['wgroup', 'wnear', 'wearth', 'wlike', 'wsize', 'wsmall', 'whot', 'wcold', 'wyear'], filters: WORLD_FILTERS },
  nebulae: { title: 'Bússola Cósmica', sorts: ['ngroup', 'nnear', 'nearth', 'nsize', 'nyoung'], filters: NEB_FILTERS },
  stars: { title: 'Bússola Cósmica', sorts: ['sgroup', 'snear', 'sbright', 'slum', 'ssize', 'smass', 'shot', 'sold'], filters: STAR_FILTERS },
  compass: { title: 'Bússola Cósmica', sorts: ['atlas', 'near', 'size', 'hole', 'rich', 'cheap'], filters: GROUP_FILTERS },
  catalog: { title: 'Propriedades', sorts: ['recent', 'rich', 'near', 'hole'], filters: FILTERS },
};
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[−–]/g, '-');

/** Na busca, os objetos célebres vêm antes das anãs de nome parecido. */
const famous = (e) => (e.d.real && !/^Local Volume/.test(e.d.source) ? 1 : 0);

export class Drawer {
  constructor(game, act, byId) {
    this.game = game; this.act = act; this.byId = byId; this.el = $('#drawer'); this.mode = null; this.set = 'compass';
    $('#w-swap').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.set !== this.mode) { this.set = b.dataset.set; this.show(this.set); } });
    for (const id of ['#w-filter', '#w-sort', '#w-search']) $(id).addEventListener('input', () => { if (id === '#w-filter' && this.mode === 'stars') $('#w-sort').value = $('#w-filter').value.startsWith('here') ? 'snear' : 'sgroup'; if (id === '#w-filter' && this.mode === 'compass') $('#w-sort').value = $('#w-filter').value.startsWith('here') ? 'near' : 'atlas'; this.render(); $('#w-list').scrollTop = 0; });
    $('#w-close').addEventListener('click', () => this.open(null));
    $('#w-list').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]'); if (!b) return;
      const g = byId(b.dataset.id); if (g) act[b.dataset.act](g);
    });
    game.on(() => this.mode && this.render());
    // Miniaturas são pintadas só quando aparecem na lista
    this.queue = new Set();
    this.watch = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { this.queue.add(e.target); this.watch.unobserve(e.target); } }, { root: $('#w-list'), rootMargin: '300px' });
  }

  open(mode) {
    const same = this.mode === mode || (mode === 'compass' && ['stars', 'planets', 'nebulae'].includes(this.mode));
    if (!same && mode === 'compass') { this.set = this.act.systemHere() && this.set !== 'nebulae' ? 'planets' : this.act.current() && this.set === 'compass' ? 'stars' : this.set; mode = this.set; } // dentro de uma galáxia, a bússola abre nas estrelas
    this.show(same ? null : mode);
  }

  show(mode) {
    this.mode = mode; this.el.hidden = !mode;
    for (const m of ['compass', 'catalog']) $(`#b-${m}`).setAttribute('aria-pressed', mode === m || (m === 'compass' && ['stars', 'planets', 'nebulae'].includes(mode)));
    if (!mode) return;
    this.act.opened?.(); $('#w-swap').hidden = !['compass', 'stars', 'planets', 'nebulae'].includes(mode);
    for (const b of $('#w-swap').children) b.setAttribute('aria-pressed', b.dataset.set === mode);
    const m = MODES[mode];
    $('#w-title').textContent = m.title; $('#w-search').value = '';
    $('#w-search').placeholder = mode === 'compass' ? 'Andrômeda, M87, TON 618…' : mode === 'planets' ? 'Titã, TRAPPIST-1, Vênus…' : mode === 'nebulae' ? 'Órion, M57, supernova…' : mode === 'stars' ? 'Nome, código ou número' : 'Nome ou classe';
    $('#w-filter').innerHTML = Object.entries(m.filters).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('');
    $('#w-sort').innerHTML = m.sorts.map((k) => `<option value="${k}">${SORT[k][0]}</option>`).join('');
    if (mode === 'nebulae') { const cur = this.act.current(), real = !cur || nebulaCompass().some((n) => n.g === cur); $('#w-filter').value = real ? 'all' : 'here'; }
    if (mode === 'stars') { $('#w-filter').value = 'all'; this.hood = null; }
    if (mode === 'planets') $('#w-filter').value = this.act.systemHere() ? 'here' : 'all';
    if (mode === 'compass') { $('#w-filter').value = 'all'; this.found = null; }
    this.render(); $('#w-list').scrollTop = 0;
  }

  /** Galáxias em volta da nave. A lista é refeita quando a nave muda de vizinhança. */
  around() {
    if (!this.found) { this.found = this.act.around().map(({ g, ly }) => { const d = describe(g); return { g, d, ly, name: d.name, price: d.price }; }); this.foundAt = performance.now(); }
    return this.found;
  }
  /** Alguma das vizinhas mais próximas ficou bem mais perto ou mais longe? */
  get moved() { return !!this.found && performance.now() - this.foundAt > 1500 && (!this.found.length || this.found.slice(0, 5).some(({ g, ly }) => Math.abs(this.act.distance(g) - ly) > Math.max(5e5, ly * 0.3))); }

  entries() {
    const near = this.act.distance;
    if (this.mode === 'stars') return (this.known ??= starCompass().map((g) => { const d = describeStar(g); return { g, group: g.group, d: { ...d, magEarth: g.mag ?? starMag(d, d.fromEarth) }, name: d.name }; })).map((e) => ({ ...e, ly: near(e.g) }));
    if (this.mode === 'compass') return COMPASS.map(({ g, group }) => { const d = describe(g); return { g, d, group, ly: near(g), name: d.name, price: d.price }; });
    return this.game.owned.map((o) => { const g = galaxyById(o.id); return g && { g, d: describe(g), ly: near(g), name: o.name, price: o.price, at: o.at }; }).filter(Boolean);
  }

  render() {
    if (this.mode === 'stars') return this.renderStars();
    if (this.mode === 'nebulae') return this.renderNebulae();
    if (this.mode === 'planets') return this.renderWorlds();
    const { mode, game } = this, q = fold($('#w-search').value.trim()), [, ok, here] = MODES[mode].filters[$('#w-filter').value], own = here ? [] : this.entries();
    const near = here || (q && mode === 'compass') ? this.around() : [], ids = new Set(own.map((e) => e.g.id)), all = own.concat(near.filter((e) => !ids.has(e.g.id))), total = here ? near.length : own.length; // a busca por nome vale também para as vizinhas
    const pick = $('#w-sort').value, sort = here && pick === 'atlas' ? 'near' : pick; this.local = near.length > 0 || !!here;
    const list = all.filter((e) => ok(e, game) && (!q || fold(`${e.name} ${e.d.code} ${e.d.alias} ${e.d.hubble} ${e.d.family} ${e.d.con ?? ''}`).includes(q))).sort((a, b) => (q ? famous(b) - famous(a) : 0) || SORT[sort][1](a, b)).slice(0, here ? 120 : 400);
    $('#w-sum').textContent = here ? `As ${total} galáxias mais próximas de você. A lista acompanha a nave.` : mode === 'compass' ? `${total} galáxias e quasares reais, na posição verdadeira do céu`
      : total ? `${total} ${total === 1 ? 'galáxia' : 'galáxias'}, patrimônio de ${money(game.patrimony)}` : 'Nenhuma galáxia no seu nome ainda.';
    let group = null;
    $('#w-list').innerHTML = list.map(({ g, d, ly, name, price, group: kin }) => {
      const head = sort === 'atlas' && !q && kin !== group ? `<li class="group">${GROUPS[group = kin]}</li>` : '';
      const hole = d.bh.none ? '' : d.bh.jets ? ', jatos' : d.bh.active ? ', núcleo ativo' : '';
      return `${head}<li><button class="card" data-id="${g.id}" data-act="select"><canvas width="96" height="96" data-thumb="${g.id}"></canvas>
      <span><b>${esc(name)}</b><small>${esc(d.family)}${d.real ? '' : ' ' + esc(d.hubble)}${hole}</small><small>a ${dist(ly)}</small>
      <em>${money(price)}${mode !== 'catalog' && game.deed(g.id) ? ' (sua)' : ''}</em></span></button>
      <button class="go" data-id="${g.id}" data-act="visit">Viajar</button></li>`;
    }).join('') || `<li class="none">${mode === 'catalog' && !total ? 'Abra a Bússola Cósmica, escolha uma galáxia e assine seu primeiro contrato.' : here ? 'Nenhuma galáxia próxima corresponde à busca. Troque o filtro ou voe até outra região.' : mode === 'compass' ? 'Nenhuma galáxia real ou próxima com esse nome. Tente o número de catálogo, como M31 ou NGC 1300.' : 'Nada corresponde a este filtro. Troque o filtro ou voe até outra região.'}</li>`;
    this.frames();
  }

  /** Buracos negros ou pares em volta da nave. */
  around2(host, kind) {
    const key = `${host.id}${kind}`; if (this.hood?.key !== key) this.hood = { key, list: this.act.nearStars(host, kind).map((g) => { const d = describeStar(g); return { g, group: g.group, d: { ...d, magEarth: starMag(d, d.fromEarth) }, name: d.name }; }) };
    return this.hood.list.map((e) => ({ ...e, ly: this.act.distance(e.g) }));
  }

  renderStars() {
    const raw = $('#w-search').value.trim(), q = fold(raw), all = this.entries(), sort = $('#w-sort').value, [, ok, near] = STAR_FILTERS[$('#w-filter').value], host = this.act.current() ?? galaxyById('0.0.0.0.0'), total = describe(host).starCount;
    const text = (e) => fold(`${e.name} ${e.g.alias} ${e.d.cls} ${e.d.title} ${e.g.con} ${e.g.uf ?? ''}`), src = near && !q ? this.around2(host, near) : all, list = src.filter((e) => ok(e) && (!q || text(e).includes(q))).sort((a, b) => (q ? fold(b.name).startsWith(q) - fold(a.name).startsWith(q) : 0) || SORT[sort][1](a, b));
    const n = /^[\d.\s]+$/.test(raw) ? +raw.replace(/\D/g, '') : 0; // um número leva direto à estrela correspondente da galáxia atual
    const hit = n >= 1 && n <= total ? this.act.byNumber(host, n) : raw && this.act.byCode(host, raw);
    if (hit) { const g = hit, d = describeStar(g); list.unshift({ g, d, name: d.name, ly: this.act.distance(g), exact: true }); }
    $('#w-sum').textContent = near && !q ? { hole: `Os ${src.length} buracos negros mais próximos de você em ${describe(host).name}.`, pair: `As ${src.length} estrelas duplas mais próximas de você.`, duo: `${src.length} estrelas duplas próximas com planetas em volta das duas.` }[near] : `${all.length} estrelas e buracos negros reais, no lugar certo do céu. Para achar qualquer outra de ${describe(host).name}, digite o código dela ou um número de 1 a ${num(total, 0)}.`;
    this.host = host; let group = null;
    $('#w-list').innerHTML = list.map(({ g, d, ly, name, group: own, exact }) => `${sort === 'sgroup' && !q && own !== group ? `<li class="group">${STAR_GROUPS[group = own]}</li>` : ''}<li><button class="card" data-id="${g.id}" data-act="select"><canvas width="96" height="96" data-thumb="${g.id}"></canvas>
      <span><b>${esc(name)}</b><small>${d.hole ? esc(d.cls) : `${esc(d.title)} ${esc(d.cls)}`}</small><small>a ${dist(ly)}</small><em>${d.hole ? `${num(d.mass, 1)} sóis` : exact ? `nº ${num(g.number, 0)} de ${num(total, 0)}` : g.uf ? `Bandeira: ${esc(g.uf)}` : g.con ? esc(g.con) : ''}</em></span></button>
      <button class="go" data-id="${g.id}" data-act="visit">Viajar</button></li>`).join('') || '<li class="none">Nenhuma estrela real com esse nome no banco. Tente outro nome, a constelação ou um número de catálogo, como HD 48915. Códigos de estrelas geradas valem só na galáxia delas.</li>';
    this.frames();
  }

  renderNebulae() {
    const raw = $('#w-search').value.trim(), q = fold(raw), sort = $('#w-sort').value, [, ok, here] = NEB_FILTERS[$('#w-filter').value], host = this.act.current() ?? galaxyById('0.0.0.0.0'), entry = (g) => { const d = describeNebula(g); return { g, d, name: d.name, group: g.group, ly: this.act.distance(g) }; };
    const found = this.act.nebulae(host, here); this.host = host; this.waiting = !found; let list;
    const text = (e) => fold(`${e.name} ${e.d.alias} ${e.d.kind} ${e.d.con} ${e.d.sn ? `supernova ${e.d.sn}` : ''}`);
    if (here && !q) list = (found?.list ?? []).map(entry);
    else { list = nebulaCompass().map(entry).filter((e) => (q || ok(e)) && (!q || text(e).includes(q))); if (q) list.unshift(...this.act.nebulaByCode(host, raw).map(entry)); }
    list.sort((a, b) => (q ? fold(b.name).startsWith(q) - fold(a.name).startsWith(q) : 0) || SORT[here && sort === 'ngroup' ? 'nnear' : sort][1](a, b));
    const c = found?.counts; $('#w-sum').textContent = `${nebulaCompass().length} objetos reais no banco.${c ? ` ${describe(host).name} tem ${num(c.total + nebulaCompass().filter((n) => n.g === host).length, 0)} ao todo: ${num(c.hii, 0)} berçários, ${num(c.pn, 0)} planetárias, ${num(c.snr, 0)} restos de supernova e ${num(c.sn, 0)} ${c.sn === 1 ? 'supernova' : 'supernovas'} entre as geradas.` : ' Mapeando esta galáxia…'}`;
    let group = null;
    $('#w-list').innerHTML = list.map(({ g, d, ly, name, group: own }) => `${sort === 'ngroup' && !q && !here && own !== group ? `<li class="group">${GROUPS_NEB[group = own]}</li>` : ''}<li><button class="card" data-id="${g.id}" data-act="select"><canvas width="96" height="96" data-thumb="${g.id}"></canvas>
      <span><b>${esc(name)}</b><small>${esc(d.kind)}${d.sn ? `, tipo ${esc(d.sn)}` : ''}</small><small>a ${dist(ly)}</small><em>${dist(d.diameter)} de diâmetro</em></span></button>
      <button class="go" data-id="${g.id}" data-act="visit">Viajar</button></li>`).join('') || `<li class="none">${this.waiting ? 'Mapeando as nebulosas desta galáxia…' : here && !q ? 'Nenhuma deste tipo nesta galáxia.' : 'Nenhuma nebulosa com esse nome. Tente o apelido, o número de catálogo, como M42 ou NGC 7293, ou o código de uma nebulosa desta galáxia.'}</li>`;
    this.frames();
  }

  renderWorlds() {
    const q = fold($('#w-search').value.trim()), sort = $('#w-sort').value, key = $('#w-filter').value, ok = WORLD_FILTERS[key][1], sys = this.act.systemHere(), local = key === 'here' && !q; this.where = sys;
    const entry = ({ g, group }) => ({ g, group, d: describeBody(g), name: g.name, ly: this.act.distance(g) }), all = this.worlds ??= worldCompass(), text = (e) => fold(`${e.name} ${e.g.alias ?? ''} ${e.g.code ?? ''} ${e.d.title} ${e.d.star} ${e.d.system} ${e.g.parent ? `lua de ${e.g.parent.name}` : ''}`);
    const src = (local || (q && sys && !sys.real) ? (sys?.bodies ?? []).map((g) => ({ g, group: g.kind })) : []).concat(local ? [] : all), list = src.map(entry).filter((e) => (q || local || ok(e)) && (!q || text(e).includes(q))).sort((a, b) => (q ? fold(b.name).startsWith(q) - fold(a.name).startsWith(q) : 0) || SORT[sort][1](a, b));
    const mine = all.filter((x) => x.g.star.id.endsWith('*sol')).length; $('#w-sum').textContent = local ? (sys ? `${sys.name}: ${list.length} ${list.length === 1 ? 'corpo' : 'corpos'}, do planeta ao asteroide.` : 'Você não está em nenhum sistema estelar.') : `${all.length} corpos reais: ${mine} do Sistema Solar e ${all.length - mine} exoplanetas.${list.length > WORLD_CAP ? ` Mostrando ${WORLD_CAP} de ${list.length}: busque pelo nome ou troque o filtro.` : ''}`;
    let group = null; const names = local ? { ...GROUPS_WORLD, planet: 'Planetas' } : GROUPS_WORLD;
    $('#w-list').innerHTML = list.slice(0, WORLD_CAP).map(({ g, d, ly, name, group: own }) => `${sort === 'wgroup' && !q && own !== group ? `<li class="group">${names[group = own]}</li>` : ''}<li><button class="card" data-id="${g.id}" data-act="select"><canvas width="96" height="96" data-thumb="${g.id}"></canvas>
      <span><b>${esc(name)}</b><small>${esc(d.title)}${g.parent ? ` de ${esc(g.parent.name)}` : ''}</small><small>a ${dist(ly)}</small><em>${num(g.km * 2, g.km < 5 ? 1 : 0)} km, ${num(g.T - 273.15, 0).replace('-', '−')} °C</em></span></button>
      <button class="go" data-id="${g.id}" data-act="visit">Viajar</button></li>`).join('') || `<li class="none">${local ? 'Chegue perto de uma estrela com planetas ou escolha outro filtro para ver os mundos reais.' : 'Nenhum mundo com esse nome no banco. Tente o nome da estrela, como TRAPPIST-1 ou Kepler-186.'}</li>`;
    this.frames();
  }

  /** Prepara as imagens da lista: as já feitas voltam na hora, e as outras esperam aparecer na tela. */
  frames() { this.queue.clear(); this.watch.disconnect(); for (const c of $('#w-list').querySelectorAll('[data-thumb]')) if (!this.act.recall(c)) this.watch.observe(c); }

  /** Pinta uma miniatura por quadro para não travar a cena. */
  tick() {
    if (!this.mode) return;
    if (this.mode === 'compass' && this.local && this.moved && !$('#w-list').matches(':hover')) { this.found = null; this.render(); } // com o cursor na lista, ela não muda de lugar sob o clique
    if (this.mode === 'stars' && this.act.current() && this.act.current() !== this.host) this.render(); // entrou em outra galáxia: a busca por número passa a valer nela
    if (this.mode === 'planets' && this.act.systemHere() !== this.where) this.render();
    if (this.mode === 'nebulae' && (this.waiting || (this.act.current() && this.act.current() !== this.host))) this.render();
    const c = this.queue.values().next().value; if (!c) return;
    this.queue.delete(c); const g = this.byId(c.dataset.thumb); if (g && c.isConnected && this.act.thumb(g, c) === false) this.queue.add(c); // mapa real ainda a caminho
  }
}
