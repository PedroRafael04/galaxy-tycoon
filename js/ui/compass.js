// Bússola Cósmica: escolhe-se o tipo de objeto, e aparecem os filtros dele. A busca olha o banco de objetos reais, de qualquer lugar do universo,
// e os objetos gerados em volta da nave, até o raio escolhido. Quem procura é `compass/scan.js`, em um processo paralelo.
// Com a nave em movimento o painel congela; quando ela para, a busca é refeita no lugar novo.
import { dist, num } from '../core/format.js';
import { describe } from '../universe/galaxy.js';
import { galaxyById } from '../universe/cells.js';
import { len, relative } from '../universe/position.js';
import { KINDS, RADII, START_RADIUS, noun, reachIn, scaleOf } from '../compass/kinds.js';
import { Search } from '../compass/scan.js';
import { Album, card } from './album.js';

const $ = (s) => document.querySelector(s);
const SOME = 40, REST = 300, WAIT = 220; // cartões de cada grupo com tudo junto; milissegundos parada até descongelar; espera depois da última letra digitada
const FEMALE = new Set(['galaxy', 'star', 'moon', 'nebula']);

/** Conversa com o processo paralelo. Se o navegador não o permitir, a mesma busca roda aqui, em fatias de poucos milissegundos por quadro. */
class Seeker {
  constructor(got) { this.got = got; this.turn = 0; this.worker = null; this.alone = false; this.search = null; this.last = null; this.told = 0; }
  open() {
    if (this.worker || this.alone) return; const lone = (e) => { if (this.alone) return; console.warn('A Bússola vai procurar sem o processo paralelo.', e?.message ?? ''); this.alone = true; this.worker?.terminate(); this.worker = null; if (this.last) this.ask(this.last); };
    try { this.worker = new Worker(new URL('../compass/worker.js', import.meta.url), { type: 'module' }); this.worker.onerror = lone; this.worker.onmessage = ({ data }) => { if (data.error) console.error('A busca da Bússola falhou.', data.error); if (data.turn === this.turn) this.got(data); }; } catch (e) { lone(e); }
  }
  /** Nova consulta, que cancela a anterior. `null` só cancela. */
  ask(q) { this.open(); this.turn++; this.last = q; if (this.worker) this.worker.postMessage({ turn: this.turn, q }); else this.search = q && new Search(q); }
  more() { if (this.worker) this.worker.postMessage({ turn: this.turn, more: true }); else if (this.search) { this.search.more(); this.told = 0; } }
  step(now) { const s = this.search; if (!s || s.state !== 'run' && !s.fresh) return; const over = s.advance(5); if (over || now - this.told > 250) { this.told = now; this.got({ turn: this.turn, ...s.report() }); } }
}

