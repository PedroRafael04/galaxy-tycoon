// Instrumentos de voo e marcadores sobre a cena.
import * as THREE from 'three';
import { SPEED_MIN, SPEED_MAX, AU_PER_LY, C_KMS } from '../config.js';
import { describe } from '../universe/galaxy.js';
import { describeStar } from '../stellar/star.js';
import { describeNebula } from '../nebula/describe.js';
import { RSUN_LY } from '../render/glsl-stars.js';
import { EARTH, relative, len } from '../universe/position.js';
import { bigOf, dist, money, big, num } from '../core/format.js';

const $ = (s) => document.querySelector(s);
const SEC_PER_YEAR = 3.15576e7;
export const speedText = (v) => {
  if (!v) return 'parado';
  if (v >= 0.05) return bigOf(v, 'anos-luz/s');
  if (v * AU_PER_LY >= 0.05) return bigOf(v * AU_PER_LY, 'UA/s');
  return bigOf(v * SEC_PER_YEAR * C_KMS, 'km/s');
};

const nameOf = (o) => (o.neb ? describeNebula(o).name : o.star ? describeStar(o).name : describe(o).name), radiusOf = (o) => (o.neb ? o.R * 0.8 : o.star ? o.s.R * RSUN_LY : o.R);

export class Hud {
  constructor(game, act) {
    this.game = game; this.layer = $('#marks'); this.marks = new Map(); this.v = new THREE.Vector3(); this.next = 0;
    $('#speed').min = SPEED_MIN; $('#speed').max = SPEED_MAX;
    $('#speed').addEventListener('input', (e) => act.throttle(+e.target.value));
    const money$ = () => { $('#balance').textContent = money(game.balance); $('#count').textContent = game.owned.length; };
    game.on(money$); money$();
  }

  mark(g, cls, ship, cam, w, h, seen) {
    const rel = ship.vectorTo(g), d = len(rel), v = this.v.set(rel[0] / d, rel[1] / d, rel[2] / d).applyQuaternion(cam.quaternion.clone().invert());
    if (v.z > -0.05) return;
    const t = Math.tan(cam.fov * Math.PI / 360), x = (v.x / -v.z / t / cam.aspect * 0.5 + 0.5) * w, y = (0.5 - v.y / -v.z / t * 0.5) * h;
    if (x < -40 || y < -40 || x > w + 40 || y > h + 40) return;
    let m = this.marks.get(g.id);
    if (!m) {
      const el = document.createElement('button'); el.type = 'button'; el.dataset.id = g.id; el.tabIndex = -1;
      el.innerHTML = '<i></i><span></span>'; el.lastChild.textContent = nameOf(g); this.layer.append(el);
      this.marks.set(g.id, m = { g, el });
    }
    const r = Math.min(260, Math.max(9, radiusOf(g) / d * h / (2 * t) * 1.1));
    if (m.cls !== cls) m.el.className = m.cls = cls;
    m.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; m.el.style.setProperty('--r', r.toFixed(1) + 'px');
    m.el.style.opacity = r > (g.star ? 26 : Math.min(w, h) * 0.3) ? 0 : 1; // de perto a estrela dispensa o círculo
    m.x = x; m.y = y; m.r = r;
    seen.add(g.id);
  }

  /** Objeto cujo marcador ou rótulo está sob o cursor. O marcador não captura o mouse: assim, arrastar sobre ele também gira a câmera. */
  hit(x, y) {
    let best = null, score = Infinity;
    for (const m of this.marks.values()) {
      if (m.r > 60) continue;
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
    el.lastChild.textContent = `${nameOf(g)}, ${Math.round(Math.acos(Math.max(-1, Math.min(1, -v.z))) * 180 / Math.PI)}°`;
  }

  frame({ ship, cam, near, inside: host, star, cloud, shown, selected, hovered, ownedList, w, h, now }) {
    this.needle(selected, ship, cam, w, h);
    const seen = new Set();
    for (const g of ownedList) this.mark(g, g === selected ? 'own sel' : 'own', ship, cam, w, h, seen);
    if (hovered && !seen.has(hovered.id)) this.mark(hovered, hovered === selected ? 'sel' : 'hov', ship, cam, w, h, seen);
    if (selected && !seen.has(selected.id)) this.mark(selected, 'sel', ship, cam, w, h, seen);
    for (const [id, m] of this.marks) if (!seen.has(id)) { m.el.remove(); this.marks.delete(id); }

    if (now < this.next) return; this.next = now + 100;
    const v = ship.realSpeed;
    $('#v-now').textContent = speedText(v);
    $('#v-c').textContent = ship.trip ? 'viagem automática, mova-se para cancelar' : ship.atEdge ? 'borda do universo observável, não há luz além daqui' : ship.limited ? 'reduzida pela assistência de aproximação'
      : v ? `${big(v * SEC_PER_YEAR)} × a velocidade da luz` : `acelerador em ${speedText(10 ** ship.throttle)}`;
    if (document.activeElement !== $('#speed')) $('#speed').value = ship.throttle;
    const inside = near && near.d < near.g.R * 1.1, hole = near && describe(near.g).bh, rs = near && (hole.none ? 0 : hole.rs);
    $('#where').textContent = !near ? 'Espaço intergaláctico' : near.d < rs * 3000 ? `${describe(near.g).name}, buraco negro central` : inside ? `${describe(near.g).name}, interior` : 'Espaço intergaláctico';
    $('#near').textContent = !near ? '' : near.d < rs * 3000 ? `a ${(near.d / rs).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} raios de Schwarzschild do centro${near.d < rs * 2.1 ? ', limite de segurança' : ''}` : inside ? `a ${dist(near.d)} do núcleo` : `Mais próxima: ${describe(near.g).name}, a ${dist(near.d)}`;
    if (host && star && near.d > rs * 3000) {
      const close = star.d < star.R * 2000, n = describeStar(star.s).name;
      $('#where').textContent = close ? `${n}, ${describe(host).name}` : `${describe(host).name}, interior`;
      $('#near').textContent = close ? `a ${num(star.d / star.R - 1, star.d < star.R * 20 ? 1 : 0)} raios estelares da superfície` : `${num(shown, 0)} estrelas visíveis daqui. A mais próxima: ${n}, a ${dist(star.d)}`;
    }
    if (host && cloud && cloud.g === host && !(star && star.d < star.R * 2000)) { // dentro de uma nebulosa
      const c = len(ship.vectorTo(cloud)); if (c < cloud.R) { $('#where').textContent = `${nameOf(cloud)}, ${describe(host).name}`; $('#near').textContent = `dentro da nebulosa, a ${dist(c)} do centro${star ? `. Estrela mais próxima: ${describeStar(star.s).name}` : ''}`; }
    }
    const e = len(relative(ship.position(), EARTH));
    $('#earth').textContent = `Terra a ${dist(e)}`;
  }
}
