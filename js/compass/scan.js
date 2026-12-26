// A busca da Bússola Cósmica: o banco de objetos reais, de qualquer lugar do universo, e os objetos gerados em volta da nave.
//
// Em mil anos-luz cabem dezenas de milhões de estrelas, cada uma com o seu sistema. A busca abre as caixas do censo pela distância e só entrega
// uma estrela quando nenhuma caixa fechada pode conter outra mais próxima. Assim, a qualquer momento, ela sabe dizer até onde está completa.
// Roda em fatias (`advance`), em um processo paralelo (`worker.js`) ou, se ele faltar, na própria página. Sem Three.js nem DOM.
import { CELL, LEVELS } from '../config.js';
import { COMPASS } from '../universe/atlas.js';
import { generateCell, galaxyById } from '../universe/cells.js';
import { coreOf } from '../universe/core.js';
import { describe } from '../universe/galaxy.js';
import { len, relative } from '../universe/position.js';
import { turn } from '../universe/sky.js';
import { Census, reachOf } from '../stellar/census.js';
import { DEPTH } from '../stellar/density.js';
import { evolve, lifeMS, visible } from '../stellar/evolution.js';
import { realStars, starCompass } from '../stellar/famous.js';
import { leadOf, pairOf } from '../stellar/binary.js';
import { describeStar } from '../stellar/star.js';
import { systemOf } from '../planet/system.js';
import { worldCompass } from '../planet/atlas.js';
import { catalogOf, nebulaCompass } from '../nebula/catalog.js';
import { KINDS, chosen, fold, rank, reachIn, scaleOf } from './kinds.js';

export const PAGE = 200;                    // resultados por vez
export const PATIENCE = 8000, MORE = 20000; // milissegundos de busca antes de parar e perguntar, na primeira vez e nas seguintes
const LOCAL_VOLUME = /^Local Volume/;

/** Fila de prioridade: sai sempre o de menor número. */
export class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; } get top() { return this.k.length ? this.k[0] : Infinity; }
  push(key, val) { const { k, v } = this; let i = k.length; k.push(key); v.push(val); while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const { k, v } = this, out = v[0], key = k.pop(), val = v.pop(), n = k.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = key; v[i] = val; } return out; }
}

// ---- Descartar regiões inteiras ----
/**
 * O censo dá as estrelas da mais brilhante à mais apagada, e cada caixa só tem estrelas dali para baixo. Se o filtro pede uma supergigante, as caixas
 * que já passaram delas nem precisam abrir. Aqui se descobre, amostrando a tabela da população, até que quantil o filtro ainda pode achar alguém.
 * @param ok (estrela) -> boolean, que só olha `s` e `age` @returns {{ last: quantil final, floor: menor brilho visual possível }}
 */
export function bound(pop, feh, ok) {
  const { cells } = pop, sum = cells.reduce((t, c) => t + c.w, 0), top = new Float64Array(cells.length), hit = new Uint8Array(cells.length); let floor = Infinity;
  const look = (i, m, t, k) => { const s = evolve(m, t, feh, k), V = visible(s.L, s.T); top[i] = Math.max(top[i], V); if (ok({ s, age: t, M0: m })) { hit[i] = 1; floor = Math.min(floor, V); } return s.kind; };
  cells.forEach((c, i) => {
    for (const x of [0.001, 0.25, 0.5, 0.75, 0.999]) {
      const m = c.m0 + (c.m1 - c.m0) * x, ages = lifeMS(m) > c.t1 ? [c.t0 + (c.t1 - c.t0) * 0.01, c.t, c.t1] : [c.t];
      for (const t of ages) if (look(i, m, t, 0.5) !== 'ms') for (const k of [0.01, 0.2, 0.35, 0.44, 0.47, 0.65, 0.85, 0.99]) look(i, m, t, k);
    }
  });
  if (floor === Infinity) return { last: -1, floor: Infinity }; floor *= 0.3; // folga: metais e fases entre as amostras
  let last = 0, cum = 0; cells.forEach((c, i) => { cum += c.w / sum; if (hit[i] || top[i] >= floor) last = cum; }); // a companheira nunca brilha mais que a do censo, então basta que esta passe do piso
  return { last: last > 0.9999 ? 1 : last, floor };
}

/**
 * Estrelas em volta de um ponto, da mais próxima à mais distante.
 * @param c censo só da busca: os galhos são jogados fora depois de usados, para não encher a memória
 * @param eye posição em relação ao centro da galáxia (anos-luz, eixos do universo)
 * @param o { trees, limits: Map(árvore -> bound), extras: [[distância, () => estrela]] }
 * @yields {{ d, star }} uma estrela, ou { d } só para dizer até onde já está completo
 */
