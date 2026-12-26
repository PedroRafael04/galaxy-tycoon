// Instrumentos de voo e marcadores sobre a cena.
import * as THREE from 'three';
import { AU_PER_LY, C_KMS, LY_M } from '../config.js';
import { describe } from '../universe/galaxy.js';
import { describeStar } from '../stellar/star.js';
import { describeNebula } from '../nebula/describe.js';
import { describeBody } from '../planet/describe.js';
import { RSUN_LY } from '../render/glsl-stars.js';
import { EARTH, relative, len } from '../universe/position.js';
import { SpeedBar } from './speed-bar.js';
import { EYE } from '../flight/throttle.js';
import { axesOf, toSpace } from '../planet/spin.js';
import { bigOf, dist, money, big, num } from '../core/format.js';

const $ = (s) => document.querySelector(s);
const SEC_PER_YEAR = 3.15576e7;
export const speedText = (v) => {
  if (!v) return 'parado';
  if (v >= 0.05) return bigOf(v, 'anos-luz/s');
  if (v * AU_PER_LY >= 0.05) return bigOf(v * AU_PER_LY, 'UA/s');
  const m = v * LY_M; if (m < 1000) return `${num(m, m < 10 ? 1 : 0)} m/s`;
  return bigOf(v * SEC_PER_YEAR * C_KMS, 'km/s');
};

const nameOf = (o) => (o.point || o.central ? o.name : o.body ? o.name : o.neb ? describeNebula(o).name : o.star ? describeStar(o).name : describe(o).name), radiusOf = (o) => (o.point ? 0 : o.body || o.central ? o.R : o.neb ? o.R * 0.8 : o.star ? o.s.R * RSUN_LY : o.R);

/** Quanto falta para chegar: até a superfície dos corpos e estrelas e o horizonte dos buracos negros, até o centro de galáxias e nebulosas. */
export const gapTo = (o, d) => { const ly = o.body || o.star || o.central ? Math.max(0, d - radiusOf(o)) : d, m = ly * 9.4607e15; return m < 1000 ? `${num(m, 0)} metros` : dist(ly); };

/** Borda direita da área livre: a ficha aberta ocupa o resto. */
const edge = (w) => w - (w >= 760 && document.body.classList.contains('has-dossier') ? 402 * Hud.zoom : 0) - 12;

const off = (e) => (e.s.s.kind === 'bh' ? `a ${num(e.d / e.R, e.d < e.R * 30 ? 1 : 0)} raios de Schwarzschild do centro${e.d < e.R * 2.1 ? ', limite de segurança' : ''}` : `a ${num(e.d / e.R - 1, e.d < e.R * 20 ? 1 : 0)} raios estelares da superfície`);

export class Hud {
  static zoom = 1; // tamanho da interface escolhido pelo jogador
  constructor(game, act) {
    this.game = game; this.layer = $('#marks'); this.marks = new Map(); this.v = new THREE.Vector3(); this.next = 0; this.spots = {};
    this.bar = new SpeedBar($('#speed'), act.throttle);
    const money$ = () => { $('#balance').textContent = money(game.balance); $('#count').textContent = game.owned.length; };
    game.on(money$); money$();
  }

  /** Recado curto no lugar da velocidade em palavras. */
  say(text) { this.note = text; this.until = performance.now() + 3500; }
  /** Explica por que não dá para pousar aqui. */
  tell(b) { this.note = !b ? 'Não há nenhum mundo por perto para pousar' : b.gas ? `Aproxime-se de ${b.name} para flutuar sobre as nuvens` : `Aproxime-se de ${b.name} para pousar`; this.until = performance.now() + 3500; }

