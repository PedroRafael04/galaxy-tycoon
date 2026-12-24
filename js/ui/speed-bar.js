// Barra do acelerador: uma régua que mostra só as velocidades próximas da atual e corre junto com ela.
import { SPEED_MAX, SPEED_MIN } from '../config.js';
import { clampThrottle, NOTCH, TICKS } from '../flight/throttle.js';

const SPAN = 6;     // ordens de grandeza à vista
const EDGE = 0.44;  // segurar o cursor neste ponto (do centro à borda) faz a régua correr
const ROLL = 0.9;   // ordens de grandeza por segundo com a régua correndo

export class SpeedBar {
  constructor(el, set) {
    this.el = el; this.set = set; this.value = 0; this.mid = null; this.x = null;
    this.ticks = TICKS.map((t) => { const i = document.createElement('i'); if (t.text) { const s = document.createElement('small'); s.textContent = t.text; i.append(s); } el.append(i); return { at: t.at, i }; });
    this.knob = document.createElement('b'); el.append(this.knob);
    el.setAttribute('aria-valuemin', SPEED_MIN); el.setAttribute('aria-valuemax', SPEED_MAX);
    let from = 0, moved = false;
    el.addEventListener('pointerdown', (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); this.x = from = e.clientX; moved = false; });
    el.addEventListener('pointermove', (e) => {
      if (this.x === null) return; if (!moved && Math.abs(e.clientX - from) < 3) return; moved = true;
      this.push((e.clientX - this.x) / el.clientWidth * SPAN); this.x = e.clientX;
    });
    el.addEventListener('pointerup', (e) => { if (this.x !== null && !moved) { const r = this.knob.getBoundingClientRect(), d = e.clientX - (r.left + r.width / 2); if (Math.abs(d) > r.width) this.push(Math.sign(d) * NOTCH); } }); // toque simples: um passo para aquele lado, nunca um salto
    el.addEventListener('lostpointercapture', () => { this.x = null; });
    el.addEventListener('keydown', (e) => {
      const d = { ArrowRight: NOTCH, ArrowUp: NOTCH, ArrowLeft: -NOTCH, ArrowDown: -NOTCH, PageUp: 1, PageDown: -1 }[e.key]; if (!d) return;
      e.preventDefault(); e.stopPropagation(); this.push(d);
    });
  }
  push(d) { this.value = clampThrottle(this.value + d); this.set(this.value); }

  frame(value, text, dt) {
    this.value = value; this.mid ??= value;
    if (this.x !== null) {
      const at = (value - this.mid) / SPAN; if (Math.abs(at) >= EDGE) { this.push(Math.sign(at) * ROLL * dt); this.mid = this.value - Math.sign(at) * EDGE * SPAN; }
    } else this.mid += (value - this.mid) * (1 - Math.exp(-3 * dt)); // solta, a régua volta a centrar a velocidade atual
    if (Math.abs(this.value - this.mid) > SPAN / 2) this.mid = this.value - Math.sign(this.value - this.mid) * SPAN / 2;
    const key = `${this.mid.toFixed(3)} ${this.value.toFixed(3)}`; if (key === this.key) return; this.key = key;
    for (const { at, i } of this.ticks) { const x = (at - this.mid) / SPAN + 0.5; i.hidden = x < 0 || x > 1; if (!i.hidden) { i.style.left = `${(x * 100).toFixed(2)}%`; i.style.opacity = Math.min(1, Math.min(x, 1 - x) * 7).toFixed(2); } }
    this.knob.style.left = `${(((this.value - this.mid) / SPAN + 0.5) * 100).toFixed(2)}%`;
    this.el.setAttribute('aria-valuenow', this.value.toFixed(2)); this.el.setAttribute('aria-valuetext', text());
  }
}