export function* nearby(c, eye, radius, { trees, limits = new Map(), extras = [] }) {
  const R = c.R, e = turn(c.inv, eye).map((x) => x / R), boxes = new Heap(), wait = new Heap(), soft = 1 / (1 << DEPTH); // `soft`: borda macia do mapa do disco, que põe algumas estrelas pouco além da caixa
  const gap = (n) => { const w = n.tree.disc && n.depth < DEPTH ? soft : 0, d = Math.hypot(Math.max(0, Math.abs(e[0] - n.cx) - n.hx - w), Math.max(0, Math.abs(e[1] - n.cy) - n.hy - w), Math.max(0, Math.abs(e[2] - n.cz) - n.hz - n.slack)) * R; return Math.max(0, d - c.slip(n)); };
  const push = (n) => { const d = gap(n), b = limits.get(n.tree); if (d <= radius && !(b && n.qlo > b.last)) boxes.push(d, n); };
  for (const t of trees) if (t.root) push(t.root);
  for (const [d, make] of extras) if (d <= radius) wait.push(d, make);
  let ticks = 0;
  while (boxes.size || wait.size) {
    while (wait.size && wait.top <= boxes.top) { const d = wait.top, w = wait.pop(), star = typeof w === 'function' ? w() : c.star(w[0], w[1]); yield { d, star }; }
    if (!boxes.size) break; if (!(++ticks & 7)) yield { d: boxes.top };
    const n = boxes.pop(), s = c.fill(n), b = limits.get(n.tree), floor = b && n.tree.key !== 'hole' ? b.floor : 0, own = !n.tree.extra; let kept = false;
    for (let i = 0; i < n.k; i++) {
      if (own && n.base + i + 1 > c.last || s.look[i * 5 + 3] < floor) continue; // lugar cedido a uma estrela real, ou apagada demais para o filtro
      const d = Math.hypot(s.pos[i * 3] - eye[0], s.pos[i * 3 + 1] - eye[1], s.pos[i * 3 + 2] - eye[2]); if (d <= radius) { wait.push(d, [n, i]); kept = true; }
    }
    for (const k of c.split(n)) push(k); n.kids = null; if (!kept) n.stars = null;
  }
}

/** Galáxias em volta de um ponto, da mais próxima à mais distante, célula por célula. */
export function* galaxiesNear(pos, radius) {
  const cells = new Heap(), wait = new Heap(); let ticks = 0;
  for (let k = 0; k < LEVELS; k++) {
    const f = 4 ** k, at = pos.c.map((c, i) => (c + pos.l[i] / CELL) / f), size = CELL * f, m = radius / size, lo = at.map((x) => Math.floor(x - m)), hi = at.map((x) => Math.floor(x + m));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const d = Math.hypot(...[x, y, z].map((v, i) => Math.max(0, v - at[i], at[i] - v - 1))) * size; if (d <= radius) cells.push(d, [k, x, y, z]); if (!(++ticks & 4095)) yield { d: 0 }; }
  }
  while (cells.size || wait.size) {
    while (wait.size && wait.top <= cells.top) { const d = wait.top; yield { d, g: wait.pop() }; }
    if (!cells.size) break; if (!(++ticks & 15)) yield { d: cells.top };
    for (const g of generateCell(...cells.pop())) { const d = len(relative(g.pos, pos)); if (d <= radius) wait.push(d, g); }
  }
}

// ---- Banco de objetos reais ----
const bank = {};
/** Todos os objetos reais de um tipo. */
export function realOf(type) {
  if (bank[type]) return bank[type]; const { bodies } = KINDS[type];
  if (bodies) return bank[type] = worldCompass().map((x) => x.g).filter((b) => bodies.includes(b.kind));
  return bank[type] = { galaxy: () => COMPASS.map((x) => x.g), nebula: () => nebulaCompass(), star: () => starCompass().filter((s) => s.s.kind !== 'bh'), hole: () => [...starCompass().filter((s) => s.s.kind === 'bh'), ...COMPASS.map((x) => coreOf(x.g)).filter(Boolean)] }[type]();
}

/**
 * Uma consulta.
 * @param q { type, picks: { filtro: opção }, text, sort, radius (na escala do tipo), origin: 'all' | 'near' | 'real', host: id da galáxia em volta ou null, pos: posição da nave, owned: [ids], balance }
 */