  mark(g, cls, ship, cam, w, h, seen) {
    const rel = ship.vectorTo(g), d = len(rel), v = this.v.set(rel[0] / d, rel[1] / d, rel[2] / d).applyQuaternion(cam.quaternion.clone().invert());
    if (v.z > -0.05) return;
    const t = Math.tan(cam.fov * Math.PI / 360), x = (v.x / -v.z / t / cam.aspect * 0.5 + 0.5) * w, y = (0.5 - v.y / -v.z / t * 0.5) * h;
    if (x < -40 || y < -40 || x > w + 40 || y > h + 40) return;
    let m = this.marks.get(g.id);
    if (!m) {
      const el = document.createElement('button'); el.type = 'button'; el.dataset.id = g.id; el.tabIndex = -1;
      el.innerHTML = '<i></i><em></em><span></span>'; el.lastChild.textContent = nameOf(g); this.layer.append(el);
      this.marks.set(g.id, m = { g, el });
    }
    const r = Math.min(260, Math.max(9, radiusOf(g) / d * h / (2 * t) * 1.1));
    if (m.cls !== cls) m.el.className = m.cls = cls;
    m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; m.el.style.setProperty('--r', r.toFixed(1) + 'px');
    const bare = (g.central || g.s?.kind === 'bh') && d < radiusOf(g) * 600 || r > (g.star ? 26 : g.body ? 60 : Math.min(w, h) * 0.3); if (m.bare !== bare) m.el.dataset.bare = m.bare = bare; // de perto a estrela dispensa o círculo
    if (cls.includes('sel')) { // distância ao lado do objeto, sempre dentro da área livre da tela
      const em = m.el.children[1], text = gapTo(g, d), right = edge(w); if (m.text !== text) { em.textContent = m.text = text; m.wide = em.offsetWidth; }
      em.style.left = `${Math.min(r * (bare ? 0.66 : 0.72) + 8, right - m.wide - x).toFixed(1)}px`; em.style.top = `${Math.max(84 - y, Math.min(h - 170 - y, bare ? r * -0.66 - 16 : r * -0.72)).toFixed(1)}px`;
    }
    m.x = x; m.y = y; m.r = r;
    seen.add(g.id);
  }

  /** Objeto cujo marcador ou rótulo está sob o cursor. O marcador não captura o mouse: assim, arrastar sobre ele também gira a câmera. */
  hit(x, y) {
    let best = null, score = Infinity;
    for (const m of this.marks.values()) {
      if (m.r > 60 || m.g.point) continue;
      const d = Math.hypot(m.x - x, m.y - y), b = m.el.lastChild.getBoundingClientRect(), label = x >= b.left && x <= b.right && y >= b.top && y <= b.bottom, s = d <= m.r + 2 ? d : label ? m.r + 3 : Infinity;
      if (s < score) { score = s; best = m.g; }
    }
    return best;
  }

  /** Agulha da bússola: aponta para a galáxia selecionada quando ela está fora da tela. */
  needle(g, ship, cam, w, h) {
    const el = $('#needle'), rel = g && ship.vectorTo(g), d = g && len(rel);
    const v = g && this.v.set(rel[0] / d, rel[1] / d, rel[2] / d).applyQuaternion(cam.quaternion.clone().invert());
    const t = Math.tan(cam.fov * Math.PI / 360), seen = !g || (v.z < 0 && Math.abs(v.x / -v.z) < t * cam.aspect * 0.97 && Math.abs(v.y / -v.z) < t * 0.95);
    el.hidden = seen || !!ship.trip; if (el.hidden) return;
    const a = Math.atan2(-v.y, v.x), r = Math.min(w, h) * 0.3;
    el.style.transform = `translate(${(w / 2 + Math.cos(a) * r).toFixed(1)}px,${(h / 2 + Math.sin(a) * r).toFixed(1)}px)`;
    el.firstChild.style.transform = `rotate(${a}rad)`;
    el.lastChild.textContent = `${nameOf(g)}, ${Math.round(Math.acos(Math.max(-1, Math.min(1, -v.z))) * 180 / Math.PI)}°, a ${gapTo(g, d)}`;
    const half = el.lastChild.offsetWidth / 2, x = w / 2 + Math.cos(a) * r; el.lastChild.style.left = `${(Math.max(12 + half, Math.min(edge(w) - half, x)) - x).toFixed(1)}px`;
  }