export class Compass {
  constructor(game, act, byId) {
    this.game = game; this.act = act; this.byId = byId; this.type = null; this.picks = {}; this.sorts = {}; this.radii = { ...START_RADIUS }; this.origin = 'all'; this.text = ''; this.result = null; this.items = new Map(); this.frozen = false; this.moved = 0; this.from = null; this.focus = false;
    this.seeker = new Seeker((r) => this.got(r)); this.album = new Album($('#k-list'), $('#k-scroll'), act, byId);
    $('#k-types').innerHTML = Object.entries(KINDS).map(([k, v]) => `<button type="button" data-type="${k}">${v.label}</button>`).join('');
    $('#k-types').addEventListener('click', (e) => { const b = e.target.closest('[data-type]'); if (b) this.pick(b.dataset.type); });
    $('#k-search').addEventListener('input', () => { clearTimeout(this.typing); this.typing = setTimeout(() => this.ask(), WAIT); });
    $('#k-form').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(this.typing); if (this.text !== $('#k-search').value.trim()) { this.ask(); this.focus = true; } else { this.focus = true; this.settle(); } });
    $('#k-filters').addEventListener('change', (e) => { const f = e.target.dataset.filter; if (f === 'sort') this.sorts[this.type] = e.target.value; else if (f) this.picks[this.type][f] = e.target.value; this.scales(); this.ask(); });
    $('#k-radius').addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) { this.radii[this.scale] = +b.dataset.r; this.scales(); this.ask(); } });
    $('#k-origin').addEventListener('click', (e) => { const b = e.target.closest('[data-from]'); if (b) { this.origin = b.dataset.from; this.scales(); this.ask(); } });
    $('#k-status').addEventListener('click', () => this.jump());
    $('#k-clear').addEventListener('click', () => { this.picks[this.type] = {}; delete this.sorts[this.type]; $('#k-search').value = ''; this.filters(); this.ask(); });
    $('#k-list').addEventListener('click', (e) => { const b = e.target.closest('[data-more]'); if (!b) return; if (b.dataset.more === 'go') this.seeker.more(); else this.look(b.dataset.more); });
  }
  get scale() { return scaleOf(this.type, this.picks[this.type]); }

  // ---- Abrir, escolher e filtrar ----
  open() {
    if (!this.type) this.pick(this.act.systemHere() ? 'planet' : this.act.current() ? 'star' : 'galaxy', true); // abre no que faz sentido onde a nave está; depois, lembra a última escolha
    this.frozen = false; this.moved = -Infinity; $('#k').classList.remove('frozen'); $('#k-body').inert = false; if (this.act.moving()) this.freeze(); else this.ask();
  }
  close() { clearTimeout(this.typing); this.focus = false; this.seeker.ask(null); }
  pick(type, quiet) {
    if (type === this.type) return; this.type = type; this.picks[type] ??= Object.fromEntries(KINDS[type].filters.filter((f) => f.first).map((f) => [f.key, f.first]));
    for (const b of $('#k-types').children) b.setAttribute('aria-pressed', b.dataset.type === type); $('#k-search').placeholder = KINDS[type].hint; this.filters(); $('#k-scroll').scrollTop = 0; if (!quiet) this.ask();
  }
  filters() {
    const { type } = this, k = KINDS[type], mine = this.picks[type], opt = (key, label, now) => `<option value="${key}"${key === (now ?? '') ? ' selected' : ''}>${label}</option>`, any = FEMALE.has(type) ? 'Todas' : 'Todos';
    $('#k-filters').innerHTML = k.filters.map((f) => `<label>${f.label}<select data-filter="${f.key}">${opt('', f.any ?? (f.key === 'type' ? any : 'Tanto faz'), mine[f.key])}${f.options.map((o) => opt(o.key, o.label, mine[f.key])).join('')}</select></label>`).join('')
      + `<label>Ordem<select data-filter="sort">${opt('near', FEMALE.has(type) ? 'Mais próximas' : 'Mais próximos', this.sorts[type] ?? 'near')}${k.sorts.map(([key, label]) => opt(key, label, this.sorts[type])).join('')}</select></label>`;
    this.scales();
  }
  /** Raio, origem e o botão de limpar, conforme o que está escolhido. */
  scales() {
    const { scale } = this, list = RADII[scale], r = this.radii[scale]; $('#k-reach').hidden = !list || this.origin === 'real';
    if (list) { $('#k-reach-label').textContent = scale === 'mly' ? 'Raio da busca perto de você, em milhões de anos-luz' : 'Raio da busca perto de você, em anos-luz'; $('#k-radius').innerHTML = list.map((x) => `<button type="button" data-r="${x}" aria-pressed="${x === r}">${num(x, 0)}</button>`).join(''); }
    for (const b of $('#k-origin').children) b.setAttribute('aria-pressed', b.dataset.from === this.origin);
    $('#k-clear').hidden = !Object.values(this.picks[this.type]).some(Boolean) && !this.sorts[this.type] && !$('#k-search').value;
  }
  look(origin) { this.origin = origin; this.scales(); this.ask(); this.jump(); }
  /** Rola até os resultados, que ficam abaixo dos filtros. */
  jump() { const box = $('#k-scroll'); box.scrollTop += $('#k-list').getBoundingClientRect().top - box.getBoundingClientRect().top; }
  /** O jogador comprou algo: preços, saldo e marcas de "sua" mudaram. */
  paid() { if (this.type === 'galaxy' && !this.frozen) this.ask(); }

  ask() {
    if (this.frozen) return; this.text = $('#k-search').value.trim(); this.focus = false; this.from = this.act.here(); this.asked = performance.now(); this.scales(); const { type, scale } = this;
    this.seeker.ask({ type, picks: { ...this.picks[type] }, text: this.text, sort: this.sorts[type] ?? 'near', origin: this.origin, radius: this.radii[scale] ?? 0, host: this.act.around()?.id ?? null, pos: this.from, owned: this.game.owned.map((o) => o.id), balance: this.game.balance });
    $('#k').classList.add('busy'); if (this.result?.type !== type) { this.result = null; this.items.clear(); $('#k-list').innerHTML = ''; } $('#k-status').textContent = 'Procurando…';
  }

  // ---- Resultados ----
  got(r) {
    if (this.frozen) return; if (r.error) { $('#k').classList.remove('busy'); $('#k-status').textContent = 'A busca falhou. Troque um filtro para tentar de novo.'; return; }
    this.result = { ...r, type: this.type }; $('#k').classList.toggle('busy', r.state === 'run'); $('#k-status').textContent = this.status(r); this.list(r); if (this.text && this.shown !== r.turn && this.items.size) { this.shown = r.turn; this.jump(); } if (this.focus) this.settle();
  }
  /** O que foi procurado, até onde e se falta algo. */
  status(r) {
    const far = dist(Math.min(r.until, r.radius)), f = FEMALE.has(this.type), got = `${num(r.found, 0)} ${noun(this.type, r.found, this.picks[this.type])}`, host = r.host && galaxyById(r.host), place = host ? describe(host).name : 'nenhuma galáxia';
    if (this.origin === 'real') return `${num(r.reals, 0)} no banco de objetos reais, a qualquer distância.`;
    if (r.scale === 'all' && !host) return `Nenhuma galáxia perto de você. ${num(r.reals, 0)} no banco de objetos reais.`;
    if (r.scale === 'all') return r.state === 'run' && !r.found ? `Mapeando as nebulosas de ${place}…` : `${got} em ${place}.`;
    if (r.state === 'run') return r.until ? `Procurando… ${got} até ${far}.` : 'Procurando…';
    if (r.state === 'page') return `${got} até ${far}. Há mais além dessa distância.`;
    if (r.state === 'time') return `${got} até ${far}. A busca fez uma pausa para não pesar no seu PC.`;
    return r.found ? `${got} a até ${dist(r.radius)} de você.` : `${f ? 'Nenhuma' : 'Nenhum'} perto de você, até ${dist(r.radius)}.`;
  }
  groups(r) {
    const all = this.origin === 'all', cut = (l) => (all ? l.slice(0, SOME) : l), list = [];
    if (r.exact.length) list.push({ key: 'exact', title: 'Resultado exato', items: r.exact, r: -1 });
    if (this.origin !== 'real') { const items = cut(r.local); list.push({ key: 'near', title: 'Perto de você', count: r.found, items, r: this.text ? 2.4 : 0, foot: r.local.length > items.length ? ['near', `Ver ${r.state === 'done' ? `os ${num(r.found, 0)} resultados` : 'todos os resultados'} perto de você`] : r.state === 'time' ? ['go', 'Procurar mais longe'] : r.state === 'page' || r.found > r.local.length ? ['go', 'Mostrar mais'] : null, none: r.state === 'run' ? '' : this.empty(r) }); }
    if (r.core.length) list.push({ key: 'core', title: 'No centro desta galáxia', items: r.core, r: this.text ? 2.5 : 0 });
    if (this.origin !== 'near') { const items = cut(r.real); list.push({ key: 'real', title: 'Banco de objetos reais', count: r.reals, items, r: items[0]?.r ?? 1, foot: r.reals > items.length ? (all ? ['real', `Ver os ${num(r.reals, 0)} do banco`] : ['go', 'Mostrar mais']) : null, none: this.origin === 'real' ? 'Nenhum objeto real corresponde. Troque um filtro ou o nome.' : '' }); }
    if (r.other.length) list.push({ key: 'other', title: 'Em outros tipos de objeto', items: r.other, r: r.other[0].r + 0.01 });
    return this.text ? list.sort((a, b) => a.r - b.r) : list;
  }
  empty(r) {
    if (r.scale === 'ly' && !this.act.near(r.radius)) return 'A nave está fora das galáxias, e não há estrelas neste raio. Entre em uma galáxia ou procure pelo nome no banco de objetos reais.';
    return r.scale === 'all' ? 'Nenhuma nebulosa assim nesta galáxia. Troque um filtro.' : `Nada assim até ${dist(r.radius)} de você. Aumente o raio ou troque um filtro.`;
  }
  /** Refaz a lista sem recriar os cartões que continuam nela: a foto e o cursor não piscam enquanto a busca avança. */
  list(r) {
    const root = $('#k-list'), old = this.items, now = new Map(), want = []; const row = (key, html, fill) => { let li = old.get(key); if (!li || li.html !== html) { li = document.createElement('li'); li.html = html; fill?.(li); li.innerHTML = html; li.fresh = true; } now.set(key, li); want.push(li); };
    for (const g of this.groups(r)) {
      if (!g.items.length && !g.none) continue; row(`${g.key}:head`, `<b>${g.title}</b>${g.count ? `<small>${num(g.count, 0)}</small>` : ''}`, (li) => { li.className = 'group'; });
      for (const c of g.items) if (!now.has(c.id)) row(c.id, card({ ...c, where: `a ${dist(c.d)}${c.real && g.key !== 'real' ? ', objeto real' : ''}${g.key === 'other' ? ` (${KINDS[c.type].label.toLowerCase()})` : ''}` }));
      if (!g.items.length) row(`${g.key}:none`, g.none, (li) => { li.className = 'none'; }); if (g.foot && g.items.length || g.foot?.[0] === 'go' && r.state === 'time') row(`${g.key}:foot`, `<button type="button" data-more="${g.foot[0]}">${g.foot[1]}</button>`, (li) => { li.className = 'more'; });
    }
    for (const [key, li] of old) if (now.get(key) !== li) li.remove(); want.forEach((li, i) => { if (root.children[i] !== li) root.insertBefore(li, root.children[i] ?? null); if (li.fresh) { li.fresh = false; this.album.add(li); } }); this.items = now;
  }
  /** Enter na busca: abre a ficha do resultado que melhor combina com o texto, esteja ele onde estiver. */
  settle() {
    const r = this.result; if (!r || r.turn !== this.seeker.turn) return; const first = r.exact[0] ?? [r.real[0], r.other[0]].filter((c) => c && c.r < 3).sort((a, b) => a.r - b.r)[0] ?? r.local[0] ?? r.core[0] ?? r.real[0] ?? r.other[0];
    if (!first) { if (r.state !== 'run') this.focus = false; return; } this.focus = false; const o = this.byId(first.id); if (o) this.act.select(o);
  }

  // ---- Movimento ----
  freeze() { this.frozen = true; clearTimeout(this.typing); this.focus = false; this.seeker.ask(null); $('#k').classList.remove('busy'); $('#k').classList.add('frozen'); $('#k-body').inert = true; }
  /** Uma vez por quadro, com a Bússola aberta. */
  tick() {
    const now = performance.now(); if (this.act.moving()) { this.moved = now; if (!this.frozen) this.freeze(); return; }
    if (this.frozen) { if (now - this.moved < REST) return; this.frozen = false; $('#k').classList.remove('frozen'); $('#k-body').inert = false; this.ask(); }
    else if (now - this.asked > 700 && now - (this.checked ?? 0) > 500) { this.checked = now; const reach = reachIn(this.scale, this.radii[this.scale] ?? 1000); if (len(relative(this.act.here(), this.from)) > reach * 0.02) this.ask(); } // orbitar com o mouse muda a nave de lugar sem que ela tenha velocidade
    this.seeker.step(now); this.album.tick();
  }
}
