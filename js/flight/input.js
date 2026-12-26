// Teclado, mouse e toque -> comandos de voo.
import { wheelStep } from './throttle.js';

const KEYS = { KeyW: ['z', 1], KeyS: ['z', -1], KeyD: ['x', 1], KeyA: ['x', -1], KeyR: ['y', 1], KeyF: ['y', -1],
  ArrowLeft: ['yaw', 0.9], ArrowRight: ['yaw', -0.9], ArrowUp: ['pitch', 0.7], ArrowDown: ['pitch', -0.7], KeyQ: ['roll', 0.9], KeyE: ['roll', -0.9], Equal: ['gas', 1], NumpadAdd: ['gas', 1], Minus: ['gas', -1], NumpadSubtract: ['gas', -1] };

export class Input {
  /** @param on { drag(dx, dy, orbit), click(x, y), wheel(delta), key(code), hover(x, y) } */
  constructor(canvas, on) {
    this.down = new Set(); this.touch = new Set(); this.enabled = false; this.shift = false;
    addEventListener('keydown', (e) => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,select,textarea,dialog')) return;
      if (KEYS[e.code] || e.code === 'Space') { if (e.code !== 'Space' || e.target === document.body || e.target === canvas) e.preventDefault(); this.down.add(e.code); }
      if (!e.repeat) on.key(e.code, e);
    });
    addEventListener('keydown', (e) => { this.shift = e.shiftKey; }, true);
    addEventListener('keyup', (e) => { this.shift = e.shiftKey; this.down.delete(e.code); });
    addEventListener('blur', () => { this.shift = false; this.down.clear(); this.touch.clear(); });

    let start = null; const pts = new Map();
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      start = pts.size === 1 ? { x: e.clientX, y: e.clientY, moved: false, orbit: e.button === 2 } : { moved: true };
      document.activeElement?.blur?.();
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) { if (e.pointerType === 'mouse') on.hover(e.clientX, e.clientY); return; }
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      if (pts.size === 2) { // pinça: acelerador
        const other = [...pts].find(([id]) => id !== e.pointerId)[1];
        on.wheel((Math.hypot(e.clientX - other[0], e.clientY - other[1]) - Math.hypot(p[0] - other[0], p[1] - other[1])) / 140);
      } else if (start.moved || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5) { start.moved = true; on.drag(dx, dy, start.orbit); }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
    });
    const up = (e) => { if (pts.delete(e.pointerId) && !start.moved && e.type === 'pointerup' && e.button === 0) on.click(e.clientX, e.clientY); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); on.wheel(wheelStep(e.deltaY, e.deltaMode)); }, { passive: false });
  }

  /** Liga ou desliga os comandos, soltando o que estiver pressionado. */
  enable(on) { this.enabled = on; this.shift = false; this.down.clear(); this.touch.clear(); }

  /** Liga um botão da tela a um comando enquanto estiver pressionado. */
  bind(button, code) {
    button.addEventListener('pointerdown', (e) => { e.preventDefault(); button.setPointerCapture(e.pointerId); this.touch.add(code); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(t, () => this.touch.delete(code));
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  read() {
    const s = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, gas: 0, boost: this.shift };
    for (const code of new Set([...this.down, ...this.touch])) if (KEYS[code]) s[KEYS[code][0]] += KEYS[code][1];
    s.moving = !!(s.x || s.y || s.z); s.jump = this.down.has('Space');
    return s;
  }
}