  /** Nomes dos planetas do sistema e, perto de um deles, das luas. Some o rótulo que ficaria em cima de outro. */
  worlds(planets, ship, cam, w, h, seen) {
    const sys = planets.system, first = planets.closest; if (!sys || !planets.lines || ship.trip) return; this.couple(sys, planets.host, ship, cam, w, h, seen); const hub = first && first.d < first.b.R * 900 ? first.b.parent ?? first.b : null, spots = !sys.pair ? [] : [sys.pair.a, sys.pair.b, this.center].filter((s) => s && seen.has(s.id)).map((s) => { const m = this.marks.get(s.id); return [m.x, m.y, nameOf(s).length * 3.6]; }), pick = this.selected && seen.has(this.selected.id) && this.marks.get(this.selected.id); let face = null;
    if (pick) { const wide = Math.max(nameOf(pick.g).length * 7.6 * Hud.zoom, pick.wide ?? 0) / 2, x = pick.x + pick.r * 0.72 + 8 + wide, y = pick.y - pick.r * 0.72; spots.push([x, y - 26, wide], [x, y - 10, wide]); } // nome e distância do objeto selecionado
    if (first) { const v = this.v.set(...first.rel).divideScalar(first.d).applyQuaternion(cam.quaternion.clone().invert()), t = Math.tan(cam.fov * Math.PI / 360); if (v.z < 0) face = { x: (v.x / -v.z / t / cam.aspect * 0.5 + 0.5) * w, y: (0.5 - v.y / -v.z / t * 0.5) * h, r: first.b.R / first.d * h / (2 * t) }; } // o disco do corpo mais próximo esconde os nomes atrás dele
    const list = planets.near.filter(({ b, d }) => (b.kind === 'planet' && !(hub && b !== hub && d < hub.R * 900)) || b.kind === 'dwarf' && b.moons.length && d < sys.radius || (hub && b.parent === hub && (b.cls !== 'captured' || hub.r < 0.6 || d < b.R * 4000) && d < b.orbit.a / 63241.1 * 25)).sort((a, b) => (b.b.kind === 'planet') - (a.b.kind === 'planet') || b.b.R - a.b.R).slice(0, 34);
    for (const { b, d } of list) { if (seen.has(b.id) || (b.kind !== 'planet' && b.R / d < 2e-7)) continue; this.mark(b, 'world', ship, cam, w, h, seen); const m = this.marks.get(b.id), wide = (nameOf(b).length * 3.6 + 3) * Hud.zoom; /* metade da largura do nome, em pixels */ if (!m || !seen.has(b.id)) continue; const hide = m.r > 60 || (face && b !== hub && d > first.d && Math.hypot(m.x - face.x, m.y - face.y) < face.r) || spots.some((s) => Math.abs(s[0] - m.x) < s[2] + wide && Math.abs(s[1] - m.y) < 17); m.el.lastChild.style.display = hide ? 'none' : ''; if (!hide) spots.push([m.x, m.y, wide]); }
  }

  /** Nomes das duas estrelas e o baricentro, enquanto as duas cabem na vista. */
  couple(sys, host, ship, cam, w, h, seen) {
    const p = sys.pair; if (!p || host.d > sys.radius * 4) return; const c = this.center?.sys === sys ? this.center : (this.center = { sys, id: `${sys.id}/baricentro`, point: true, name: 'baricentro', pos: { c: sys.star.pos.c, l: sys.star.pos.l, d: p.bary } }), gap = p.sep / 63241.1 / Math.max(host.d, 1e-15);
    for (const s of [p.a, p.b]) if (!seen.has(s.id) && gap > 0.03 && gap < 40) this.mark(s, 'world duo', ship, cam, w, h, seen);
    if (gap > 0.09 && gap < 12 && Math.min(p.a.s.m, p.b.s.m) / (p.a.s.m + p.b.s.m) > 0.02) this.mark(c, 'world bary', ship, cam, w, h, seen);
  }

  /** Marcas da nave e do veículo, para quem está fora. */
  homeward(o, ship, cam, w, h, seen) {
    const m = axesOf(o.b), at = (p, up, k) => toSpace(m, p.map((x, i) => (x + up[i] * k) / LY_M)), spot = (id, name, p, up, k, least) => { const g = this.spots[id] ??= { id, name, point: true }, d = at(p, up, k), b = o.b.pos.d ?? [0, 0, 0]; g.pos = { c: o.b.pos.c, l: o.b.pos.l, d: b.map((x, i) => x + d[i]) }; g.far = Math.hypot(...p.map((x, i) => x - (o.mode === 'rover' ? o.rover.p : o.p)[i])); if (g.far > least) this.mark(g, 'world home', ship, cam, w, h, seen); const e = this.marks.get(id); if (e && seen.has(id)) e.el.lastChild.textContent = `${name}, ${g.far < 1000 ? `${num(g.far, 0)} m` : `${num(g.far / 1000, 1)} km`}`; };
    spot('#nave', 'Nave', o.park.base, o.park.up, 21, 55); if (o.rover && o.mode === 'foot') spot('#veiculo', 'Veículo', o.rover.p, o.rover.up, 5.6, 25);
  }
  /** Painel de quem está a pé ou no veículo. */
  afoot(o, planets, now) {
    const drive = o.mode === 'rover', c = o.choice, sky = planets.terrain.storm.words, g = o.b.gravity ?? 1; $('#helm').classList.add('afoot'); $('#v-now').textContent = drive ? `${num(o.speed * 3.6, 0)} km/h` : o.speed < 0.1 ? 'parado' : `${num(o.speed * 3.6, 0)} km/h`;
    $('#v-c').textContent = now < this.until ? this.note : c === 'board' ? 'X para entrar na nave' : c === 'drive' ? 'X para dirigir o veículo' : drive ? 'X para sair do veículo, Shift para correr, espaço para frear' : 'WASD para andar, Shift para correr, espaço para pular';
    const go = $('#b-out'); go.hidden = !c; go.textContent = { board: 'Entrar', drive: 'Dirigir', leave: 'Sair' }[c] ?? ''; $('#b-land').hidden = true; $('#where').textContent = `${drive ? 'No veículo' : 'A pé'} em ${o.b.name}`;
    $('#near').textContent = `${o.toShip < 1 ? 'Junto da nave' : `Nave a ${o.toShip < 1000 ? `${num(o.toShip, 0)} m` : `${num(o.toShip / 1000, 1)} km`}`}, ${g < 1e-4 ? 'quase sem gravidade' : `gravidade ${num(g, g < 0.01 ? 4 : 2)} g`}${sky ? `. ${sky[0].toUpperCase()}${sky.slice(1)}` : ''}`; $('#earth').textContent = o.wet > 0.15 && !drive ? 'Água na altura das pernas' : '';
  }