export class Search {
  constructor(q) {
    this.q = { owned: [], balance: 0, picks: {}, text: '', sort: 'near', origin: 'all', ...q }; this.kind = KINDS[q.type]; this.text = fold(this.q.text); this.scale = scaleOf(q.type, this.q.picks); this.radius = reachIn(this.scale, q.radius);
    this.tests = chosen(q.type, this.q.picks); this.key = this.kind.sorts.find((s) => s[0] === this.q.sort)?.[2] ?? null;
    this.exact = []; this.real = []; this.other = []; this.local = []; this.ids = new Set(); this.found = 0; this.until = 0; this.state = 'run'; this.cap = PAGE; this.spent = 0; this.patience = PATIENCE; this.fresh = true; this.job = this.run();
  }
  /** Avança a busca por alguns milissegundos. @returns verdadeiro quando ela parou, por ter terminado ou por esperar um `more` */
  advance(ms) {
    if (this.state !== 'run') return true; const t0 = performance.now(); let now = t0;
    do { if (this.job.next().done) { this.state = 'done'; break; } now = performance.now(); if (this.local.length >= this.cap && !this.key) { this.state = 'page'; break; } if (this.spent + now - t0 > this.patience) { this.state = 'time'; break; } } while (now - t0 < ms);
    this.spent += performance.now() - t0; return this.state !== 'run';
  }
  /** Continua de onde parou. */
  more() { if (this.state === 'done') { this.cap += PAGE; this.fresh = true; return; } if (this.state === 'page') this.cap += PAGE; else if (this.state === 'time') { this.spent = 0; this.patience = MORE; } else return; this.state = 'run'; }

  passes(o) { for (const t of this.tests) if (!t.test(o, this.q)) return false; return true; }
  entry(o, d = len(relative(o.pos, this.q.pos))) { return { o, d, key: this.key ? this.key(o) : d }; }
  /** Um achado da vizinhança. Fora da ordem por distância, só os melhores ficam. */
  keep(o, d) {
    if (this.ids.has(o.id) || !this.passes(o) || this.text && rank(this.q.type, o, this.text) === Infinity) return; this.ids.add(o.id); this.found++; this.local.push(this.entry(o, d)); this.fresh = true;
    if (this.key && this.local.length > this.cap * 3) this.trim();
  }
  trim() { this.local.sort((a, b) => a.key - b.key || a.d - b.d); this.local.length = Math.min(this.local.length, this.cap); }

  *run() {
    const { q } = this, { type } = q, near = q.origin !== 'real', rest = q.origin !== 'near', host = q.host && galaxyById(q.host);
    if (rest || this.text) { this.collect(type, rest); yield; }
    if (this.text) { for (const o of this.direct(host)) { this.exact.push(this.entry(o)); this.ids.add(o.id); this.fresh = true; } yield; }
    if (!near) return;
    if (type === 'galaxy') { for (const e of galaxiesNear(q.pos, this.radius)) { this.until = e.d; if (e.g) this.keep(e.g, e.d); yield; } }
    else if (type === 'nebula') yield* this.clouds(host);
    else if (this.scale === 'mly') { for (const e of galaxiesNear(q.pos, this.radius)) { this.until = e.d; const o = e.g && coreOf(e.g); if (o) this.keep(o, e.d); yield; } }
    else if (host) yield* this.stars(host);
    this.until = this.radius;
  }

  /** O banco: primeiro os que combinam melhor com o texto. Se o tipo escolhido não tem o nome procurado, os outros tipos também respondem. */
  collect(type, listed) {
    const { text } = this, minor = (o) => (o.over?.rec && LOCAL_VOLUME.test(describe(o).source) ? 0.5 : 0), match = (t, strict) => { const out = []; for (const o of realOf(t)) { const r = text ? rank(t, o, text) : 0; if (r < (strict ? 2.5 : Infinity)) out.push([r + (text ? minor(o) : 0), o, t]); } return out; };
    if (listed) { const l = match(type).filter((x) => this.passes(x[1])).map(([r, o]) => ({ ...this.entry(o), r })); this.real = l.sort((a, b) => a.r - b.r || a.key - b.key); }
    if (text.length > 1) this.other = Object.keys(KINDS).filter((t) => t !== type || !listed).flatMap((t) => match(t, true)).sort((a, b) => a[0] - b[0]).slice(0, 12).map(([r, o, t]) => ({ ...this.entry(o), key: 0, r, type: t })); // o nome vale mais que o filtro
    this.fresh = true;
  }

  /** O que o texto aponta sem precisar procurar: número ou código de estrela, código de nebulosa e nome completo de um mundo gerado. */
  direct(host) {
    const { q } = this, raw = q.text.trim(), { type } = q, c = host && this.census(host), out = []; if (!raw || !host) return out;
    if (type === 'nebula') return catalogOf(host).search(raw);
    if (type === 'galaxy') { const g = /^(\d(\.-?\d+){4}|@\w+)$/.test(raw) && galaxyById(raw); return g ? [g] : out; }
    if (/^[\d.\s]+$/.test(raw)) { const n = +raw.replace(/\D/g, ''), s = type === 'hole' ? c.hole(n) : n <= c.total ? c.byNumber(n) : null; return s && type !== 'comet' ? [s] : out; }
    const star = c.byCode(raw); if (star) return [star];
    if (this.kind.bodies) for (let cut = raw, i = 0; i < 3; i++) { // "HZS KQ4827-M7B3 b II": tira o fim até sobrar o código da estrela
      cut = cut.replace(/\s+\S+$/, ''); const s = c.byCode(cut) ?? c.byCode(`${cut} A`); if (!s) continue; const b = systemOf(s).bodies.find((x) => fold(x.name) === fold(raw)); if (b) { out.push(b); break; }
    }
    return out;
  }
  census(g) { return this.own ??= new Census(g); }

