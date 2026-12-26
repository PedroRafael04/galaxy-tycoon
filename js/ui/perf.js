// Medidor de desempenho (tecla M) e aviso sobre a placa de vídeo que o navegador entregou ao jogo.
import { num } from '../core/format.js';

const $ = (s) => document.querySelector(s);
const SAY = {
  dedicated: (n) => `Placa de vídeo em uso: ${n}`, unknown: (n) => `Placa de vídeo em uso: ${n}`,
  integrated: (n) => `O navegador escolheu a placa integrada (${n}). Se há uma placa dedicada, o jogo não a está usando.`,
  software: () => 'O navegador está desenhando pelo processador, sem placa de vídeo. O jogo vai ficar lento.',
};

export class Perf {
  /** @param show(ligado): liga ou desliga o medidor nas configurações */
  constructor(engine, show) {
    this.engine = engine; this.el = $('#perf'); this.frames = []; this.cpu = 0; this.next = 0; const { name, kind } = engine.gpu, bad = kind === 'integrated' || kind === 'software';
    $('#t-gpu').textContent = $('#g-now').textContent = SAY[kind](name); $('#t-fix').hidden = !bad; $('#g-soft').hidden = kind !== 'software';
    $('#t-fix').onclick = $('#h-gpu').onclick = () => { $('#help').close(); $('#gpu').showModal(); }; $('#g-close').onclick = () => $('#gpu').close(); $('#g-perf').onclick = () => { $('#gpu').close(); show(true); };
  }
  toggle(on = this.el.hidden, meter = false) { this.el.hidden = !on; $('#fps').hidden = !meter; this.frames.length = 0; }
  /** @param dt milissegundos entre quadros @param cpu milissegundos de JavaScript neste quadro */
  frame(now, dt, cpu) {
    const box = $('#fps'); if (this.el.hidden && box.hidden) return; this.cpu += (cpu - this.cpu) * 0.1; this.frames.push([now, dt]); while (this.frames.length && now - this.frames[0][0] > 4000) this.frames.shift();
    if (now < this.next) return; this.next = now + 400; const E = this.engine, last = this.frames.filter((f) => now - f[0] < 1000), mean = last.reduce((s, f) => s + f[1], 0) / last.length, g = E.timer.ms, land = E.planets.terrain;
    if (!box.hidden) box.textContent = `${num(1000 / mean, 0)} FPS`; if (this.el.hidden) return;
    const rows = { 'Quadros por segundo': num(1000 / mean, 0), 'Pior quadro em 4 s': `${num(Math.max(...this.frames.map((f) => f[1])), 0)} ms`, 'Tempo da placa': g == null ? 'sem medição' : `${num(g, 1)} ms`, 'Tempo do processador': `${num(this.cpu, 1)} ms`, 'Resolução calculada': `${Math.round(E.w * E.dpr)} × ${Math.round(E.h * E.dpr)}`, ...(land.body ? { 'Terreno': `${land.count} blocos, ${num(land.triangles / 1000, 0)} mil triângulos${land.waiting ? `, ${land.waiting} chegando` : ''}` } : {}), 'Placa': E.gpu.name };
    $('#p-rows').replaceChildren(...Object.entries(rows).map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
  }
}