  frame({ ship, cam, planets, near, inside: host, halo, star, cloud, core, shown, selected, hovered, ownedList, w, h, now, dt }) {
    this.selected = selected; this.needle(selected, ship, cam, w, h);
    const seen = new Set();
    for (const g of ownedList) this.mark(g, g === selected ? 'own sel' : 'own', ship, cam, w, h, seen);
    if (hovered && !seen.has(hovered.id)) this.mark(hovered, hovered === selected ? 'sel' : 'hov', ship, cam, w, h, seen);
    if (selected && !seen.has(selected.id)) this.mark(selected, 'sel', ship, cam, w, h, seen);
    if (star?.s.s.kind === 'bh' && !seen.has(star.s.id)) this.mark(star.s, 'hov', ship, cam, w, h, seen); // sem marca, um buraco negro passaria despercebido
    if (core && !seen.has(core.id)) this.mark(core, 'hov', ship, cam, w, h, seen);
    if (!ship.out) this.worlds(planets, ship, cam, w, h, seen); else this.homeward(ship.out, ship, cam, w, h, seen);
    for (const [id, m] of this.marks) if (!seen.has(id)) { m.el.remove(); this.marks.delete(id); }

    this.bar.frame(ship.throttle, () => speedText(10 ** ship.throttle), dt);
    if (now < this.next) return; this.next = now + 100;
    const v = ship.realSpeed; if (ship.out) return this.afoot(ship.out, planets, now); $('#helm').classList.remove('afoot');
    $('#v-now').textContent = speedText(v);
    const land = ship.land, site = ship.site, btn = $('#b-land'); btn.hidden = !land && !site; const go = $('#b-out'); go.hidden = !(land?.phase === 'set' && site && !site.gas && !site.sea); go.textContent = 'Sair'; const stay = site?.gas ? 'Flutuar' : 'Pousar'; btn.textContent = land?.phase === 'set' ? (site?.gas ? 'Subir' : 'Decolar') : land && land.phase !== 'up' ? 'Cancelar' : stay;
    $('#v-c').textContent = now < this.until ? this.note : land ? (site?.gas ? { down: 'descida automática até as nuvens, mova-se para cancelar', set: 'flutuando, T para subir', up: 'subindo' } : { down: 'pouso automático, mova-se para cancelar', set: site?.sea ? 'flutuando no mar, T para decolar' : 'pousada, X para sair, T para decolar', up: 'decolando' })[land.phase] : ship.trip ? 'viagem automática, mova-se para cancelar' : ship.atEdge ? 'borda do universo observável, não há luz além daqui' : ship.limited ? 'reduzida pela assistência de aproximação'
      : v && ship.pace !== null && ship.pace < ship.throttle - 0.1 ? `acelerando até ${speedText(10 ** ship.throttle)}` : v ? (v * LY_M < 1e4 ? `${num(v * LY_M * 3.6, 0)} km/h` : v * SEC_PER_YEAR < 0.01 ? `${num(v * SEC_PER_YEAR * 100, v * SEC_PER_YEAR < 1e-4 ? 5 : 3)}% da velocidade da luz` : `${big(v * SEC_PER_YEAR)} × a velocidade da luz`) : `acelerador em ${speedText(10 ** ship.throttle)}`;
    const inside = near && near.d < near.g.R * 1.1, hole = near && describe(near.g).bh, rs = near && (hole.none ? 0 : hole.rs);
    $('#where').textContent = !near ? 'Espaço intergaláctico' : near.d < rs * 3000 ? `${describe(near.g).name}, buraco negro central` : inside ? `${describe(near.g).name}, interior` : 'Espaço intergaláctico';
    $('#near').textContent = !near ? '' : near.d < rs * 3000 ? `a ${(near.d / rs).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} raios de Schwarzschild do centro${near.d < rs * 2.1 ? ', limite de segurança' : ''}` : inside ? `a ${dist(near.d)} do núcleo` : `Mais próxima: ${describe(near.g).name}, a ${dist(near.d)}`;
    if (host && star && near.d > rs * 3000) {
      const close = star.d < star.R * 2000, n = describeStar(star.s).name;
      $('#where').textContent = close ? `${n}, ${describe(host).name}` : `${describe(host).name}, interior`;
      $('#near').textContent = close ? off(star) : `${num(shown, 0)} estrelas visíveis daqui. A mais próxima: ${n}, a ${dist(star.d)}`;
    }
    if (halo && star) { // entre as estrelas do halo, longe do disco
      const close = star.d < star.R * 2000, n = describeStar(star.s).name; $('#where').textContent = close ? `${n}, ${describe(halo).name}` : `${describe(halo).name}, halo`;
      $('#near').textContent = close ? off(star) : `a ${dist(near.d)} do núcleo. Estrela mais próxima: ${n}, a ${dist(star.d)}`;
    }
    if (host && cloud && cloud.g === host && !(star && star.d < star.R * 2000)) { // dentro de uma nebulosa
      const c = len(ship.vectorTo(cloud)); if (c < cloud.R) { $('#where').textContent = `${nameOf(cloud)}, ${describe(host).name}`; $('#near').textContent = `dentro da nebulosa, a ${dist(c)} do centro${star ? `. Estrela mais próxima: ${describeStar(star.s).name}` : ''}`; }
    }
    const sys = planets.system, sun = planets.host, c = planets.closest; // dentro de um sistema estelar
    if (sys && sun && sun.d < sys.radius && !(star && star.d < star.R * 40)) {
      const by = c && (c.d < c.b.R * 2500 || c.b.parent && c.d < c.b.R * 4000);
      $('#where').textContent = by ? `${c.b.name}, ${sys.name}` : sys.name; const up = c && (c.d - c.b.R) * 9.4607e12;
      $('#near').textContent = by ? `a ${up < 1 ? `${num(up * 1000, 0)} metros` : up < 1e6 ? `${num(up, up < 10 ? 1 : 0)} km` : dist(c.d - c.b.R)} da superfície${ship.limited ? ', em aproximação' : ''}` : `a ${dist(sun.d)} ${sys.star.s.kind === 'bh' ? 'do buraco negro' : 'da estrela'}${c ? `. Mais próximo: ${c.b.name}, a ${dist(c.d)}` : ''}`;
    }
    if (site && c && site.b === c.b) { // altitude medida no chão que está na tela
      const over = site.alt - (site.rest ?? EYE), a = site.gas ? Math.abs(over) : Math.max(0, over), sky = planets.terrain.storm.words, s = this.sink = (this.sink ?? 0) + (site.sink - (this.sink ?? 0)) * 0.4, far = (m) => (m < 1000 ? `${num(m, m < 10 ? 1 : 0)} m` : `${num(m / 1000, m < 1e4 ? 1 : 0)} km`);
      $('#near').textContent = (land?.phase === 'set' ? (site.gas ? 'Nave flutuando sobre as nuvens' : site.sea ? 'Nave flutuando no mar' : 'Nave pousada') : `${site.gas ? `${far(a)} ${over < 0 ? 'abaixo do' : 'acima do'} topo das nuvens` : `Altitude ${far(a)}`}${Math.abs(s) < 0.3 ? '' : `, ${s > 0 ? 'descendo' : 'subindo'} a ${far(Math.abs(s))}/s`}`) + (sky ? `. ${sky[0].toUpperCase()}${sky.slice(1)}` : '');
    }
    const e = len(relative(ship.position(), EARTH));
    $('#earth').textContent = c?.b.id === '0.0.0.0.0*sol/terra' && c.d < c.b.R * 60 ? 'Você está em casa' : `Terra a ${dist(e)}`;
  }
}