  *stars(g) {
    const { q, radius } = this, { type } = q, c = this.census(g), eye = relative(q.pos, g.pos), hole = type === 'hole', worlds = this.kind.bodies, R = g.R; while (!c.prepare(12)) yield;
    if (hole) { const o = coreOf(g), d = len(eye); if (o && d <= radius) this.keep(o, d); else if (o && this.passes(o) && !(this.text && rank(type, o, this.text) === Infinity)) { this.core = this.entry(o, d); this.fresh = true; } } // fora do raio, o central da galáxia vem à parte
    if (len(eye) - radius > reachOf(g) * 1.75 * R) return; // longe de qualquer estrela desta galáxia
    const away = (s) => { const r = relative(s.pos, q.pos); return len(r); }, extras = realStars(g).map((s) => [away(s), () => s]);
    if (!hole) { // aglomerados dentro das nebulosas: numeração própria, fora das caixas do censo
      const cat = catalogOf(g); while (!cat.prepare(12)) yield;
      for (const [j] of cat.nearest(eye, 60)) { const n = cat.at(j); if (!n || len(relative(n.pos, q.pos)) - n.R * 2 > radius) continue; const box = c.nest(j); if (!box) continue; const p = box.stars.pos; for (let i = 0; i < box.k; i++) extras.push([Math.hypot(p[i * 3] - eye[0], p[i * 3 + 1] - eye[1], p[i * 3 + 2] - eye[2]), [box, i]]); yield; }
    }
    const pure = type === 'star' ? this.tests.filter((t) => t.pure) : [], limits = new Map(); for (const t of pure.length && !hole ? c.all : []) { limits.set(t, bound(t.pop, t.feh, (s) => pure.every((x) => x.test(s)))); yield; }
    for (const { d, star } of nearby(c, eye, radius, { trees: hole ? [c.holes].filter(Boolean) : [...c.all, c.holes].filter(Boolean), limits, extras })) {
      this.until = d; if (!star) { yield; continue; }
      if (worlds) { if (leadOf(star) === star) for (const b of systemOf(star).bodies.filter((x) => worlds.includes(x.kind)).map((o) => ({ o, d: len(relative(o.pos, q.pos)) })).sort((a, b) => a.d - b.d)) this.keep(b.o, b.d); }
      else { const p = pairOf(star), two = p && star === p.a && p.b.id.endsWith(':b') ? [star, p.b] : [star]; for (const s of two) if ((s.s.kind === 'bh') === hole) this.keep(s, d); }
      yield;
    }
  }

  *clouds(g) {
    if (!g) return; const cat = catalogOf(g), eye = relative(this.q.pos, g.pos); while (!cat.prepare(12)) { this.until = 0; yield; }
    this.counts = cat.counts.seen; const list = cat.nearest(eye, cat.size); let i = 0; for (const [j, d] of list) { this.until = d; const n = cat.at(j); if (n) this.keep(n, d); if (!(++i & 15)) yield; }
  }

  /** O estado da busca, pronto para atravessar para a página: só texto e números. */
  report() {
    const { q } = this, card = (e) => (e.card ??= (() => { const type = e.type ?? (e.o.central || e.o.star === true ? (e.o.central || e.o.s.kind === 'bh' ? 'hole' : 'star') : q.type), [name, line, mark] = KINDS[type].card(e.o, q); return { id: e.o.id, name, line, mark, d: e.d, r: e.r ?? 0, type, real: !!(e.o.real || e.o.over?.rec || e.o.central && e.o.g.over?.rec) }; })()); this.fresh = false; if (this.key && this.local.length > this.cap) this.trim();
    const local = this.key ? [...this.local].sort((a, b) => a.key - b.key || a.d - b.d) : this.local, shown = new Set(local.map((e) => e.o.id)), real = this.real.filter((e) => !shown.has(e.o.id));
    const known = new Set([...this.exact, ...real].map((e) => e.o.id)), other = this.other.filter((e) => !known.has(e.o.id) && !shown.has(e.o.id));
    return { state: this.state, found: this.found, until: this.until, radius: this.radius, scale: this.scale, host: q.host, exact: this.exact.map(card), real: real.slice(0, this.cap).map(card), reals: real.length, other: other.slice(0, 8).map(card), local: local.slice(0, this.cap).map(card), core: this.core && !known.has(this.core.o.id) ? [card(this.core)] : [] };
  }
}
